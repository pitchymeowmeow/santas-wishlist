import { route, json, fail, readBody } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import { sendAssignmentEmails } from '@/lib/draw';

// Retries failed deliveries from the SAVED assignments. A failed email never changes an assignment.
export const POST = route(async (request) => {
  requireAdmin();
  if (global.__santaMailing) return fail('Emails are already being sent. Please wait a moment.', 409);
  const { logId } = await readBody(request);
  sendAssignmentEmails({ onlyLogId: logId ? Number(logId) : null }).catch((e) => console.error(e));
  return json({ ok: true }, 202);
});
