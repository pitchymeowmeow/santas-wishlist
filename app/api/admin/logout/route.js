import { route, json } from '@/lib/http';
import { destroySession } from '@/lib/auth';
export const POST = route(async () => { destroySession('admin'); return json({ ok: true }); });
