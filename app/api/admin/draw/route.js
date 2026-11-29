
import { getDb, drawCompleted } from '@/lib/db';
import { route, json } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import {
  getDrawReadiness,
  startDraw,
  sendAssignmentEmails,
  getResults
} from '@/lib/draw';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireAdmin();

  const readiness = await getDrawReadiness();
  const db = await getDb();

  const totalsResult = await db.query(`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE is_verified = TRUE)::int AS verified
    FROM users
  `);

  const totals = totalsResult.rows[0];
  const completed = await drawCompleted();

  const body = {
    status: completed ? 'Completed' : 'Not Started',
    totalParticipants: Number(totals.total),
    verified: Number(totals.verified),

    completedWishlists:
      readiness.eligible.length - readiness.needWishlist.length,

    eligible: readiness.eligible.map((u) => ({
      id: u.id,
      number: u.number,
      name: u.name,
      items: u.items
    })),

    needWishlist: readiness.needWishlist.map((u) => ({
      id: u.id,
      number: u.number,
      name: u.name
    })),

    blockers: readiness.blockers,
    canStart: !completed && readiness.blockers.length === 0,
    mailing: !!global.__santaMailing
  };

  if (completed) {
    const results = await getResults();

    body.results = results.map((x) => ({
      assignmentId: x.assignment_id,
      logId: x.log_id,
      giverNumber: x.giver_number,
      secretNumber: x.secret_santa_number,
      giverName: x.giver_name,
      giverGmail: x.giver_gmail,
      receiverNumber: x.receiver_number,
      receiverName: x.receiver_name,
      emailStatus: x.email_status,
      error: x.error_message,
      attempts: x.attempts
    }));
  }

  return json(body);
});

export const POST = route(async () => {
  await requireAdmin();

  // Save assignments permanently before sending any emails.
  const drawId = await startDraw();

  // Send emails in the background using the saved assignments.
  sendAssignmentEmails().catch((error) => {
    console.error('Assignment email sending failed:', error);
  });

  return json({ ok: true, drawId }, 201);
});
