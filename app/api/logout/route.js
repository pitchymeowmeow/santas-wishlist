
import { route, json } from '@/lib/http';
import { destroySession } from '@/lib/auth';

export const POST = route(async () => {
  await destroySession('user');

  return json({ ok: true });
});
