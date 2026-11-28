import { drawCompleted } from '@/lib/db';
import { route, json } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getDrawReadiness, startDraw, sendAssignmentEmails, getResults } from '@/lib/draw';
export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  requireAdmin();
  const r = getDrawReadiness(); const db = getDb();
  const totals = db.prepare('SELECT COUNT(*) total, COALESCE(SUM(is_verified=1),0) verified FROM users').get();
  const completed = drawCompleted();
  const body = {
    status: completed ? 'Completed' : 'Not Started',
    totalParticipants: totals.total, verified: totals.verified,
    completedWishlists: r.eligible.length - r.needWishlist.length,
    eligible: r.eligible.map((u) => ({ id: u.id, number: u.number, name: u.name, items: u.items })),
    needWishlist: r.needWishlist.map((u) => ({ id: u.id, number: u.number, name: u.name })),
    blockers: r.blockers, canStart: !completed && r.blockers.length === 0,
    mailing: !!global.__santaMailing,
  };
  if (completed) {
    const results = getResults();
    body.results = results.map((x) => ({ assignmentId: x.assignment_id, logId: x.log_id, giverNumber: x.giver_number, secretNumber: x.secret_santa_number, giverName: x.giver_name, giverGmail: x.giver_gmail, receiverNumber: x.receiver_number, receiverName: x.receiver_name, emailStatus: x.email_status, error: x.error_message, attempts: x.attempts }));
  }
  return json(body);
});

export const POST = route(async () => {
  requireAdmin();
  const drawId = startDraw();                       // 1) assignments saved permanently first
  sendAssignmentEmails().catch((e) => console.error(e)); // 2) then emails, in the background, from the saved data
  return json({ ok: true, drawId }, 201);
});
