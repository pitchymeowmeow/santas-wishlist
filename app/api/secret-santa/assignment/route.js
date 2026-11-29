
import { getDb } from '@/lib/db';
import { route, json, fail } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getWishlist } from '@/lib/wishlist';

export const dynamic = 'force-dynamic';

// Returns ONLY the logged-in user's own recipient.
// The giver of this user is never exposed.
export const GET = route(async () => {
  const u = await requireUser();
  const db = await getDb();

  const result = await db.query(
    `SELECT r.id, r.full_name
     FROM assignments a
     JOIN draws d
       ON d.id = a.draw_id
       AND d.draw_status = 'completed'
     JOIN users r
       ON r.id = a.receiver_user_id
     WHERE a.giver_user_id = $1
     LIMIT 1`,
    [u.id]
  );

  const recipient = result.rows[0];

  if (!recipient) {
    return fail(
      'Your Secret Santa assignment is not available yet.',
      404
    );
  }

  const items = await getWishlist(recipient.id);

  return json({
    recipient: {
      name: recipient.full_name,
      items
    }
  });
});
