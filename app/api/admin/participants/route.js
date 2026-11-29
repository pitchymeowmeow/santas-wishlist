import { getDb, withTransaction, nextParticipantNumber } from '@/lib/db';
import { route, json, fail, readBody, HttpError } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import {
  validateName,
  validateGmail,
  findConflict,
  uniqueErrorMessage
} from '@/lib/validation';
import { sendMail, inviteEmail } from '@/lib/mail';
import { randomToken, sha256 } from '@/lib/security';

export const dynamic = 'force-dynamic';

const SORTS = {
  number: 'participant_number',
  name: 'LOWER(full_name)',
  date: 'created_at',
  items: 'item_count'
};

export const GET = route(async (request) => {
  await requireAdmin();

  const q = new URL(request.url).searchParams;

  const search = (q.get('search') || '').trim().slice(0, 80);
  const filter = q.get('filter') || 'all';
  const sort = SORTS[q.get('sort')] || SORTS.number;
  const dir = q.get('dir') === 'desc' ? 'DESC' : 'ASC';

  const pageSize = Math.min(
    50,
    Math.max(5, parseInt(q.get('pageSize') || '10', 10) || 10)
  );

  const where = [];
  const args = [];

  if (search) {
    const like = `%${search.replace(/[\\%_]/g, (c) => '\\' + c)}%`;

    args.push(like, like);
    where.push(
      `(full_name ILIKE $${args.length - 1} ESCAPE '\\'
        OR gmail ILIKE $${args.length} ESCAPE '\\')`
    );
  }

  if (filter === 'verified') {
    where.push('is_verified = TRUE');
  } else if (filter === 'unverified') {
    where.push('is_verified = FALSE');
  } else if (filter === 'completed') {
    where.push('item_count >= 1');
  } else if (filter === 'incomplete') {
    where.push('item_count = 0');
  }

  const base = `
    (
      SELECT
        u.id,
        u.participant_number,
        u.full_name,
        u.gmail,
        u.is_verified,
        u.created_at,
        u.password_reset_completed,
        (
          SELECT COUNT(*)::int
          FROM wishlist_items w
          WHERE w.user_id = u.id
        ) AS item_count,
        EXISTS (
          SELECT 1
          FROM password_reset_tokens rt
          WHERE rt.user_id = u.id
            AND rt.expires_at >= $${args.length + 1}
        ) AS password_reset_pending
      FROM users u
    )
  `;

  // The expiry timestamp is supplied as a parameter.
  args.push(Date.now());

  const clause = where.length
    ? `WHERE ${where.join(' AND ')}`
    : '';

  const db = await getDb();

  const totalResult = await db.query(
    `SELECT COUNT(*)::int AS count
     FROM ${base}
     ${clause}`,
    args
  );

  const total = Number(totalResult.rows[0].count);

  const allResult = await db.query(
    'SELECT COUNT(*)::int AS count FROM users'
  );

  const totalAll = Number(allResult.rows[0].count);

  const pages = Math.max(1, Math.ceil(total / pageSize));

  const page = Math.min(
    pages,
    Math.max(1, parseInt(q.get('page') || '1', 10) || 1)
  );

  const paginationArgs = [
    ...args,
    pageSize,
    (page - 1) * pageSize
  ];

  const rowsResult = await db.query(
    `SELECT *
     FROM ${base}
     ${clause}
     ORDER BY ${sort} ${dir}, id ASC
     LIMIT $${args.length + 1}
     OFFSET $${args.length + 2}`,
    paginationArgs
  );

  return json({
    totalAll,
    total,
    page,
    pages,
    pageSize,

    rows: rowsResult.rows.map((r) => ({
      id: r.id,
      number: r.participant_number,
      fullName: r.full_name,
      gmail: r.gmail,
      verified: !!r.is_verified,
      itemCount: Number(r.item_count),
      createdAt: r.created_at,
      passwordResetPending: !!r.password_reset_pending,
      passwordResetCompleted: !!r.password_reset_completed
    }))
  });
});

export const POST = route(async (request) => {
  await requireAdmin();

  const body = await readBody(request);

  const n = validateName(body.fullName);
  const g = validateGmail(body.gmail);

  if (n.error || g.error) {
    return fail('Please fix the highlighted fields.', 422, {
      fields: {
        ...(n.error && { fullName: n.error }),
        ...(g.error && { gmail: g.error })
      }
    });
  }

  let id;
  let token;

  try {
    const result = await withTransaction(async (client) => {
      // Serialize participant creation with the draw and wishlist operations.
      const counterLock = await client.query(
        `SELECT value
          FROM meta
          WHERE key = 'participant_counter'
          FOR UPDATE`
      );

      if (!counterLock.rowCount) {
        throw new Error('Participant counter is missing.');
      }

      const completedDraw = await client.query(
        `SELECT 1
         FROM draws
         WHERE draw_status = 'completed'
         LIMIT 1`
      );

      if (completedDraw.rowCount) {
        throw new HttpError(
          403,
          'The draw has started. Reset the draw before adding participants.'
        );
      }

      await client.query(
        'DELETE FROM pending_registrations WHERE expires_at < $1',
        [Date.now()]
      );

      const conflict = await findConflict(client, {
        nameKey: n.key,
        gmailKey: g.key
      });

      if (conflict) {
        throw new HttpError(409, conflict.message, {
          fields: {
            [conflict.field]: conflict.message
          }
        });
      }

      const participantNumber = await nextParticipantNumber(client);

      const userResult = await client.query(
        `INSERT INTO users (
          participant_number,
          full_name,
          name_key,
          gmail,
          gmail_key,
          is_verified
        )
        VALUES ($1, $2, $3, $4, $5, FALSE)
        RETURNING id`,
        [
          participantNumber,
          n.value,
          n.key,
          g.value,
          g.key
        ]
      );

      const participantId = userResult.rows[0].id;

      const setupToken = randomToken(32);
      const tokenHash = sha256(setupToken);
      const expiresAt = Date.now() + 24 * 60 * 60 * 1000;

      await client.query(
        `INSERT INTO setup_tokens (
          token_hash,
          user_id,
          expires_at
        )
        VALUES ($1, $2, $3)`,
        [tokenHash, participantId, expiresAt]
      );

      return {
        id: participantId,
        token: setupToken
      };
    });

    id = result.id;
    token = result.token;

  } catch (error) {
    const unique = uniqueErrorMessage(error);

    if (unique) {
      throw new HttpError(409, unique.message, {
        fields: {
          [unique.field]: unique.message
        }
      });
    }

    throw error;
  }

  let warning = null;

  try {
    await sendMail(
      inviteEmail({
        to: g.value,
        name: n.value,
        token
      })
    );
  } catch (error) {
    console.error('Invite failed:', error);

    const db = await getDb();

    await db.query(
      'DELETE FROM setup_tokens WHERE token_hash = $1',
      [sha256(token)]
    );

    warning =
      'Participant added, but the invitation email could not be sent. Please check your Gmail configuration.';
  }

  return json({ id, warning }, 201);
});
