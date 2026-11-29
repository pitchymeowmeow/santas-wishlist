
const { getDb } = require('./db');
const { fetchPreview } = require('./preview');

async function getWishlist(userId) {
  const db = await getDb();

  const itemsResult = await db.query(
    `SELECT id, item_name, description
     FROM wishlist_items
     WHERE user_id = $1
     ORDER BY id`,
    [userId]
  );

  if (!itemsResult.rows.length) {
    return [];
  }

  const linksResult = await db.query(
    `SELECT id, wishlist_item_id, product_url, product_image
     FROM wishlist_links
     WHERE wishlist_item_id IN (
       SELECT id
       FROM wishlist_items
       WHERE user_id = $1
     )
     ORDER BY id`,
    [userId]
  );

  const linksByItem = new Map();

  for (const link of linksResult.rows) {
    const itemId = link.wishlist_item_id;

    if (!linksByItem.has(itemId)) {
      linksByItem.set(itemId, []);
    }

    linksByItem.get(itemId).push({
      id: link.id,
      url: link.product_url,
      image: link.product_image,
    });
  }

  return itemsResult.rows.map((item) => ({
    id: item.id,
    name: item.item_name,
    description: item.description || '',
    links: linksByItem.get(item.id) || [],
  }));
}

// Fill in missing images from page metadata.
// Best effort: preview failures never block saving.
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

module.exports = {
  getWishlist,
  enrichImages,
};
