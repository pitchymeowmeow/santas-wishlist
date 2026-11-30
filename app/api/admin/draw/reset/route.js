import { requireAdmin } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { fail, json, limit, readBody, route } from "@/lib/http";
import { cancellationEmail, sendMail } from "@/lib/mail";
import { rateLimit } from "@/lib/security";
import bcrypt from "bcryptjs";

export const POST = route(async (request) => {
  const admin = await requireAdmin();

  if (global.__santaMailing) {
    return fail(
      "Assignment emails are still being sent. Please wait before resetting the draw.",
      409,
    );
  }

  limit(await rateLimit(`reset:${admin.id}`, 5, 15 * 60e3), "reset attempts");

  const { password } = await readBody(request);
  const db = await getDb();

  const result = await db.query(
    "SELECT password_hash FROM admins WHERE id = $1",
    [admin.id],
  );

  const adminRecord = result.rows[0];

  if (
    !adminRecord ||
    !password ||
    !(await bcrypt.compare(String(password), adminRecord.password_hash))
  ) {
    return fail("Incorrect password.", 401);
  }

  const resetResult = await withTransaction(async (client) => {
    // Lock the draw row so another reset cannot cancel it simultaneously.
    const drawResult = await client.query(
      `SELECT id
       FROM draws
       WHERE draw_status = 'completed'
       ORDER BY id DESC
       LIMIT 1
       FOR UPDATE`,
    );

    const activeDraw = drawResult.rows[0];

    if (!activeDraw) {
      return { status: "no_draw" };
    }

    // Do not cancel while any assignment email for this draw
    // is currently marked as sending.
    const sendingResult = await client.query(
      `SELECT 1
       FROM email_logs e
       JOIN assignments a ON a.id = e.assignment_id
       WHERE a.draw_id = $1
         AND e.email_status = 'sending'
       LIMIT 1`,
      [activeDraw.id],
    );

    if (sendingResult.rowCount > 0) {
      return { status: "sending" };
    }

    const participantResult = await client.query(
      `SELECT
         giver.id,
         giver.full_name,
         giver.gmail,
         receiver.full_name AS recipient_name
       FROM assignments a
       JOIN users giver ON giver.id = a.giver_user_id
       JOIN users receiver ON receiver.id = a.receiver_user_id
       WHERE a.draw_id = $1
       ORDER BY giver.full_name`,
      [activeDraw.id],
    );

    const updateResult = await client.query(
      `UPDATE draws
       SET draw_status = 'cancelled'
       WHERE id = $1
         AND draw_status = 'completed'`,
      [activeDraw.id],
    );

    if (!updateResult.rowCount) {
      return { status: "no_draw" };
    }

    return {
      status: "cancelled",
      participants: participantResult.rows,
    };
  });

  if (resetResult.status === "sending") {
    return fail(
      "Assignment emails are still being sent. Please wait before resetting the draw.",
      409,
    );
  }

  if (resetResult.status !== "cancelled") {
    return fail("There is no active draw to reset.", 409);
  }

  const participants = resetResult.participants;

  let notified = 0;
  const failures = [];

  for (const participant of participants) {
    try {
      await sendMail(
        cancellationEmail({
          to: participant.gmail,
          name: participant.full_name,
          recipientName: participant.recipient_name,
        }),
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
    message: "The previous draw has been cancelled.",
    total: participants.length,
    notified,
    failed: failures.length,
    failures,
  });
});
