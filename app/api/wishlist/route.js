
import { getDb, drawCompleted, withTransaction } from '@/lib/db';
import {
  route,
  json,
  fail,
  readBody,
  HttpError
} from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { validateItemInput } from '@/lib/validation';
import { getWishlist, enrichImages } from '@/lib/wishlist';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const u = await requireUser();

  const items = await getWishlist(u.id);
  const locked = await drawCompleted();

  return json({
    items,
    max: 3,
    locked
  });
});

export const POST = route(async (request) => {
  const u = await requireUser();

  const body = await readBody(request);
  const v = validateItemInput(body);

  if (v.error) {
    return fail(v.error, 422);
  }

  const description =
    body.description === undefined || body.description === null
      ? ''
      : typeof body.description === 'string'
        ? body.description.trim()
        : null;

  if (description === null) {
    return fail('Description must be text.', 422);
  }

  if (description.length > 500) {
    return fail('Description must not exceed 500 characters.', 422);
  }

  // Fetch product images before saving the wishlist item.
  const links = await enrichImages(v.links);

  const id = await withTransaction(async (client) => {
    // Coordinate with the draw and registration operations.
    await client.query(
      `SELECT value
       FROM meta
       WHERE key = 'participant_counter'
       FOR UPDATE`
    );

    const completedDraw = await client.query(
      `SELECT 1
       FROM draws
       WHERE draw_status = 'completed'
       LIMIT 1`
    );

    if (completedDraw.rowCount) {
      throw new HttpError(
        403,
        'Wishlists are locked because the Secret Santa draw has started.'
      );
    }

    // Lock this participant's row to prevent simultaneous additions
    // from exceeding the three-item limit.
    const userResult = await client.query(
      `SELECT id
       FROM users
       WHERE id = $1 AND is_verified = TRUE
       FOR UPDATE`,
      [u.id]
    );

    if (!userResult.rowCount) {
      throw new HttpError(401, 'Your participant account is no longer available.');
    }

    const countResult = await client.query(
      `SELECT COUNT(*)::INTEGER AS count
       FROM wishlist_items
       WHERE user_id = $1`,
      [u.id]
    );

    if (Number(countResult.rows[0].count) >= 3) {
      throw new HttpError(
        409,
        'You already have 3 wishlist items. Edit or delete one first.'
      );
    }

    const insertResult = await client.query(
      `INSERT INTO wishlist_items (
        user_id,
        item_name,
        description
      )
      VALUES ($1, $2, $3)
      RETURNING id`,
      [u.id, v.name, description]
    );

    const itemId = insertResult.rows[0].id;

    for (const link of links) {
      await client.query(
        `INSERT INTO wishlist_links (
          wishlist_item_id,
          product_url,
          product_image
        )
        VALUES ($1, $2, $3)`,
        [itemId, link.url, link.image]
      );
    }

    return itemId;
  });

  const items = await getWishlist(u.id);

  return json({ items }, 201);
});
