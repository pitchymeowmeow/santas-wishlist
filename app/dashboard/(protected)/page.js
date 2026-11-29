'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import ItemModal from '@/components/ItemModal';
import { ItemCard, ItemGrid } from '@/components/WishlistCards';
import { Tree, Gift, Santa } from '@/components/Decor';
import { api } from '@/components/api';

export default function Dashboard() {
  const router = useRouter();
  const [me, setMe] = useState(null); const [tab, setTab] = useState('wishers');

  useEffect(() => { api('/api/me').then(setMe).catch(() => router.replace('/login')); }, [router]);
  async function logout() { await api('/api/logout', { method: 'POST' }).catch(() => { }); router.replace('/'); }
  if (!me) return <main className="page"><p className="center" style={{ color: '#fff' }}>Loading the North Pole…</p></main>;

  return (
    <main className="page">
      <header className="topbar">
        <div className="brand xmas"><Tree size={26} /> Santa&apos;s Wishlist</div>
        <nav className="nav" aria-label="Main">
          <button className={tab === 'wishers' ? 'active' : ''} onClick={() => setTab('wishers')}>Christmas Wishers</button>
          <button className={tab === 'wishlist' ? 'active' : ''} onClick={() => setTab('wishlist')}>My Wishlist</button>
          <button className={tab === 'santa' ? 'active' : ''} onClick={() => setTab('santa')}>My Secret Santa {!me.drawStarted && '🔒'}</button>
        </nav>
        <span className="grow" /><button className="btn small ghost" onClick={logout}>Log Out</button>
      </header>
      <h1 className="greet">Merry Christmas, {me.fullName}!</h1>
      {tab === 'wishers' && <Wishers />}
      {tab === 'wishlist' && <MyWishlist />}
      {tab === 'santa' && <MySanta />}
    </main>
  );
}

function Wishers() {
  const [list, setList] = useState(null); const [view, setView] = useState(null); const [error, setError] = useState('');
  useEffect(() => { api('/api/participants').then((r) => setList(r.participants)).catch((e) => setError(e.message)); }, []);

  async function open(p) {
    setView({ name: p.name, items: null });

    try {
      const r = await api(`/api/participants/${p.id}/wishlist`);

      setView({
        name: r.participant.full_name,
        items: r.items
      });
    } catch (e) {
      setView({
        name: p.name,
        items: [],
        error: e.message
      });
    }
  }

  return (
    <section className="card">
      <h2 className="section-title">Christmas Wishers</h2>
      <p className="muted">Tap a name to peek at their Christmas wishlist.</p>
      {error && <div className="alert">{error}</div>}
      {!list ? <p>Loading…</p> : list.length === 0 ? <p>No one else has joined yet — invite your friends! 🎄</p> : (
        <div className="wishers">
          {list.map((p) => (
            <button key={p.id} className="wisher" onClick={() => open(p)}>
              <span className="avatar">{p.name.trim()[0]?.toUpperCase()}</span>
              <span><b>{p.name}</b><br /><span className="muted" style={{ fontSize: '.8rem' }}>{p.itemCount} {p.itemCount === 1 ? 'wish' : 'wishes'}</span></span>
            </button>
          ))}
        </div>
      )}
      {view && (
        <Modal title={`${view.name}'s Wishlist`} onClose={() => setView(null)} wide>
          {view.error && <div className="alert">{view.error}</div>}
          {view.items === null ? <p>Loading…</p> : <ItemGrid items={view.items} empty="They haven't added any wishes yet." />}
        </Modal>
      )}
    </section>
  );
}

function MyWishlist() {
  const [items, setItems] = useState(null); const [locked, setLocked] = useState(false);
  const [modal, setModal] = useState(null); const [error, setError] = useState(''); const [toast, setToast] = useState('');
  const load = useCallback(() => api('/api/wishlist').then((r) => { setItems(r.items); setLocked(r.locked); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2500); return () => clearTimeout(t); }, [toast]);

  async function remove(item) {
    if (!window.confirm(`Delete "${item.name}" from your wishlist?`)) return;
    try { const r = await api(`/api/wishlist/${item.id}`, { method: 'DELETE' }); setItems(r.items); setToast('Item deleted'); } catch (e) { setError(e.message); }
  }
  if (!items) return <section className="card"><p>{error || 'Loading…'}</p></section>;
  const left = 3 - items.length;
  return (
    <section className="card">
      <div className="row"><h2 className="section-title grow">My Christmas Wishlist</h2>
        {left > 0 && !locked && <button className="btn" onClick={() => setModal({})}>+ Add Item</button>}</div>
      <div className="slots"><span className="slot">Wishlist Items: {items.length}/3</span><span className="slot">Remaining Slots: {left}</span></div>
      {locked && <div className="alert warn">🔒 The Secret Santa draw has started, so wishlists are now locked.</div>}
      {error && <div className="alert">{error}</div>}
      {items.length === 0 && !locked && (
        <div className="alert warn">🎅 Your wishlist is empty! Add at least one item so your Secret Santa knows what to get you.</div>
      )}
      {items.length > 0 && <div className="items">{items.map((it, i) => <ItemCard key={it.id} item={it} index={i} onEdit={!locked && ((x) => setModal(x))} onDelete={!locked && remove} />)}</div>}
      {modal && <ItemModal item={modal.id ? modal : null} onClose={() => setModal(null)} onSaved={(its) => { setItems(its); setModal(null); setToast('Wishlist saved 🎁'); }} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </section>
  );
}

function MySanta() {
  const [st, setSt] = useState(null); const [asg, setAsg] = useState(null); const [error, setError] = useState('');
  useEffect(() => { api('/api/secret-santa').then(setSt).catch((e) => setError(e.message)); }, []);
  async function reveal() { try { setAsg((await api('/api/secret-santa/assignment')).recipient); } catch (e) { setError(e.message); } }
  if (!st) return <section className="card"><p>{error || 'Loading…'}</p></section>;
  if (!st.drawComplete) return (
    <section className="card locked">
      <div className="big">🔒🎁</div><h2 className="section-title">My Secret Santa</h2>
      <p style={{ fontSize: '1.2rem' }}>Santa is preparing your Christmas surprise!</p><Gift size={90} />
    </section>
  );
  return (
    <section className="card">
      <h2 className="section-title">My Secret Santa</h2>
      <div className="center"><Santa size={90} /></div>
      {st.included ? (
        <>
          <div className="alert good">🎉 The Secret Santa assignment is complete! Check your Gmail for your assigned person.</div>
          {error && <div className="alert">{error}</div>}
          {!asg ? <div className="center"><button className="btn gold" onClick={reveal}>View My Secret Santa</button></div> : (
            <>
              <h3 className="center" style={{ fontSize: '2rem', color: '#14532D', margin: '16px 0' }}>You are giving a gift to {asg.name}! 🎁</h3>
              <p className="center muted">Shh… keep it a secret.</p>
              <ItemGrid items={asg.items} empty="They haven't listed any items." />
            </>
          )}
        </>
      ) : <div className="alert warn">The draw has happened, but you weren&apos;t part of it. Please contact the organiser.</div>}
    </section>
  );
}
