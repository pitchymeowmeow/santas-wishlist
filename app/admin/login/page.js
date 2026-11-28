'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Santa } from '@/components/Decor';
import { api } from '@/components/api';

export default function AdminLogin() {
  const router = useRouter();
  const [username, setUsername] = useState(''); const [password, setPassword] = useState('');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { await api('/api/admin/login', { method: 'POST', body: { username, password } }); router.replace('/admin'); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <main className="page admin">
      <div className="card narrow">
        <div className="center"><Santa size={90} /></div>
        <h2>Santa&apos;s Randomizer</h2>
        <p className="center muted">Administrator sign in</p>
        <form onSubmit={submit}>
          <label htmlFor="u">Username or Gmail</label>
          <input id="u" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
          <label htmlFor="p">Password</label>
          <input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          {error && <div className="alert" role="alert">{error}</div>}
          <div className="center" style={{ marginTop: 22 }}><button className="btn green" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button></div>
        </form>
        <p className="center muted">Participant? <Link href="/login" className="link">Go to participant sign in</Link></p>
      </div>
    </main>
  );
}
