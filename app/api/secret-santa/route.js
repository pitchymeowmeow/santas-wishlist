import { getDb, drawCompleted } from '@/lib/db';
import { route, json } from '@/lib/http';
import { requireUser } from '@/lib/auth';
export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const u = requireUser();
  if (!drawCompleted()) return json({ drawComplete: false });
  const mine = getDb().prepare(`SELECT 1 FROM assignments a JOIN draws d ON d.id=a.draw_id AND d.draw_status='completed' WHERE a.giver_user_id=?`).get(u.id);
  return json({ drawComplete: true, included: !!mine });
});
