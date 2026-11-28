import { getDb, drawCompleted } from '@/lib/db';
import { route, json } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  requireAdmin();
  const db = getDb();
  const s = db.prepare(`SELECT COUNT(*) total,
      COALESCE(SUM(is_verified=1),0) verified,
      COALESCE(SUM(is_verified=0),0) unverified,
      COALESCE(SUM((SELECT COUNT(*) FROM wishlist_items w WHERE w.user_id=users.id) >= 1),0) completed
    FROM users`).get();
  const items = db.prepare('SELECT COUNT(*) c FROM wishlist_items').get().c;
  return json({
    totalParticipants: s.total, verified: s.verified, unverified: s.unverified,
    completedWishlists: s.completed, withoutWishlists: s.total - s.completed,
    totalItems: items, drawStatus: drawCompleted() ? 'Completed' : 'Not Started',
  });
});
