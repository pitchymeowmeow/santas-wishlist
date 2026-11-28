
import bcrypt from 'bcryptjs';
import { getDb } from '@/lib/db';
import { route, json, fail, readBody, limit } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import { rateLimit } from '@/lib/security';
import { sendMail, cancellationEmail } from '@/lib/mail';

export const POST = route(async (request) => {
  const admin = requireAdmin();

  // Do not reset while assignment emails are still being sent.
  if (global.__santaMailing) {
    return fail(
      'Assignment emails are still being sent. Please wait before resetting the draw.',
      409
    );
  }

  limit(rateLimit(`reset:${admin.id}`, 5, 15 * 60e3), 'reset attempts');

  const { password } = await readBody(request);
  const db = getDb();

  const row = db.prepare(
    'SELECT password_hash FROM admins WHERE id=?'
  ).get(admin.id);

  if (!password || !(await bcrypt.compare(String(password), row.password_hash))) {
    return fail('Incorrect password.', 401);
  }

  // Get everyone who received an assignment in the active draw.
  const participants = db.prepare(`
  SELECT
    giver.id,
    giver.full_name,
    giver.gmail,
    receiver.full_name AS recipient_name
  FROM assignments a
  JOIN draws d ON d.id = a.draw_id
  JOIN users giver ON giver.id = a.giver_user_id
  JOIN users receiver ON receiver.id = a.receiver_user_id
  WHERE d.draw_status = 'completed'
  ORDER BY giver.full_name
`).all();

  // Cancel the draw while preserving its assignments and history.
  const result = db.prepare(`
    UPDATE draws
    SET draw_status = 'cancelled'
    WHERE draw_status = 'completed'
  `).run();

  if (!result.changes) {
    return fail('There is no active draw to reset.', 409);
  }

  // Send cancellation emails to all participants.
  let notified = 0;
  const failures = [];

  for (const participant of participants) {
    try {
      await sendMail(
        cancellationEmail({
          to: participant.gmail,
          name: participant.full_name,
          recipientName: participant.recipient_name,
        })
      );

      notified++;
    } catch (error) {
      failures.push({
        name: participant.full_name,
        email: participant.gmail,
        error: String(error.message || error).slice(0, 200),
      });
    }
  }

  return json({
    ok: true,
    message: 'The previous draw has been cancelled.',
    total: participants.length,
    notified,
    failed: failures.length,
    failures,
  });
});
