
const { getDb, withTransaction } = require('./db');
const { HttpError } = require('./http');
const { randomDerangement, uniqueSecretNumbers } = require('./derangement');
const { validateGmail } = require('./validation');
const { sendMail, assignmentEmail } = require('./mail');
const { getWishlist } = require('./wishlist');

async function getDrawReadiness(db = null) {
  if (!db) db = await getDb();

  const result = await db.query(`
    SELECT
      u.id,
      u.participant_number AS number,
      u.full_name AS name,
      u.gmail,
      (
        SELECT COUNT(*)::INTEGER
        FROM wishlist_items w
        WHERE w.user_id = u.id
      ) AS items
    FROM users u
    WHERE u.is_verified = TRUE
    ORDER BY u.participant_number
  `);

  const verified = result.rows;
  const needWishlist = verified.filter((u) => Number(u.items) < 1);
  const badEmail = verified.filter((u) => !validateGmail(u.gmail).value);

  const blockers = [];

  if (verified.length < 2) {
    blockers.push('At least two verified participants are required.');
  }

  if (needWishlist.length) {
    blockers.push(
      `${needWishlist.length} verified participant(s) still need to add at least one wishlist item.`
    );
  }

  if (badEmail.length) {
    blockers.push(
      `${badEmail.length} participant(s) have an invalid Gmail address.`
    );
  }

  return {
    eligible: verified,
    needWishlist,
    blockers,
  };
}

// One transaction: draw row + every assignment + pending email log rows.
// All database changes succeed together or are rolled back.
async function startDraw() {
  return withTransaction(async (client) => {
    // Serialize draw attempts so two administrators cannot start
    // separate draws at the same time.
    await client.query(
      `SELECT value
       FROM meta
       WHERE key = 'participant_counter'
       FOR UPDATE`
    );

    const existing = await client.query(
      `SELECT 1
       FROM draws
       WHERE draw_status = 'completed'
       LIMIT 1`
    );

    if (existing.rowCount) {
      throw new HttpError(
        409,
        'The Secret Santa draw has already been completed.'
      );
    }

    const readiness = await getDrawReadiness(client);

    if (readiness.blockers.length) {
      throw new HttpError(
        422,
        readiness.blockers[0],
        { blockers: readiness.blockers }
      );
    }

    const people = readiness.eligible;
    const permutation = randomDerangement(people.length);
    const numbers = uniqueSecretNumbers(people.length);

    const drawResult = await client.query(
      `INSERT INTO draws (draw_status, started_at, completed_at)
       VALUES ('completed', NOW(), NOW())
       RETURNING id`
    );

    const drawId = drawResult.rows[0].id;

    for (let i = 0; i < people.length; i++) {
      const giver = people[i];
      const receiver = people[permutation[i]];

      const assignmentResult = await client.query(
        `INSERT INTO assignments (
          draw_id,
          giver_user_id,
          receiver_user_id,
          secret_santa_number
        )
        VALUES ($1, $2, $3, $4)
        RETURNING id`,
        [drawId, giver.id, receiver.id, numbers[i]]
      );

      const assignmentId = assignmentResult.rows[0].id;

      await client.query(
        `INSERT INTO email_logs (
          user_id,
          assignment_id,
          recipient_email,
          email_status
        )
        VALUES ($1, $2, $3, 'pending')`,
        [giver.id, assignmentId, giver.gmail]
      );
    }

    return drawId;
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Sends or retries emails from SAVED assignments.
// Never recomputes assignments.
async function sendAssignmentEmails({ onlyLogId = null } = {}) {
  // This prevents overlapping jobs within the same application instance.
  // The database claim below also protects against other instances.
  if (global.__santaMailing) return;

  global.__santaMailing = true;

  try {
    const db = await getDb();

    const params = [];
    let filter = '';

    if (onlyLogId) {
      params.push(Number(onlyLogId));
      filter = 'AND l.id = $1';
    }

    const result = await db.query(
      `SELECT
        l.id AS log_id,
        g.full_name AS giver_name,
        g.gmail AS giver_gmail,
        r.id AS receiver_id,
        r.full_name AS receiver_name
      FROM email_logs l
      JOIN assignments a ON a.id = l.assignment_id
      JOIN draws d
        ON d.id = a.draw_id
        AND d.draw_status = 'completed'
      JOIN users g ON g.id = a.giver_user_id
      JOIN users r ON r.id = a.receiver_user_id
      WHERE l.email_status IN ('pending', 'failed')
      ${filter}
      ORDER BY l.id`,
      params
    );

    for (const row of result.rows) {
      // Atomically claim this email before sending.
      // Only one application instance can claim a particular log.
      const claimed = await db.query(
        `UPDATE email_logs
         SET email_status = 'sending',
             sending_started_at = NOW(),
             attempts = attempts + 1,
             recipient_email = $1,
             error_message = NULL
         WHERE id = $2
           AND email_status IN ('pending', 'failed')
         RETURNING id`,
        [row.giver_gmail, row.log_id]
      );

      if (!claimed.rowCount) continue;

      try {
        const wishlist = await getWishlist(row.receiver_id);

        await sendMail(
          assignmentEmail({
            to: row.giver_gmail,
            giverName: row.giver_name,
            recipientName: row.receiver_name,
            items: wishlist,
          })
        );

        await db.query(
          `UPDATE email_logs
           SET email_status = 'sent',
               error_message = NULL,
               sent_at = NOW(),
               sending_started_at = NULL
           WHERE id = $1
             AND email_status = 'sending'`,
          [row.log_id]
        );

      } catch (error) {
        await db.query(
          `UPDATE email_logs
           SET email_status = 'failed',
               error_message = $1,
               sending_started_at = NULL
           WHERE id = $2
             AND email_status = 'sending'`,
          [
            String(error.message || error).slice(0, 300),
            row.log_id,
          ]
        );
      }

      // Gentle pacing for Gmail SMTP limits.
      await sleep(400);
    }
  } finally {
    global.__santaMailing = false;
  }
}

async function getResults() {
  const db = await getDb();

  const result = await db.query(`
    SELECT
      a.id AS assignment_id,
      l.id AS log_id,
      g.participant_number AS giver_number,
      a.secret_santa_number,
      g.full_name AS giver_name,
      g.gmail AS giver_gmail,
      r.participant_number AS receiver_number,
      r.full_name AS receiver_name,
      l.email_status,
      l.error_message,
      l.attempts
    FROM assignments a
    JOIN draws d
      ON d.id = a.draw_id
      AND d.draw_status = 'completed'
    JOIN users g ON g.id = a.giver_user_id
    JOIN users r ON r.id = a.receiver_user_id
    JOIN email_logs l ON l.assignment_id = a.id
    ORDER BY g.participant_number
  `);

  return result.rows;
}

module.exports = {
  getDrawReadiness,
  startDraw,
  sendAssignmentEmails,
  getResults,
};
