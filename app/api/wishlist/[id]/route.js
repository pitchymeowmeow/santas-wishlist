
import { withTransaction } from '@/lib/db';
import { route, json, fail, readBody, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { validateItemInput } from '@/lib/validation';
import { getWishlist, enrichImages } from '@/lib/wishlist';

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export const PUT = route(async (request, { params }) => {
  const u = await requireUser();
  const id = validId(params.id);

  if (!id) {
    return fail('Wishlist item not found.', 404);
  }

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

  const links = await enrichImages(v.links);

  await withTransaction(async (client) => {
    // Coordinate with the draw process and prevent edits after the draw.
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

    const itemResult = await client.query(
      `SELECT id
       FROM wishlist_items
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [id, u.id]
    );

    if (!itemResult.rowCount) {
      throw new HttpError(404, 'Wishlist item not found.');
    }

    await client.query(
      `UPDATE wishlist_items
       SET item_name = $1,
           description = $2,
           updated_at = NOW()
       WHERE id = $3 AND user_id = $4`,
      [v.name, description, id, u.id]
    );

    await client.query(
      'DELETE FROM wishlist_links WHERE wishlist_item_id = $1',
      [id]
    );

    for (const link of links) {
      await client.query(
        `INSERT INTO wishlist_links (
          wishlist_item_id,
          product_url,
          product_image
        )
        VALUES ($1, $2, $3)`,
        [id, link.url, link.image]
      );
    }
  });

  const items = await getWishlist(u.id);

  return json({ items });
});

export const DELETE = route(async (_request, { params }) => {
  const u = await requireUser();
  const id = validId(params.id);

  if (!id) {
    return fail('Wishlist item not found.', 404);
  }

  await withTransaction(async (client) => {
    // Coordinate with the draw process and prevent deletion after the draw.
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

    const deleteResult = await client.query(
      `DELETE FROM wishlist_items
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, u.id]
    );

    if (!deleteResult.rowCount) {
      throw new HttpError(404, 'Wishlist item not found.');
    }
  });

  const items = await getWishlist(u.id);

  return json({ items });
});
