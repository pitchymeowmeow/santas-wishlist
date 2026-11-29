'use client';
import { useCallback, useEffect, useState } from 'react';
import Modal from '../Modal';
import { ItemGrid } from '../WishlistCards';
import { api } from '../api';

const fmtDate = (value) => {
  if (!value) return '—';

  const date = typeof value === 'number' || /^\d+$/.test(String(value))
    ? new Date(Number(value))
    : new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export default function Participants({ onChanged }) {
  const [q, setQ] = useState({ search: '', filter: 'all', sort: 'number', dir: 'asc', page: 1 });
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null); const [error, setError] = useState(''); const [modal, setModal] = useState(null); const [toast, setToast] = useState('');
  const [sendingResetId, setSendingResetId] = useState(null);

  useEffect(() => { const t = setTimeout(() => setQ((p) => ({ ...p, search, page: 1 })), 350); return () => clearTimeout(t); }, [search]);
  const load = useCallback(() => {
    const p = new URLSearchParams({ ...q, page: String(q.page) });
    return api(`/api/admin/participants?${p}`).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
  }, [q]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toast]);
  const refresh = () => { load(); onChanged?.(); };
  async function sendResetLink(row) {
    setSendingResetId(row.id);
    setError('');

    try {
      const result = await api(
        `/api/admin/participants/${row.id}/reset-password`,
        { method: 'POST' }
      );

      setToast(result.message || 'Password reset link sent successfully!');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSendingResetId(null);
    }
  }
  const sortBy = (k) => setQ((p) => ({ ...p, sort: k, dir: p.sort === k && p.dir === 'asc' ? 'desc' : 'asc', page: 1 }));
  const arrow = (k) => (q.sort === k ? (q.dir === 'asc' ? ' ▲' : ' ▼') : '');

  return (
    <section className="card">
      <div className="row"><h2 className="section-title grow">Participants</h2><button className="btn" onClick={() => setModal({ type: 'form' })}>+ Add Participant</button></div>
      <p><b>Total participants: {data?.totalAll ?? '…'}</b>{data && data.total !== data.totalAll && <span className="muted"> (showing {data.total} matching)</span>}</p>
      <div className="toolbar">
        <input placeholder="Search by name or Gmail…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
        <select value={q.filter} onChange={(e) => setQ({ ...q, filter: e.target.value, page: 1 })} aria-label="Filter">
          <option value="all">All participants</option><option value="verified">Verified</option><option value="unverified">Unverified</option>
          <option value="completed">Completed wishlists</option><option value="incomplete">Incomplete wishlists</option>
        </select>
        <select value={`${q.sort}:${q.dir}`} onChange={(e) => { const [sort, dir] = e.target.value.split(':'); setQ({ ...q, sort, dir, page: 1 }); }} aria-label="Sort">
          <option value="number:asc">Sort: No. ↑</option><option value="number:desc">Sort: No. ↓</option><option value="name:asc">Name A–Z</option><option value="name:desc">Name Z–A</option>
          <option value="date:desc">Newest first</option><option value="date:asc">Oldest first</option><option value="items:desc">Most wishes</option><option value="items:asc">Fewest wishes</option>
        </select>
        <button className="btn ghost small" onClick={() => { setSearch(''); setQ({ search: '', filter: 'all', sort: 'number', dir: 'asc', page: 1 }); }}>Reset</button>
      </div>
      {error && <div className="alert">{error}</div>}
      <div className="tablewrap">
        <table>
          <thead><tr>
            <th style={{ cursor: 'pointer' }} onClick={() => sortBy('number')}>No.{arrow('number')}</th><th style={{ cursor: 'pointer' }} onClick={() => sortBy('name')}>Full Name{arrow('name')}</th>
            <th>Gmail Address</th>
            <th style={{ cursor: 'pointer' }} onClick={() => sortBy('items')}>Wishlist Items{arrow('items')}</th>
            <th>Status</th>
            <th>Password Reset</th>
            <th style={{ cursor: 'pointer' }} onClick={() => sortBy('date')}>Registration Date{arrow('date')}</th><th>Actions</th>
          </tr></thead>
          <tbody>
            {!data ? <tr><td colSpan="8">Loading…</td></tr> : data.rows.length === 0 ? <tr><td colSpan="8" className="center muted">No participants found.</td></tr> :
              data.rows.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.number}</b></td><td>{r.fullName}</td><td>{r.gmail}</td>
                  <td>{r.itemCount}/3 {r.itemCount === 0 && <span className="badge red">none</span>}</td>
                  <td>
                    <span className={`badge ${r.verified ? 'green' : 'gold'}`}>
                      {r.verified ? 'Verified' : 'Unverified'}
                    </span>
                  </td>
                  <td>
                    {r.passwordResetPending ? (
                      <span className="badge gold">Link Active</span>
                    ) : (
                      <span className="badge green">No Pending Reset</span>
                    )}
                  </td>
                  <td>{fmtDate(r.createdAt)}</td>
                  <td className="row" style={{ flexWrap: 'nowrap' }}>
                    <button className="btn small ghost" onClick={() => setModal({ type: 'view', id: r.id })}>Wishlist</button>
                    <button className="btn small green" onClick={() => setModal({ type: 'form', row: r })}>Edit</button>
                    <button className="btn small" disabled={!r.verified || sendingResetId === r.id} onClick={() => sendResetLink(r)}> {sendingResetId === r.id ? 'Sending...' : 'Send Reset Link'} </button>
                    <button className="btn small danger" onClick={() => setModal({ type: 'delete', row: r })}>Delete</button>
                  </td>
                </tr>))}
          </tbody>
        </table>
      </div>
      {data && (
        <div className="pager">
          <button className="btn small ghost" disabled={data.page <= 1} onClick={() => setQ({ ...q, page: data.page - 1 })}>← Prev</button>
          <span>Page {data.page} of {data.pages}</span>
          <button className="btn small ghost" disabled={data.page >= data.pages} onClick={() => setQ({ ...q, page: data.page + 1 })}>Next →</button>
        </div>
      )}
      {modal?.type === 'form' && <FormModal row={modal.row} onClose={() => setModal(null)} onDone={(msg) => { setModal(null); setToast(msg); refresh(); }} />}
      {modal?.type === 'delete' && <DeleteModal row={modal.row} onClose={() => setModal(null)} onDone={() => { setModal(null); setToast('Participant deleted'); refresh(); }} />}
      {modal?.type === 'view' && <ViewModal id={modal.id} onClose={() => setModal(null)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </section>
  );
}

