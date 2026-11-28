import { getDb } from '@/lib/db';
import { route, json, fail } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getWishlist } from '@/lib/wishlist';
export const dynamic = 'force-dynamic';

// Returns ONLY the logged-in user's own recipient. The giver of this user is never exposed.
export const GET = route(async () => {
  const u = requireUser();
  const r = getDb().prepare(`SELECT r.id, r.full_name FROM assignments a
    JOIN draws d ON d.id=a.draw_id AND d.draw_status='completed'
    JOIN users r ON r.id=a.receiver_user_id WHERE a.giver_user_id=?`).get(u.id);
  if (!r) return fail('Your Secret Santa assignment is not available yet.', 404);
  return json({ recipient: { name: r.full_name, items: getWishlist(r.id) } });
});
