
import { getDb, drawCompleted } from '@/lib/db';
import { route, json } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireAdmin();

  const db = await getDb();

  const statsResult = await db.query(`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE is_verified = TRUE)::int AS verified,
      COUNT(*) FILTER (WHERE is_verified = FALSE)::int AS unverified,
      COUNT(*) FILTER (
        WHERE EXISTS (
          SELECT 1
          FROM wishlist_items w
          WHERE w.user_id = users.id
        )
      )::int AS completed
    FROM users
  `);

  const s = statsResult.rows[0];

  const itemsResult = await db.query(
    'SELECT COUNT(*)::int AS count FROM wishlist_items'
  );

  const totalParticipants = Number(s.total);
  const completedWishlists = Number(s.completed);

  return json({
    totalParticipants,
    verified: Number(s.verified),
    unverified: Number(s.unverified),
    completedWishlists,
    withoutWishlists: totalParticipants - completedWishlists,
    totalItems: Number(itemsResult.rows[0].count),
    drawStatus: (await drawCompleted()) ? 'Completed' : 'Not Started',
  });
});
