import { getDb, nextParticipantNumber, drawCompleted } from '@/lib/db';
import { route, json, fail, readBody, HttpError } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import { validateName, validateGmail, findConflict, uniqueErrorMessage } from '@/lib/validation';
import { sendMail, inviteEmail } from '@/lib/mail';
import { randomToken, sha256 } from '@/lib/security';

export const dynamic = 'force-dynamic';

const SORTS = { number: 'participant_number', name: 'full_name COLLATE NOCASE', date: 'created_at', items: 'item_count' };

export const GET = route(async (request) => {
  requireAdmin();
  const q = new URL(request.url).searchParams;
  const search = (q.get('search') || '').trim().slice(0, 80);
  const filter = q.get('filter') || 'all';
  const sort = SORTS[q.get('sort')] || SORTS.number;
  const dir = q.get('dir') === 'desc' ? 'DESC' : 'ASC';
  const pageSize = Math.min(50, Math.max(5, parseInt(q.get('pageSize') || '10', 10) || 10));
  const where = []; const args = [];
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
    where.push("(full_name LIKE ? ESCAPE '\\' OR gmail LIKE ? ESCAPE '\\')"); args.push(like, like);
  }
  if (filter === 'verified') where.push('is_verified=1');
  if (filter === 'unverified') where.push('is_verified=0');
  if (filter === 'completed') where.push('item_count>=1');
  if (filter === 'incomplete') where.push('item_count=0');
  const base = `(SELECT
      u.id,
      u.participant_number,
      u.full_name,
      u.gmail,
      u.is_verified,
      u.created_at,
      u.password_reset_completed,
      (SELECT COUNT(*)
        FROM wishlist_items w
        WHERE w.user_id = u.id
      ) AS item_count,
      EXISTS (
        SELECT 1
        FROM password_reset_tokens rt
        WHERE rt.user_id = u.id
          AND rt.expires_at >= ${Date.now()}
      ) AS password_reset_pending
    FROM users u)`;
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const db = getDb();
  const total = db.prepare(`SELECT COUNT(*) c FROM ${base} ${clause}`).get(...args).c;
  const totalAll = db.prepare('SELECT COUNT(*) c FROM users').get().c;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, parseInt(q.get('page') || '1', 10) || 1));
  const rows = db.prepare(`SELECT * FROM ${base} ${clause} ORDER BY ${sort} ${dir}, id ASC LIMIT ? OFFSET ?`).all(...args, pageSize, (page - 1) * pageSize);
  return json({
    totalAll, total, page, pages, pageSize,
    rows: rows.map((r) => ({
      id: r.id,
      number: r.participant_number,
      fullName: r.full_name,
      gmail: r.gmail,
      verified: !!r.is_verified,
      itemCount: r.item_count,
      createdAt: r.created_at,
      passwordResetPending: !!r.password_reset_pending,
      passwordResetCompleted: !!r.password_reset_completed
    })),
  });
});


export const POST = route(async (request) => {
  requireAdmin();

  const body = await readBody(request);
  const n = validateName(body.fullName);
  const g = validateGmail(body.gmail);

  if (n.error || g.error) {
    return fail('Please fix the highlighted fields.', 422, {
      fields: {
        ...(n.error && { fullName: n.error }),
        ...(g.error && { gmail: g.error }),
      },
    });
  }

  if (drawCompleted()) {
    return fail('The draw has started. Reset the draw before adding participants.', 403);
  }

  const db = getDb();
  let id;
  let token;

  try {
    const result = db.transaction(() => {
      db.prepare('DELETE FROM pending_registrations WHERE expires_at < ?').run(Date.now());

      const c = findConflict(db, {
        nameKey: n.key,
        gmailKey: g.key,
      });

      if (c) {
        throw new HttpError(409, c.message, {
          fields: { [c.field]: c.message },
        });
      }

      const participantId = Number(
        db.prepare(`
          INSERT INTO users (
            participant_number,
            full_name,
            name_key,
            gmail,
            gmail_key,
            is_verified
          )
          VALUES (?, ?, ?, ?, ?, 0)
        `).run(
          nextParticipantNumber(db),
          n.value,
          n.key,
          g.value,
          g.key
        ).lastInsertRowid
      );

      const setupToken = randomToken(32);
      const tokenHash = sha256(setupToken);
      const expiresAt = Date.now() + 24 * 60 * 60 * 1000;

      db.prepare(`
        INSERT INTO setup_tokens (token_hash, user_id, expires_at)
        VALUES (?, ?, ?)
      `).run(tokenHash, participantId, expiresAt);

      return {
        id: participantId,
        token: setupToken,
      };
    }).immediate();

    id = result.id;
    token = result.token;

  } catch (e) {
    const u = uniqueErrorMessage(e);

    if (u) {
      throw new HttpError(409, u.message, {
        fields: { [u.field]: u.message },
      });
    }

    throw e;
  }

  let warning = null;

  try {
    await sendMail(
      inviteEmail({
        to: g.value,
        name: n.value,
        token,
      })
    );
  } catch (e) {
    console.error('Invite failed', e);

    db.prepare('DELETE FROM setup_tokens WHERE token_hash = ?')
      .run(sha256(token));

    warning = 'Participant added, but the invitation email could not be sent. Please check your Gmail configuration.';
  }

  return json({ id, warning }, 201);
});
