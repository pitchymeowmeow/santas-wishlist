
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Santa } from '@/components/Decor';
import { api } from '@/components/api';

export default function SetupPassword() {
  const [gmail, setGmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendCode(e) {
    e.preventDefault();
    if (busy) return;

    setBusy(true);
    setError('');
    setSuccess('');

    try {
      const result = await api('/api/setup-password/start', {
        method: 'POST',
        body: { gmail },
      });

      setReference(result.reference);
      setEmail(result.email);
      setSuccess(`A verification code has been sent to ${result.email}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function finishSetup(e) {
    e.preventDefault();
    if (busy) return;

    setBusy(true);
    setError('');
    setSuccess('');

    try {
      await api('/api/setup-password/complete', {
        method: 'POST',
        body: {
          reference,
          code,
          password,
          confirmPassword,
        },
      });

      window.location.href = '/dashboard';
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <div className="card narrow">
        <div className="center">
          <Santa size={90} />
        </div>

        <h2>Set Up Your Password</h2>

        {!reference ? (
          <>
            <p className="center muted">
              Were you added by the Secret Santa organizer?
              Enter your registered Gmail address to receive a verification code.
            </p>

            <form onSubmit={sendCode} noValidate>
              <label htmlFor="gmail">Gmail Address</label>
              <input
                id="gmail"
                type="email"
                value={gmail}
                onChange={(e) => setGmail(e.target.value)}
                placeholder="you@gmail.com"
                autoComplete="email"
                required
              />

              {error && <div className="alert" role="alert">{error}</div>}
              {success && <div className="alert">{success}</div>}

              <div className="center" style={{ marginTop: 22 }}>
                <button className="btn" disabled={busy}>
                  {busy ? 'Sending code…' : 'Send verification code'}
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <p className="center muted">
              Enter the 6-digit code sent to {email}, then create your password.
            </p>

            <form onSubmit={finishSetup} noValidate>
              <label htmlFor="code">Verification Code</label>
              <input
                id="code"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit code"
                required
              />

              <label htmlFor="password">New Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="At least 10 characters"
                minLength={10}
                maxLength={128}
                required
              />

              <label htmlFor="confirmPassword">Confirm Password</label>
              <input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Enter your password again"
                required
              />

              {error && <div className="alert" role="alert">{error}</div>}

              <div className="center" style={{ marginTop: 22 }}>
                <button className="btn" disabled={busy}>
                  {busy ? 'Setting up…' : 'Create Password'}
                </button>
              </div>
            </form>

            <p className="center muted">
              Wrong Gmail address?{' '}
              <button
                type="button"
                className="link"
                onClick={() => {
                  setReference('');
                  setCode('');
                  setPassword('');
                  setConfirmPassword('');
                  setError('');
                  setSuccess('');
                }}
              >
                Go back
              </button>
            </p>
          </>
        )}

        <p className="center muted">
          Already have a password? <Link href="/login" className="link">Log in</Link>
        </p>
      </div>
    </main>
  );
}
