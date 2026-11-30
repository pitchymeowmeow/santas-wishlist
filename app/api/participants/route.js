
import { getDb } from '@/lib/db';
import { route } from '@/lib/http';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireUser();

  const db = await getDb();

  const result = await db.query(`
    SELECT
      u.id,
      u.full_name AS name,
      COUNT(w.id)::int AS "itemCount"
    FROM users u
    LEFT JOIN wishlist_items w ON w.user_id = u.id
    WHERE u.is_verified = TRUE
    GROUP BY u.id, u.full_name, u.participant_number
    ORDER BY u.participant_number ASC, u.full_name ASC
  `);

  return Response.json({
    participants: result.rows
  });
});
