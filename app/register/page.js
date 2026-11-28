
'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import OtpModal from '@/components/OtpModal';
import { Tree } from '@/components/Decor';
import { api } from '@/components/api';

export default function Register() {
  const [fullName, setFullName] = useState('');
  const [gmail, setGmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState(null);

  async function submit(e) {
    e.preventDefault();

    if (busy) return;

    setBusy(true);
    setErrors({});
    setError('');

    try {
      const r = await api('/api/register', {
        method: 'POST',
        body: {
          fullName,
          gmail,
          password,
          confirmPassword
        }
      });

      setOtp(r);
    } catch (err) {
      setErrors(err.fields || {});

      if (!Object.keys(err.fields || {}).length) {
        setError(err.message);
      } else if (err.status !== 422 && err.status !== 409) {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function changeGmail() {
    if (otp) {
      await api('/api/register/cancel', {
        method: 'POST',
        body: { reference: otp.reference }
      }).catch(() => { });
    }

    setOtp(null);
  }

  return (
    <main className="page">
      <div className="card narrow">
        <div className="center">
          <Tree size={70} />
        </div>

        <h2>Join the Christmas fun</h2>

        <form onSubmit={submit} noValidate>
          <label htmlFor="n">Full Name</label>
          <input
            id="n"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            autoComplete="name"
            placeholder="e.g. Maria Santos"
            required
          />
          {errors.fullName && (
            <div className="err" role="alert">{errors.fullName}</div>
          )}

          <label htmlFor="g">Gmail Address</label>
          <input
            id="g"
            type="email"
            value={gmail}
            onChange={(e) => setGmail(e.target.value)}
            autoComplete="email"
            placeholder="you@gmail.com"
            required
          />
          {errors.gmail && (
            <div className="err" role="alert">{errors.gmail}</div>
          )}

          <label htmlFor="p">Password</label>
          <div style={{ position: 'relative' }}>
            <input
              id="p"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              minLength={8}
              maxLength={30}
              style={{ paddingRight: 65 }}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                padding: 5,
                color: '#14532D',
                fontSize: 13
              }}
            >
              {showPassword ? (
                <EyeOff size={18} strokeWidth={1.7} />
              ) : (
                <Eye size={18} strokeWidth={1.7} />
              )}
            </button>
          </div>
          {errors.password && (
            <div className="err" role="alert">{errors.password}</div>
          )}

          <label htmlFor="cp">Confirm Password</label>
          <div style={{ position: 'relative' }}>
            <input
              id="cp"
              type={showConfirmPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={30}
              placeholder="Enter your password again"
              style={{ paddingRight: 65 }}
              required
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                padding: 5,
                color: '#14532D',
                fontSize: 13
              }}
            >
              {showConfirmPassword ? (
                <EyeOff size={18} strokeWidth={1.7} />
              ) : (
                <Eye size={18} strokeWidth={1.7} />
              )}
            </button>
          </div>
          {errors.confirmPassword && (
            <div className="err" role="alert">{errors.confirmPassword}</div>
          )}

          {error && (
            <div className="alert" role="alert">{error}</div>
          )}

          <div className="center" style={{ marginTop: 22 }}>
            <button className="btn" disabled={busy}>
              {busy ? 'Sending code…' : 'Continue'}
            </button>
          </div>
        </form>

        <p className="center muted">
          Already registered?{' '}
          <Link href="/login" className="link">Log in</Link>
        </p>
      </div>

      {otp && (
        <OtpModal
          session={otp}
          email={otp.email}
          onChangeEmail={changeGmail}
          onClose={changeGmail}
        />
      )}
    </main>
  );
}
