
import { getDb } from '@/lib/db';
import { route } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getWishlist } from '@/lib/wishlist';

export const dynamic = 'force-dynamic';

export const GET = route(async (request, { params }) => {
  await requireUser();

  const { id } = await params;
  const db = await getDb();

  const participant = await db.query(
    `SELECT id, full_name
     FROM users
     WHERE id = $1 AND is_verified = TRUE`,
    [id]
  );

  if (!participant.rowCount) {
    return Response.json(
      { error: 'Participant not found.' },
      { status: 404 }
    );
  }

  const items = await getWishlist(id);

  return Response.json({
    participant: participant.rows[0],
    items
  });
});
