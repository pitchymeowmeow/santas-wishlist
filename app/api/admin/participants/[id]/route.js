
import { getDb, withTransaction } from '@/lib/db';
import { route, json, fail, readBody, HttpError } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import {
  validateName,
  validateGmail,
  findConflict,
  uniqueErrorMessage
} from '@/lib/validation';
import { getWishlist } from '@/lib/wishlist';

export const dynamic = 'force-dynamic';

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export const GET = route(async (_req, { params }) => {
  await requireAdmin();

  const id = validId(params.id);

  if (!id) {
    return fail('Participant not found.', 404);
  }

  const db = await getDb();

  const result = await db.query(
    'SELECT * FROM users WHERE id = $1 LIMIT 1',
    [id]
  );

  const u = result.rows[0];

  if (!u) {
    return fail('Participant not found.', 404);
  }

  const items = await getWishlist(u.id);

  return json({
    id: u.id,
    number: u.participant_number,
    fullName: u.full_name,
    gmail: u.gmail,
    verified: !!u.is_verified,
    items
  });
});

export const PUT = route(async (request, { params }) => {
  await requireAdmin();

  const id = validId(params.id);

  if (!id) {
    return fail('Participant not found.', 404);
  }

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

  try {
    await withTransaction(async (client) => {
      // Coordinate participant changes with the draw process.
      await client.query(
        `SELECT value
         FROM meta
         WHERE key = 'participant_counter'
         FOR UPDATE`
      );

      const currentResult = await client.query(
        'SELECT * FROM users WHERE id = $1 FOR UPDATE',
        [id]
      );

      const cur = currentResult.rows[0];

      if (!cur) {
        throw new HttpError(404, 'Participant not found.');
      }

      const verified = !!cur.is_verified;
      const gmailChanged = g.key !== cur.gmail_key;
      const wants =
        body.isVerified === undefined ? verified : !!body.isVerified;

      const drawResult = await client.query(
        `SELECT 1
         FROM draws
         WHERE draw_status = 'completed'
         LIMIT 1`
      );

      const completed = drawResult.rowCount > 0;

      if (wants !== verified && completed) {
        throw new HttpError(
          403,
          'Verification cannot be changed while a draw is active. Reset the draw first.'
        );
      }

      let nextVerified = verified;

      if (wants && !verified) {
        if (!body.confirmVerify) {
          throw new HttpError(
            422,
            'Please confirm that you have manually verified this Gmail address.',
            {
              fields: {
                verified: 'Confirmation required.'
              }
            }
          );
        }

        nextVerified = true;
      } else if (!wants) {
        nextVerified = false;
      }

      if (gmailChanged && !(body.confirmVerify && wants)) {
        nextVerified = false;
      }

      const conflict = await findConflict(client, {
        nameKey: n.key,
        gmailKey: g.key,
        excludeUserId: cur.id
      });

      if (conflict) {
        throw new HttpError(409, conflict.message, {
          fields: {
            [conflict.field]: conflict.message
          }
        });
      }

      await client.query(
        `UPDATE users
         SET full_name = $1,
             name_key = $2,
             gmail = $3,
             gmail_key = $4,
             is_verified = $5,
             updated_at = NOW()
         WHERE id = $6`,
        [
          n.value,
          n.key,
          g.value,
          g.key,
          nextVerified,
          cur.id
        ]
      );
    });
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

  return json({ ok: true });
});

export const DELETE = route(async (_req, { params }) => {
  await requireAdmin();

  const id = validId(params.id);

  if (!id) {
    return fail('Participant not found.', 404);
  }

  await withTransaction(async (client) => {
    // Coordinate deletion and renumbering with the draw process.
    await client.query(
      `SELECT value
       FROM meta
       WHERE key = 'participant_counter'
       FOR UPDATE`
    );

    const drawResult = await client.query(
      `SELECT 1
       FROM draws
       WHERE draw_status = 'completed'
       LIMIT 1`
    );

    if (drawResult.rowCount) {
      throw new HttpError(
        409,
        'Participants cannot be deleted after the draw has started. Reset the draw first.'
      );
    }

    const deleteResult = await client.query(
      'DELETE FROM users WHERE id = $1 RETURNING id',
      [id]
    );

    if (!deleteResult.rowCount) {
      throw new HttpError(404, 'Participant not found.');
    }

    // Explicitly invalidate the deleted participant's sessions.
    await client.query(
      `DELETE FROM sessions
       WHERE kind = 'user' AND subject_id = $1`,
      [id]
    );

    const remainingResult = await client.query(
      `SELECT id
       FROM users
       ORDER BY participant_number, id
       FOR UPDATE`
    );

    const remaining = remainingResult.rows;

    // Temporarily use negative numbers to avoid unique-number conflicts.
    for (let i = 0; i < remaining.length; i++) {
      await client.query(
        'UPDATE users SET participant_number = $1 WHERE id = $2',
        [-(i + 1), remaining[i].id]
      );
    }

    // Assign the final sequential participant numbers.
    for (let i = 0; i < remaining.length; i++) {
      await client.query(
        'UPDATE users SET participant_number = $1 WHERE id = $2',
        [i + 1, remaining[i].id]
      );
    }

    await client.query(
      `UPDATE meta
       SET value = $1
       WHERE key = 'participant_counter'`,
      [String(remaining.length)]
    );
  });

  return json({ ok: true });
});
