
import { getDb, drawCompleted } from '@/lib/db';
import { route, json, fail, readBody, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { validateItemInput } from '@/lib/validation';
import { getWishlist, enrichImages } from '@/lib/wishlist';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const u = requireUser();
  return json({ items: getWishlist(u.id), max: 3, locked: drawCompleted() });
});

export const POST = route(async (request) => {
  const u = requireUser();

  if (drawCompleted()) {
    return fail('Wishlists are locked because the Secret Santa draw has started.', 403);
  }

  const body = await readBody(request);
  const v = validateItemInput(body);

  if (v.error) return fail(v.error, 422);

  const description = body.description === undefined || body.description === null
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
  const db = getDb();

  db.transaction(() => {
    if (db.prepare('SELECT COUNT(*) c FROM wishlist_items WHERE user_id=?').get(u.id).c >= 3) {
      throw new HttpError(409, 'You already have 3 wishlist items. Edit or delete one first.');
    }

    const id = db.prepare(
      'INSERT INTO wishlist_items(user_id, item_name, description) VALUES (?,?,?)'
    ).run(u.id, v.name, description).lastInsertRowid;

    const ins = db.prepare(
      'INSERT INTO wishlist_links(wishlist_item_id,product_url,product_image) VALUES (?,?,?)'
    );

    links.forEach((l) => ins.run(id, l.url, l.image));
  }).immediate();

  return json({ items: getWishlist(u.id) }, 201);
});
