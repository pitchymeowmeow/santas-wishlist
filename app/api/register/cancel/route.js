import { getDb } from '@/lib/db';
import { route, json, readBody } from '@/lib/http';

// "Change Gmail": releases the reserved name/Gmail so the user can start over.
export const POST = route(async (request) => {
  const { reference } = await readBody(request);
  const db = getDb();
  const row = db.prepare("SELECT pending_id FROM otps WHERE registration_reference=? AND purpose='register'").get(String(reference || ''));
  if (row?.pending_id) db.prepare('DELETE FROM pending_registrations WHERE id=?').run(row.pending_id);
  return json({ ok: true });
});
