
import { getDb, drawCompleted } from '@/lib/db';
import { route, json } from '@/lib/http';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const user = await requireUser();

  const completed = await drawCompleted();

  if (!completed) {
    return json({ drawComplete: false });
  }

  const db = await getDb();

  const result = await db.query(
    `SELECT 1
     FROM assignments a
     JOIN draws d
       ON d.id = a.draw_id
     WHERE d.draw_status = 'completed'
       AND a.giver_user_id = $1
     LIMIT 1`,
    [user.id]
  );

  return json({
    drawComplete: true,
    included: result.rowCount > 0,
  });
});
