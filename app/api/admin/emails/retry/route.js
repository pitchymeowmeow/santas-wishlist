
import { route, json, fail, readBody } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import { sendAssignmentEmails } from '@/lib/draw';

// Retries failed deliveries from saved assignments.
// A failed email never changes an assignment.
export const POST = route(async (request) => {
  await requireAdmin();

  if (global.__santaMailing) {
    return fail('Emails are already being sent. Please wait a moment.', 409);
  }

  const { logId } = await readBody(request);

  const onlyLogId =
    logId === undefined || logId === null || logId === ''
      ? null
      : Number(logId);

  if (onlyLogId !== null && (!Number.isSafeInteger(onlyLogId) || onlyLogId <= 0)) {
    return fail('Invalid email log ID.', 422);
  }

  sendAssignmentEmails({ onlyLogId }).catch((error) => {
    console.error('Assignment email retry failed:', error);
  });

  return json({ ok: true }, 202);
});
