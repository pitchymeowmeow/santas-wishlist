'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from './Modal';
import { api } from './api';

const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export default function OtpModal({ session, email, onChangeEmail, onClose }) {
  const router = useRouter();
  const [sess, setSess] = useState(session);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState(''); const [info, setInfo] = useState(''); const [busy, setBusy] = useState(false);
  const refs = useRef([]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { refs.current[0]?.focus(); }, []);

  const expired = now >= sess.expiresAt; const wait = sess.resendAfter - now;
  const set = (i, v) => setDigits((d) => d.map((x, j) => (j === i ? v : x)));
  const onChange = (i, e) => {
    const v = e.target.value.replace(/\D/g, '');
    if (!v) return set(i, '');
    if (v.length > 1) { fill(v); return; }
    set(i, v); if (i < 5) refs.current[i + 1]?.focus();
  };
  const fill = (text) => {
    const v = text.replace(/\D/g, '').slice(0, 6).split('');
    setDigits(Array.from({ length: 6 }, (_, i) => v[i] || '')); refs.current[Math.min(v.length, 5)]?.focus();
  };
  const onKey = (i, e) => { if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus(); if (e.key === 'Enter') verify(); };

  async function verify() {
    const code = digits.join('');
    if (code.length !== 6) return setError('Please enter all 6 digits.');
    setBusy(true); setError('');
    try { const r = await api('/api/otp/verify', { method: 'POST', body: { reference: sess.reference, code } }); router.push(r.redirect || '/dashboard'); }
    catch (e) { setError(e.message); setDigits(['', '', '', '', '', '']); refs.current[0]?.focus(); setBusy(false); }
  }
  async function resend() {
    setBusy(true); setError(''); setInfo('');
    try { const r = await api('/api/otp/resend', { method: 'POST', body: { reference: sess.reference } }); setSess({ ...sess, ...r }); setInfo('A fresh code is on its way!'); setDigits(['', '', '', '', '', '']); refs.current[0]?.focus(); }
    catch (e) { setError(e.message); if (e.data?.resendAfter) setSess({ ...sess, resendAfter: e.data.resendAfter }); }
    setBusy(false);
  }

  return (
    <Modal title="Check your Gmail 🎅" onClose={onClose}>
      <p>We sent a 6-digit code to <b>{email}</b>.</p>
      <div className="otp" onPaste={(e) => { e.preventDefault(); fill(e.clipboardData.getData('text')); }}>
        {digits.map((d, i) => (
          <input key={i} ref={(el) => (refs.current[i] = el)} value={d} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={6} aria-label={`Digit ${i + 1}`} onChange={(e) => onChange(i, e)} onKeyDown={(e) => onKey(i, e)} />
        ))}
      </div>
      <div className="timer">{expired ? 'Code expired – please resend' : `Code expires in ${fmt(sess.expiresAt - now)}`}</div>
      {error && <div className="alert" role="alert">{error}</div>}
      {info && <div className="alert good">{info}</div>}
      <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
        <button className="link" onClick={onChangeEmail}>Change Gmail</button>
        <div className="row">
          <button className="btn ghost" disabled={busy || wait > 0} onClick={resend}>{wait > 0 ? `Resend in ${Math.ceil(wait / 1000)}s` : 'Resend OTP'}</button>
          <button className="btn" disabled={busy || expired} onClick={verify}>{busy ? 'Checking…' : 'Verify'}</button>
        </div>
      </div>
    </Modal>
  );
}
