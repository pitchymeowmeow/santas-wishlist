
const dns = require('dns').promises;
const net = require('net');

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);

    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }

  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();

    if (
      l === '::1' ||
      l === '::' ||
      l.startsWith('fc') ||
      l.startsWith('fd') ||
      l.startsWith('fe8') ||
      l.startsWith('fe9') ||
      l.startsWith('fea') ||
      l.startsWith('feb')
    ) return true;

    const mapped = l.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateIp(mapped[1]) : false;
  }

  return true;
}

async function assertPublic(urlStr) {
  const u = new URL(urlStr);

  if (!['http:', 'https:'].includes(u.protocol)) {
    throw new Error('Blocked protocol');
  }

  const host = u.hostname.replace(/^\[|\]$/g, '');

  const addrs = net.isIP(host)
    ? [{ address: host }]
    : await dns.lookup(host, { all: true });

  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
    throw new Error('Blocked host');
  }

  return u;
}

const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

function attr(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const match = tag.match(
    new RegExp(
      `(?:^|\\s)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
      'i'
    )
  );

  return match ? (match[1] ?? match[2] ?? match[3] ?? null) : null;
}

function resolveImage(value, base) {
  if (!value) return null;

  try {
    const cleaned = decode(value.trim());

    if (
      !cleaned ||
      cleaned.startsWith('data:') ||
      cleaned.startsWith('blob:') ||
      cleaned.startsWith('javascript:')
    ) return null;

    const url = new URL(cleaned, base);

    if (!['http:', 'https:'].includes(url.protocol)) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

function extract(html, base) {
  const found = {};

  // Open Graph and Twitter metadata.
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const key = (
      attr(tag, 'property') ||
      attr(tag, 'name') ||
      ''
    ).toLowerCase();

    const content = attr(tag, 'content');

    if (key && content && !found[key]) {
      found[key] = content;
    }
  }

  const candidates = [
    found['og:image:secure_url'],
    found['og:image'],
    found['twitter:image'],
    found['twitter:image:src'],
    found['twitter:image0'],
  ];

  // Image link metadata.
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    const rel = (attr(tag, 'rel') || '').toLowerCase();

    if (rel.split(/\s+/).includes('image_src')) {
      candidates.push(attr(tag, 'href'));
    }
  }

  // JSON-LD product images.
  for (const match of html.matchAll(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  )) {
    try {
      const data = JSON.parse(match[1]);

      function collectImages(value) {
        if (!value) return;

        if (typeof value === 'string') {
          candidates.push(value);
          return;
        }

        if (Array.isArray(value)) {
          value.forEach(collectImages);
          return;
        }

        if (typeof value === 'object') {
          if (value.url) collectImages(value.url);
          if (value.contentUrl) collectImages(value.contentUrl);
          if (value.image) collectImages(value.image);
        }
      }

      collectImages(data);
    } catch {
      // Ignore malformed JSON-LD.
    }
  }

  // HTML image tags and lazy-loaded images.
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    candidates.push(
      attr(tag, 'src'),
      attr(tag, 'data-src'),
      attr(tag, 'data-lazy-src'),
      attr(tag, 'data-original'),
      attr(tag, 'data-image'),
      attr(tag, 'content')
    );

    // srcset: use the first available candidate.
    const srcset = attr(tag, 'srcset') || attr(tag, 'data-srcset');

    if (srcset) {
      const first = srcset.split(',')[0].trim().split(/\s+/)[0];
      candidates.push(first);
    }
  }

  // Choose the first usable image URL.
  let image = null;

  for (const candidate of candidates) {
    image = resolveImage(candidate, base);

    if (image) break;
  }

  return {
    image,
    title: found['og:title']
      ? decode(found['og:title']).slice(0, 150)
      : null,
  };
}


function getShopeeImage(urlStr) {
  try {
    const productUrl = new URL(urlStr);

    // Only process genuine Shopee product URLs.
    const host = productUrl.hostname.toLowerCase();

    if (
      host !== 'shopee.ph' &&
      !host.endsWith('.shopee.ph') &&
      host !== 'shopee.com' &&
      !host.endsWith('.shopee.com')
    ) {
      return null;
    }

    const imageIds = productUrl.searchParams.get('image_ids');

    if (!imageIds) return null;

    // Use the first image ID if multiple are provided.
    const imageId = imageIds.split(',')[0].trim();

    // Accept only valid Shopee image identifiers.
    if (!/^[a-zA-Z0-9_-]+$/.test(imageId)) {
      return null;
    }

    return `https://down-ph.img.susercontent.com/file/${imageId}`;
  } catch {
    return null;
  }
}


async function fetchPreview(
  urlStr,
  { timeoutMs = 7000, maxBytes = 1024 * 1024 } = {}
) {
    // Use Shopee's image ID directly when available.
  const shopeeImage = getShopeeImage(urlStr);

  if (shopeeImage) {
    return {
      image: shopeeImage,
      title: null,
    };
  }
  const controller = new AbortController();

  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let current = urlStr;

    for (let hop = 0; hop < 4; hop++) {
      await assertPublic(current);

      const response = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; SantasWishlistBot/1.0)',
          Accept:
            'text/html,application/xhtml+xml,image/avif,image/webp,image/apng,image/svg+xml,image/*;q=0.8',
        },
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        current = new URL(
          response.headers.get('location'),
          current
        ).toString();

        continue;
      }

      if (!response.ok) {
        return { image: null, title: null };
      }

      const contentType = (
        response.headers.get('content-type') || ''
      ).toLowerCase();

      // Direct image links, including SVG and WebP.
      if (contentType.startsWith('image/')) {
        return { image: current, title: null };
      }

      if (
        !contentType.includes('html') &&
        !contentType.includes('xhtml')
      ) {
        return { image: null, title: null };
      }

      if (!response.body) {
        return { image: null, title: null };
      }

      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;

      try {
        while (size < maxBytes) {
          const { done, value } = await reader.read();

          if (done) break;

          const remaining = maxBytes - size;
          const chunk = value.subarray(0, remaining);

          chunks.push(chunk);
          size += chunk.length;

          if (chunk.length < value.length) break;
        }
      } finally {
        try {
          await reader.cancel();
        } catch {}
      }

      const html = Buffer.concat(chunks).toString('utf8');

      return extract(html, current);
    }

    return { image: null, title: null };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  fetchPreview,
  isPrivateIp,
  extract,
};