function FormModal({ row, onClose, onDone }) {
  const [fullName, setFullName] = useState(row?.fullName || ''); const [gmail, setGmail] = useState(row?.gmail || '');
  const [verified, setVerified] = useState(!!row?.verified); const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState({}); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const needsConfirm = row && verified && !row.verified;
  async function save() {
    setBusy(true); setErrors({}); setError('');
    try {
      if (row) await api(`/api/admin/participants/${row.id}`, { method: 'PUT', body: { fullName, gmail, isVerified: verified, confirmVerify: confirm } });
      else { const r = await api('/api/admin/participants', { method: 'POST', body: { fullName, gmail } }); return onDone(r.warning || 'Participant added! They will receive an email with a link to set up their password.'); }
      onDone('Participant updated');
    } catch (e) { setErrors(e.fields || {}); setError(Object.keys(e.fields || {}).length && e.status !== 403 ? '' : e.message); setBusy(false); }
  }
  return (
    <Modal title={row ? `Edit Participant No. ${row.number}` : 'Add Participant'} onClose={onClose}>
      <label htmlFor="afn">Full Name</label><input id="afn" value={fullName} onChange={(e) => setFullName(e.target.value)} />
      {errors.fullName && <div className="err">{errors.fullName}</div>}
      <label htmlFor="agm">Gmail Address</label><input id="agm" type="email" value={gmail} onChange={(e) => setGmail(e.target.value)} />
      {errors.gmail && <div className="err">{errors.gmail}</div>}
      {row ? (
        <>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" style={{ width: 20 }} checked={verified} onChange={(e) => setVerified(e.target.checked)} /> Verified</label>
          {needsConfirm && <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 600 }}><input type="checkbox" style={{ width: 20 }} checked={confirm} onChange={(e) => setConfirm(e.target.checked)} /> I confirm I have manually verified this Gmail address</label>}
          {errors.verified && <div className="err">{errors.verified}</div>}
          <p className="muted" style={{ fontSize: '.85rem' }}>Changing the Gmail resets verification unless you confirm it manually.</p>
        </>
      ) : <p className="muted">The new participant starts as <b>Unverified</b>. The participant will receive an email with a secure link to create their password and activate their account. The link expires after 24 hours.</p>}
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="modal-actions"><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={busy} onClick={save}>{busy ? 'Saving…' : row ? 'Save Changes' : 'Add Participant'}</button></div>
    </Modal>
  );
}

function DeleteModal({ row, onClose, onDone }) {
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function del() { setBusy(true); try { await api(`/api/admin/participants/${row.id}`, { method: 'DELETE' }); onDone(); } catch (e) { setError(e.message); setBusy(false); } }
  return (
    <Modal title="Delete participant?" onClose={onClose}>
      <p>You are about to delete <b>{row.fullName}</b> (No. {row.number}). This permanently removes their wishlist and any Secret Santa assignment tied to them. Participant numbers are not renumbered.</p>
      {error && <div className="alert">{error}</div>}
      <div className="modal-actions"><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn danger" disabled={busy} onClick={del}>Delete</button></div>
    </Modal>
  );
}

function ViewModal({ id, onClose }) {
  const [d, setD] = useState(null); const [error, setError] = useState('');
  useEffect(() => { api(`/api/admin/participants/${id}`).then(setD).catch((e) => setError(e.message)); }, [id]);
  return (
    <Modal title={d ? `${d.fullName}'s Wishlist` : 'Wishlist'} onClose={onClose} wide>
      {error && <div className="alert">{error}</div>}{!d && !error && <p>Loading…</p>}{d && <ItemGrid items={d.items} empty="No wishlist items yet." />}
    </Modal>
  );
}


