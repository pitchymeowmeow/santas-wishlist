
const { getDb } = require('./db');
const { fetchPreview } = require('./preview');

function getWishlist(userId) {
  const db = getDb();

  const items = db.prepare(
    'SELECT id, item_name, description FROM wishlist_items WHERE user_id=? ORDER BY id'
  ).all(userId);

  const links = db.prepare(
    'SELECT id, wishlist_item_id, product_url, product_image FROM wishlist_links WHERE wishlist_item_id IN (SELECT id FROM wishlist_items WHERE user_id=?) ORDER BY id'
  ).all(userId);

  return items.map((i) => ({
    id: i.id,
    name: i.item_name,
    description: i.description || '',
    links: links
      .filter((l) => l.wishlist_item_id === i.id)
      .map((l) => ({
        id: l.id,
        url: l.product_url,
        image: l.product_image,
      })),
  }));
}

// Fill in missing images from page metadata (best effort, never blocks saving).

async function enrichImages(links) {
  return Promise.all(
    links.map(async (link) => {
      try {
        const preview = await fetchPreview(link.url);

        return {
          ...link,
          image: preview.image || link.image || null,
        };
      } catch {
        return link;
      }
    })
  );
}

module.exports = { getWishlist, enrichImages };
