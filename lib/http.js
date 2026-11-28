const { NextResponse } = require('next/server');

class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
const json = (data, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error, status = 400, extra = {}) => json({ error, ...extra }, status);

// CSRF defence in depth: SameSite=Lax cookies + reject cross-origin state-changing requests.
function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true; // browsers always send Origin on cross-site POSTs
  try { return new URL(origin).host === request.headers.get('host'); } catch { return false; }
}

const route = (fn) => async (request, ctx) => {
  try {
    if (!['GET', 'HEAD'].includes(request.method) && !sameOrigin(request)) return fail('Cross-origin request blocked.', 403);
    return await fn(request, ctx);
  } catch (e) {
    if (e instanceof HttpError) return fail(e.message, e.status, e.extra);
    const msg = e && e.message;
    if (msg === 'MAX_ITEMS') return fail('You can only have 3 wishlist items.', 409);
    if (msg === 'MAX_LINKS') return fail('You can only add 3 product links per item.', 409);
    console.error(e);
    return fail('Something went wrong. Please try again.', 500);
  }
};

async function readBody(request) { try { return await request.json(); } catch { return {}; } }
function limit(result, what = 'requests') {
  if (!result.ok) throw new HttpError(429, `Too many ${what}. Please try again in ${Math.ceil(result.retryAfter / 60) || 1} minute(s).`, { retryAfter: result.retryAfter });
}

module.exports = { HttpError, json, fail, route, readBody, limit };
