const { getDb, drawCompleted } = require('./db');
const { HttpError } = require('./http');
const { randomDerangement, uniqueSecretNumbers } = require('./derangement');
const { validateGmail } = require('./validation');
const { sendMail, assignmentEmail } = require('./mail');
const { getWishlist } = require('./wishlist');

function getDrawReadiness(db = getDb()) {
  const verified = db.prepare(`SELECT u.id, u.participant_number AS number, u.full_name AS name, u.gmail,
      (SELECT COUNT(*) FROM wishlist_items w WHERE w.user_id=u.id) AS items
    FROM users u WHERE u.is_verified=1 ORDER BY u.participant_number`).all();
  const needWishlist = verified.filter((u) => u.items < 1);
  const badEmail = verified.filter((u) => !validateGmail(u.gmail).value);
  const blockers = [];
  if (verified.length < 2) blockers.push('At least two verified participants are required.');
  if (needWishlist.length) blockers.push(`${needWishlist.length} verified participant(s) still need to add at least one wishlist item.`);
  if (badEmail.length) blockers.push(`${badEmail.length} participant(s) have an invalid Gmail address.`);
  return { eligible: verified, needWishlist, blockers };
}

// One transaction: draw row + every assignment + pending email log rows. All or nothing.
function startDraw() {
  const db = getDb();
  return db.transaction(() => {
    if (drawCompleted()) throw new HttpError(409, 'The Secret Santa draw has already been completed.');
    const r = getDrawReadiness(db);
    if (r.blockers.length) throw new HttpError(422, r.blockers[0], { blockers: r.blockers });
    const people = r.eligible;
    const perm = randomDerangement(people.length);
    const nums = uniqueSecretNumbers(people.length);
    const now = new Date().toISOString();
    const drawId = Number(db.prepare("INSERT INTO draws(draw_status,started_at,completed_at) VALUES ('completed',?,?)").run(now, now).lastInsertRowid);
    const insA = db.prepare('INSERT INTO assignments(draw_id,giver_user_id,receiver_user_id,secret_santa_number) VALUES (?,?,?,?)');
    const insL = db.prepare("INSERT INTO email_logs(user_id,assignment_id,recipient_email,email_status) VALUES (?,?,?,'pending')");
    people.forEach((giver, i) => {
      const a = insA.run(drawId, giver.id, people[perm[i]].id, nums[i]);
      insL.run(giver.id, a.lastInsertRowid, giver.gmail);
    });
    return drawId;
  }).immediate();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Sends (or retries) emails from the SAVED assignments. Never recomputes anything.
async function sendAssignmentEmails({ onlyLogId = null } = {}) {
  if (global.__santaMailing) return;
  global.__santaMailing = true;
  try {
    const db = getDb();
    const rows = db.prepare(`SELECT l.id AS log_id, g.full_name AS giver_name, g.gmail AS giver_gmail, r.id AS receiver_id, r.full_name AS receiver_name
      FROM email_logs l
      JOIN assignments a ON a.id = l.assignment_id
      JOIN draws d ON d.id = a.draw_id AND d.draw_status='completed'
      JOIN users g ON g.id = a.giver_user_id
      JOIN users r ON r.id = a.receiver_user_id
      WHERE l.email_status IN ('pending','failed') ${onlyLogId ? 'AND l.id = ?' : ''} ORDER BY l.id`).all(...(onlyLogId ? [onlyLogId] : []));
    for (const row of rows) {
      db.prepare("UPDATE email_logs SET email_status='sending', attempts=attempts+1, recipient_email=? WHERE id=?").run(row.giver_gmail, row.log_id);
      try {
        await sendMail(assignmentEmail({ to: row.giver_gmail, giverName: row.giver_name, recipientName: row.receiver_name, items: getWishlist(row.receiver_id) }));
        db.prepare("UPDATE email_logs SET email_status='sent', error_message=NULL, sent_at=datetime('now') WHERE id=?").run(row.log_id);
      } catch (e) {
        db.prepare("UPDATE email_logs SET email_status='failed', error_message=? WHERE id=?").run(String(e.message || e).slice(0, 300), row.log_id);
      }
      await sleep(400); // gentle pacing for Gmail SMTP limits
    }
  } finally { global.__santaMailing = false; }
}

function getResults() {
  return getDb().prepare(`SELECT a.id AS assignment_id, l.id AS log_id, g.participant_number AS giver_number, a.secret_santa_number,
      g.full_name AS giver_name, g.gmail AS giver_gmail, r.participant_number AS receiver_number, r.full_name AS receiver_name,
      l.email_status, l.error_message, l.attempts
    FROM assignments a
    JOIN draws d ON d.id=a.draw_id AND d.draw_status='completed'
    JOIN users g ON g.id=a.giver_user_id JOIN users r ON r.id=a.receiver_user_id
    JOIN email_logs l ON l.assignment_id=a.id ORDER BY g.participant_number`).all();
}

module.exports = { getDrawReadiness, startDraw, sendAssignmentEmails, getResults };
