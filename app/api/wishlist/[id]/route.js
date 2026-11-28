
import { getDb, drawCompleted } from '@/lib/db';
import { route, json, fail, readBody } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { validateItemInput } from '@/lib/validation';
import { getWishlist, enrichImages } from '@/lib/wishlist';

const own = (db, id, userId) =>
  db.prepare('SELECT id FROM wishlist_items WHERE id=? AND user_id=?').get(id, userId);

export const PUT = route(async (request, { params }) => {
  const u = requireUser();
  const db = getDb();
  const id = Number(params.id);

  if (drawCompleted()) {
    return fail('Wishlists are locked because the Secret Santa draw has started.', 403);
  }

  if (!own(db, id, u.id)) {
    return fail('Wishlist item not found.', 404);
  }

  const body = await readBody(request);
  const v = validateItemInput(body);

  if (v.error) return fail(v.error, 422);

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

  db.transaction(() => {
    db.prepare(
      "UPDATE wishlist_items SET item_name=?, description=?, updated_at=datetime('now') WHERE id=?"
    ).run(v.name, description, id);

    db.prepare(
      'DELETE FROM wishlist_links WHERE wishlist_item_id=?'
    ).run(id);

    const ins = db.prepare(
      'INSERT INTO wishlist_links(wishlist_item_id,product_url,product_image) VALUES (?,?,?)'
    );

    links.forEach((l) => ins.run(id, l.url, l.image));
  }).immediate();

  return json({ items: getWishlist(u.id) });
});

export const DELETE = route(async (_req, { params }) => {
  const u = requireUser();
  const db = getDb();
  const id = Number(params.id);

  if (drawCompleted()) {
    return fail('Wishlists are locked because the Secret Santa draw has started.', 403);
  }

  if (!own(db, id, u.id)) {
    return fail('Wishlist item not found.', 404);
  }

  db.prepare('DELETE FROM wishlist_items WHERE id=?').run(id);

  return json({ items: getWishlist(u.id) });
});
