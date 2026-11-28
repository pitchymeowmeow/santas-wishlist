import { getDb } from '@/lib/db';
import { route, json } from '@/lib/http';
import { requireUser } from '@/lib/auth';
export const dynamic = 'force-dynamic';

// Names only. Gmail addresses are never included.
export const GET = route(async () => {
  const me = requireUser();
  const rows = getDb().prepare(`SELECT u.id, u.full_name AS name, (SELECT COUNT(*) FROM wishlist_items w WHERE w.user_id=u.id) AS itemCount
    FROM users u WHERE u.is_verified=1 AND u.id<>? ORDER BY u.full_name COLLATE NOCASE`).all(me.id);
  return json({ participants: rows });
});
