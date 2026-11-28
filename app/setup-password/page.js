
'use client';

import { useEffect, useState } from 'react';

export default function SetupPasswordPage() {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get('token') || '');
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage('');

    if (!token) {
      setMessage('Your invitation link is invalid or missing.');
      return;
    }

    if (password.length < 10) {
      setMessage('Your password must contain at least 10 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setMessage('Your passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('/api/setup-password/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token,
          password,
          confirmPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        setMessage(data.message || data.error || 'Unable to set up your account. Please try again.');
        return;
      }

      window.location.href = data.redirect || '/dashboard';
    } catch {
      setMessage('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      background: '#FFFDF7',
    }}>
      <section style={{
        width: '100%',
        maxWidth: '420px',
        padding: '36px',
        borderRadius: '18px',
        background: '#FFFFFF',
        boxShadow: '0 8px 30px rgba(0,0,0,0.08)',
      }}>
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{ fontSize: '42px' }}>🎅</div>
          <h1 style={{ color: '#A61B29', marginBottom: '8px' }}>
            Set Up Your Account
          </h1>
          <p style={{ color: '#777', margin: 0 }}>
            Create your password to join Santa's Wishlist.
          </p>
        </div>

        {!token ? (
          <p style={{ color: '#A61B29', textAlign: 'center' }}>
            Your invitation link is invalid or missing. Please use the link
            from your invitation email.
          </p>
        ) : (
          <form onSubmit={handleSubmit}>
            <label style={{ display: 'block', marginBottom: '8px' }}>
              Create Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 10 characters"
              minLength={10}
              maxLength={128}
              required
              style={inputStyle}
            />

            <label style={{ display: 'block', margin: '18px 0 8px' }}>
              Confirm Password
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Enter your password again"
              maxLength={128}
              required
              style={inputStyle}
            />

            {message && (
              <p style={{ color: '#A61B29', fontSize: '14px' }}>
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                marginTop: '24px',
                padding: '14px',
                border: 'none',
                borderRadius: '999px',
                background: '#A61B29',
                color: '#FFFDF7',
                fontWeight: 'bold',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? 'Setting Up Account...' : 'Create My Account'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '13px',
  border: '1px solid #DDD',
  borderRadius: '8px',
  fontSize: '15px',
};
