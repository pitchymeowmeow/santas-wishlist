
const { NextResponse } = require('next/server');

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.extra = extra;
  }
}

const json = (data, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store'
    }
  });

const fail = (error, status = 400, extra = {}) =>
  json({ error, ...extra }, status);

// CSRF defence in depth: SameSite=Lax cookies plus
// rejection of cross-origin state-changing requests.
function sameOrigin(request) {
  const origin = request.headers.get('origin');

  // Requests without an Origin header are allowed here.
  // Authentication and other protections still apply.
  if (!origin) return true;

  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);

    return (
      originUrl.protocol === requestUrl.protocol &&
      originUrl.host === requestUrl.host
    );
  } catch {
    return false;
  }
}

const route = (fn) => async (request, ctx) => {
  try {
    if (
      !['GET', 'HEAD'].includes(request.method) &&
      !sameOrigin(request)
    ) {
      return fail('Cross-origin request blocked.', 403);
    }

    return await fn(request, ctx);
  } catch (error) {
    if (error instanceof HttpError) {
      return fail(error.message, error.status, error.extra);
    }

    const message = error && error.message;

    if (message === 'MAX_ITEMS') {
      return fail('You can only have 3 wishlist items.', 409);
    }

    if (message === 'MAX_LINKS') {
      return fail('You can only add 3 product links per item.', 409);
    }

    console.error(error);

    return fail('Something went wrong. Please try again.', 500);
  }
};

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function limit(result, what = 'requests') {
  if (!result.ok) {
    throw new HttpError(
      429,
      `Too many ${what}. Please try again in ${Math.ceil(result.retryAfter / 60) || 1} minute(s).`,
      { retryAfter: result.retryAfter }
    );
  }
}

module.exports = {
  HttpError,
  json,
  fail,
  route,
  readBody,
  limit
};
