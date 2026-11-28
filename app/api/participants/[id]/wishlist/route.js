import { getDb } from '@/lib/db';
import { route, json, fail } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getWishlist } from '@/lib/wishlist';
export const dynamic = 'force-dynamic';

export const GET = route(async (_req, { params }) => {
  requireUser();
  const u = getDb().prepare('SELECT id, full_name FROM users WHERE id=? AND is_verified=1').get(Number(params.id));
  if (!u) return fail('Participant not found.', 404);
  return json({ name: u.full_name, items: getWishlist(u.id) });
});
