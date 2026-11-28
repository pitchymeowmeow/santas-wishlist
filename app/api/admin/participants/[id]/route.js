import { getDb, drawCompleted } from '@/lib/db';
import { route, json, fail, readBody, HttpError } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import { validateName, validateGmail, findConflict, uniqueErrorMessage } from '@/lib/validation';
import { getWishlist } from '@/lib/wishlist';
export const dynamic = 'force-dynamic';

const find = (id) => getDb().prepare('SELECT * FROM users WHERE id=?').get(Number(id));

export const GET = route(async (_req, { params }) => {
  requireAdmin();
  const u = find(params.id);
  if (!u) return fail('Participant not found.', 404);
  return json({ id: u.id, number: u.participant_number, fullName: u.full_name, gmail: u.gmail, verified: !!u.is_verified, items: getWishlist(u.id) });
});

export const PUT = route(async (request, { params }) => {
  requireAdmin();
  const cur = find(params.id);
  if (!cur) return fail('Participant not found.', 404);
  const body = await readBody(request);
  const n = validateName(body.fullName); const g = validateGmail(body.gmail);
  if (n.error || g.error) return fail('Please fix the highlighted fields.', 422, { fields: { ...(n.error && { fullName: n.error }), ...(g.error && { gmail: g.error }) } });

  // Verification is a controlled change: marking someone verified needs explicit confirmation,
  // changing their Gmail resets verification, and nothing changes while a draw is active.
  let verified = !!cur.is_verified;
  const gmailChanged = g.key !== cur.gmail_key;
  const wants = body.isVerified === undefined ? verified : !!body.isVerified;
  if ((gmailChanged || wants !== verified) && drawCompleted() && (wants !== verified))
    return fail('Verification cannot be changed while a draw is active. Reset the draw first.', 403);
  if (wants && !verified) {
    if (!body.confirmVerify) return fail('Please confirm that you have manually verified this Gmail address.', 422, { fields: { verified: 'Confirmation required.' } });
    verified = true;
  } else if (!wants) verified = false;
  if (gmailChanged && !(body.confirmVerify && wants)) verified = false;

  const db = getDb();
  try {
    db.transaction(() => {
      const c = findConflict(db, { nameKey: n.key, gmailKey: g.key, excludeUserId: cur.id });
      if (c) throw new HttpError(409, c.message, { fields: { [c.field]: c.message } });
      db.prepare("UPDATE users SET full_name=?, name_key=?, gmail=?, gmail_key=?, is_verified=?, updated_at=datetime('now') WHERE id=?")
        .run(n.value, n.key, g.value, g.key, verified ? 1 : 0, cur.id);
    }).immediate();
  } catch (e) {
    const u = uniqueErrorMessage(e);
    if (u) throw new HttpError(409, u.message, { fields: { [u.field]: u.message } });
    throw e;
  }
  return json({ ok: true });
});

export const DELETE = route(async (_req, { params }) => {
  requireAdmin();

  const cur = find(params.id);
  if (!cur) return fail('Participant not found.', 404);

  if (drawCompleted()) {
    return fail(
      'Participants cannot be deleted after the draw has started. Reset the draw first.',
      409
    );
  }

  const db = getDb();

  db.transaction(() => {
    db.prepare('DELETE FROM users WHERE id=?').run(cur.id);

    db.prepare("DELETE FROM sessions WHERE kind='user' AND subject_id=?").run(cur.id);

    const remaining = db.prepare(
      'SELECT id FROM users ORDER BY participant_number, id'
    ).all();

    const updateNumber = db.prepare(
      'UPDATE users SET participant_number=? WHERE id=?'
    );

    remaining.forEach((user, index) => {
      updateNumber.run(-(index + 1), user.id);
    });

    remaining.forEach((user, index) => {
      updateNumber.run(index + 1, user.id);
    });

    db.prepare(
      "UPDATE meta SET value=? WHERE key='participant_counter'"
    ).run(remaining.length);
  }).immediate();

  return json({ ok: true });
});
