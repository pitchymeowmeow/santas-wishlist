
import { route, json, fail, readBody, limit } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { rateLimit } from '@/lib/security';
import { validateHttpUrl } from '@/lib/validation';
import { fetchPreview } from '@/lib/preview';

export const POST = route(async (request) => {
  const u = await requireUser();

  limit(
    await rateLimit(`preview:${u.id}`, 40, 60e3),
    'preview requests'
  );

  const url = validateHttpUrl((await readBody(request)).url);

  if (!url) {
    return fail('Please enter a valid http(s) link.', 422);
  }

  try {
    const preview = await fetchPreview(url);
    return json({ image: preview.image || null });
  } catch {
    return json({ image: null });
  }
});
