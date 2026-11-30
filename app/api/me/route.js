
import { route, json } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { drawCompleted } from '@/lib/db';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const u = await requireUser();
  const drawStarted = await drawCompleted();

  return json({
    id: u.id,
    fullName: u.full_name,
    drawStarted
  });
});
