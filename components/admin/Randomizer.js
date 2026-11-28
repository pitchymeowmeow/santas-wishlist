'use client';
import { useCallback, useEffect, useState } from 'react';
import Modal from '../Modal';
import { api } from '../api';

const badge = { sent: 'green', failed: 'red', pending: 'gold', sending: 'gold' };

export default function Randomizer({ onChanged }) {
  const [d, setD] = useState(null); const [error, setError] = useState(''); const [confirm, setConfirm] = useState(false);
  const [reset, setReset] = useState(false); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [toast, setToast] = useState('');
  const [resetReport, setResetReport] = useState(null);
  const load = useCallback(() => api('/api/admin/draw').then(setD).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toast]);

  async function start() {
    setBusy(true); setError('');
    try { await api('/api/admin/draw', { method: 'POST' }); setConfirm(false); setToast('Draw complete – emails are being sent 🎅'); await load(); onChanged?.(); }
    catch (e) { setError(e.message); setConfirm(false); }
    setBusy(false);
  }
  async function retry(logId) {
    try { await api('/api/admin/emails/retry', { method: 'POST', body: logId ? { logId } : {} }); setToast('Retrying…'); load(); } catch (e) { setError(e.message); }
  }

  async function doReset() {
    setBusy(true);
    setError('');

    try {
      const result = await api('/api/admin/draw/reset', {
        method: 'POST',
        body: { password: pw },
      });

      setReset(false);
      setPw('');
      setResetReport(result);
      setToast('Previous draw cancelled.');

      await load();
      onChanged?.();
    } catch (e) {
      setError(e.message);
    }

    setBusy(false);
  }
  if (!d) return <section className="card"><p>{error || 'Loading…'}</p></section>;
  const done = d.status === 'Completed'; const failed = d.results?.filter((r) => r.emailStatus === 'failed').length || 0;
  const sent = d.results?.filter((r) => r.emailStatus === 'sent').length || 0;

  return (
    <section className="card">
      <h2 className="section-title">Secret Santa Randomizer</h2>
      <div className="stats">
        {[['Registered', d.totalParticipants], ['Verified', d.verified], ['Completed wishlists', d.completedWishlists], ['Draw status', d.status]].map(([l, n]) => (
          <div className="stat" key={l}><div className="n" style={typeof n === 'string' ? { fontSize: '1.5rem', paddingTop: 8 } : undefined}>{n}</div><div className="l">{l}</div></div>))}
      </div>
      {error && <div className="alert" role="alert">{error}</div>}

      {resetReport && (
        <div className="alert" style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>Draw Cancellation Report</h3>

          <p>The previous Secret Santa draw has been cancelled.</p>

          <p>
            <b>{resetReport.notified}</b> of{' '}
            <b>{resetReport.total}</b> cancellation emails sent successfully.
          </p>

          {resetReport.failed > 0 && (
            <>
              <p style={{ color: '#A61B29' }}>
                <b>{resetReport.failed} email(s) failed:</b>
              </p>

              <ul>
                {resetReport.failures.map((f, i) => (
                  <li key={i}>
                    {f.name} ({f.email})
                    <div className="muted">{f.error}</div>
                  </li>
                ))}
              </ul>
            </>
          )}

          {resetReport.failed === 0 && (
            <p>Everyone was successfully notified! 🎅</p>
          )}

          <button
            className="btn small"
            onClick={() => setResetReport(null)}
          >
            Close Report
          </button>
        </div>
      )}

      {!done && (
        <>
          {d.blockers.length > 0 && <div className="alert warn"><b>Not ready yet:</b><ul style={{ margin: '6px 0 0' }}>{d.blockers.map((b) => <li key={b}>{b}</li>)}</ul></div>}
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <div className="grow" style={{ minWidth: 260 }}>
              <h3 style={{ color: '#14532D' }}>Eligible participants ({d.eligible.length})</h3>
              <div className="tablewrap" style={{ maxHeight: 280, overflow: 'auto' }}><table><tbody>
                {d.eligible.map((u) => <tr key={u.id}><td>#{u.number}</td><td>{u.name}</td><td>{u.items}/3</td></tr>)}
                {d.eligible.length === 0 && <tr><td className="muted">No verified participants yet.</td></tr>}
              </tbody></table></div>
            </div>
            <div className="grow" style={{ minWidth: 260 }}>
              <h3 style={{ color: '#A61B29' }}>Still need a wishlist ({d.needWishlist.length})</h3>
              <div className="tablewrap" style={{ maxHeight: 280, overflow: 'auto' }}><table><tbody>
                {d.needWishlist.map((u) => <tr key={u.id}><td>#{u.number}</td><td>{u.name}</td></tr>)}
                {d.needWishlist.length === 0 && <tr><td className="muted">Everyone is ready ✅</td></tr>}
              </tbody></table></div>
            </div>
          </div>
          <div className="center" style={{ marginTop: 22 }}><button className="btn gold" style={{ fontSize: '1.15rem' }} disabled={!d.canStart} onClick={() => setConfirm(true)}>🎅 Start Secret Santa</button></div>
        </>
      )}

      {done && (
        <>
          <div className="row" style={{ margin: '8px 0' }}>
            <span className="badge green">{sent} sent</span><span className="badge red">{failed} failed</span>{d.mailing && <span className="badge gold">sending…</span>}
            <span className="grow" />
            {failed > 0 && <button className="btn small" onClick={() => retry()} disabled={d.mailing}>Retry all failed</button>}
            <button className="btn small danger" onClick={() => setReset(true)}>Reset draw…</button>
          </div>
          <p className="muted" style={{ marginTop: 0 }}>Confidential – this table is visible to administrators only.</p>
          <div className="tablewrap"><table>
            <thead><tr><th>Participant No.</th><th>Secret Santa No.</th><th>Giver</th><th>Giver&apos;s Gmail</th><th>Assigned Recipient</th><th>Email Status</th><th /></tr></thead>
            <tbody>{d.results.map((r) => (
              <tr key={r.assignmentId}>
                <td>#{r.giverNumber}</td><td><b>{r.secretNumber}</b></td><td>{r.giverName}</td><td>{r.giverGmail}</td><td>{r.receiverName} <span className="muted">(#{r.receiverNumber})</span></td>
                <td><span className={`badge ${badge[r.emailStatus]}`}>{r.emailStatus}</span>{r.error && <div className="err" style={{ whiteSpace: 'normal', maxWidth: 260, fontSize: '.75rem' }}>{r.error}</div>}</td>
                <td>{r.emailStatus === 'failed' && <button className="btn small" disabled={d.mailing} onClick={() => retry(r.logId)}>Retry</button>}</td>
              </tr>))}</tbody>
          </table></div>
        </>
      )}

      {confirm && (
        <Modal title="Start the draw?" onClose={() => setConfirm(false)}>
          <p>Are you sure you want to start the Secret Santa draw? Once started, every participant will receive their assigned person through Gmail.</p>
          <div className="modal-actions"><button className="btn ghost" onClick={() => setConfirm(false)}>Cancel</button><button className="btn gold" disabled={busy} onClick={start}>{busy ? 'Drawing…' : 'Confirm and Start Draw'}</button></div>
        </Modal>
      )}
      {reset && (
        <Modal title="Reset the draw?" onClose={() => setReset(false)}>
          <p><p>
            This will cancel the current draw and send a cancellation email to every
            participant. They will be asked to disregard their previous assignment
            and wait for a new one. Their accounts and wishlists will remain unchanged.
            Enter your admin password to continue.
          </p></p>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Admin password" autoComplete="current-password" />
          {error && <div className="alert">{error}</div>}
          <div className="modal-actions"><button className="btn ghost" onClick={() => setReset(false)}>Cancel</button><button className="btn danger" disabled={busy || !pw} onClick={doReset}>Reset draw</button></div>
        </Modal>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </section>
  );
}
