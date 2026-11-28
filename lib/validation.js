const DUP_NAME = 'This name is already registered. Please use a different name.';
const DUP_GMAIL = 'This Gmail address is already registered. Please use another Gmail address.';

const squash = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

function validateName(raw) {
  const name = squash(raw);
  if (!name) return { error: 'Full name is required.' };
  if (name.length < 3 || name.length > 80) return { error: 'Full name must be between 3 and 80 characters.' };
  if (!/^[\p{L}\p{M}][\p{L}\p{M}'’.\-\s]*$/u.test(name))
    return { error: 'Full name may only contain letters, spaces, apostrophes, hyphens and periods.' };
  if (name.split(' ').length < 2) return { error: 'Please enter your full name (first and last name).' };
  return { value: name, key: name.toLocaleLowerCase('en-US') };
}

function validateGmail(raw) {
  const g = String(raw ?? '').trim().toLowerCase();
  if (!g) return { error: 'Gmail address is required.' };
  const m = g.match(/^([a-z0-9][a-z0-9.]{4,28}[a-z0-9])@gmail\.com$/);
  if (!m || g.includes('..')) return { error: 'Please enter a valid Gmail address (for example name@gmail.com).' };
  return { value: g, key: m[1].replace(/\./g, '') + '@gmail.com' };
}

function validateHttpUrl(raw, max = 2000) {
  const s = String(raw ?? '').trim();
  if (!s || s.length > max) return null;
  try {
    const u = new URL(s);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
    return u.toString();
  } catch { return null; }
}

function validateItemInput(body) {
  const name = squash(body?.name);
  if (!name) return { error: 'Item name is required.' };
  if (name.length > 100) return { error: 'Item name must be 100 characters or fewer.' };
  const rawLinks = Array.isArray(body?.links) ? body.links.filter((l) => String(l?.url ?? '').trim()) : [];
  if (rawLinks.length > 3) return { error: 'You can add at most 3 product links per item.' };
  const links = []; const seen = new Set();
  for (const l of rawLinks) {
    const url = validateHttpUrl(l.url);
    if (!url) return { error: `"${String(l.url).slice(0, 60)}" is not a valid http(s) link.` };
    if (seen.has(url)) continue;
    seen.add(url);
    const image = l.image ? validateHttpUrl(l.image) : null;
    if (l.image && !image) return { error: 'One of the image URLs is not a valid http(s) link.' };
    links.push({ url, image });
  }
  return { name, links };
}

// Checks users (and, optionally, unexpired pending registrations) for duplicates.
function findConflict(db, { nameKey, gmailKey, excludeUserId = null, includePending = true }) {
  const ex = excludeUserId ?? -1;
  if (db.prepare('SELECT 1 FROM users WHERE name_key=? AND id<>?').get(nameKey, ex)) return { field: 'fullName', message: DUP_NAME };
  if (db.prepare('SELECT 1 FROM users WHERE gmail_key=? AND id<>?').get(gmailKey, ex)) return { field: 'gmail', message: DUP_GMAIL };
  if (includePending) {
    const now = Date.now();
    if (db.prepare('SELECT 1 FROM pending_registrations WHERE name_key=? AND expires_at>=?').get(nameKey, now)) return { field: 'fullName', message: DUP_NAME };
    if (db.prepare('SELECT 1 FROM pending_registrations WHERE gmail_key=? AND expires_at>=?').get(gmailKey, now)) return { field: 'gmail', message: DUP_GMAIL };
  }
  return null;
}

// Maps a SQLite UNIQUE violation (a lost race) to the same friendly messages.
function uniqueErrorMessage(e) {
  if (e && String(e.code).startsWith('SQLITE_CONSTRAINT')) {
    if (/name_key/.test(e.message)) return { field: 'fullName', message: DUP_NAME };
    if (/gmail/.test(e.message)) return { field: 'gmail', message: DUP_GMAIL };
  }
  return null;
}

module.exports = { DUP_NAME, DUP_GMAIL, squash, validateName, validateGmail, validateHttpUrl, validateItemInput, findConflict, uniqueErrorMessage };
