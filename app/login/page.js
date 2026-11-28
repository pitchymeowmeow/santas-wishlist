
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Santa } from '@/components/Decor';
import { api } from '@/components/api';

export default function Login() {
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();

    if (busy) return;

    setBusy(true);
    setError('');

    try {
      await api('/api/login', {
        method: 'POST',
        body: { fullName, password }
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

        <h2>Welcome back!</h2>

        <p className="center muted">
          Enter your registered full name and password to access your wishlist.
        </p>

        <form onSubmit={submit} noValidate>
          <label htmlFor="name">Full Name</label>
          <input
            id="name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your registered full name"
            autoComplete="username"
            required
          />

          <label htmlFor="password">Password</label>

          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            autoComplete="current-password"
            maxLength={30}
            required
          />

          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}

          <div className="center" style={{ marginTop: 22 }}>
            <button className="btn" disabled={busy}>
              {busy ? 'Logging in…' : 'Log In'}
            </button>
          </div>
        </form>

        <p className="center muted">
          New here? <Link href="/register" className="link">Register</Link>
        </p>

        <p className="center muted">
          Administrator? <Link href="/admin/login" className="link">Admin sign in</Link>
        </p>
      </div>
    </main>
  );
}
