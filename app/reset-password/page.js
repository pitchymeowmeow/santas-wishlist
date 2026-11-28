
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';

export default function ResetPasswordPage() {
  const router = useRouter();

  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get('token') || '');
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError('');

    if (!token) {
      setError('Your password reset link is invalid or missing.');
      return;
    }

    if (password.length < 8 || password.length > 30) {
      setError('Password must contain 8–30 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);

    try {
      const response = await fetch('/api/reset-password/complete', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password, confirmPassword })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || result.message || 'Unable to reset password.'
        );
      }

      router.push('/dashboard');
      router.refresh();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <main
      className="auth-page"
      style={{
        minHeight: '100vh',
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '30px 16px',
        boxSizing: 'border-box'
      }}
    >
      <div
        className="auth-card"
        style={{
          width: '100%',
          maxWidth: '440px',
          margin: 'auto',
          padding: '36px 32px',
          boxSizing: 'border-box',
          background: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 8px 30px rgba(0,0,0,0.16)',
          position: 'relative',
          zIndex: 1
        }}
      >
        <h1 style={{ textAlign: 'center', marginBottom: '12px' }}>
          Reset Your Password
        </h1>

        <p
          className="muted"
          style={{
            textAlign: 'center',
            marginBottom: '28px',
            lineHeight: 1.6
          }}
        >
          Create a new password for your Santa's Wishlist account.
        </p>

        <form onSubmit={submit}>
          <div style={{ marginBottom: '22px' }}>
            <label
              htmlFor="new-password"
              style={{ display: 'block', marginBottom: '9px' }}
            >
              New Password
            </label>

            <div style={{ position: 'relative', width: '100%' }}>
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your new password"
                autoComplete="new-password"
                maxLength={30}
                required
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  paddingRight: '45px'
                }}
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '4px',
                  color: '#666',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label
              htmlFor="confirm-password"
              style={{ display: 'block', marginBottom: '9px' }}
            >
              Confirm New Password
            </label>

            <div style={{ position: 'relative', width: '100%' }}>
              <input
                id="confirm-password"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your new password"
                autoComplete="new-password"
                required
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  paddingRight: '45px'
                }}
              />

              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '4px',
                  color: '#666',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                {showConfirm ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <p
            className="muted"
            style={{ fontSize: '.85rem', marginBottom: '20px' }}
          >
            Password must contain 8–30 characters.
          </p>

          {error && (
            <div
              className="alert"
              role="alert"
              style={{ marginBottom: '18px' }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn"
            disabled={busy || !token}
            style={{ width: '100%' }}
          >
            {busy ? 'Updating Password…' : 'Save New Password'}
          </button>
        </form>
      </div>
    </main>
  );
}
