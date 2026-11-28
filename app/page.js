import Link from 'next/link';
import { Tree, Santa, Snowman, Gift, Reindeer, Ornament } from '@/components/Decor';

export default function Welcome() {
  return (
    <main className="page">
      <section className="hero">
        <div className="scene">
          <span className="float"><Ornament /></span><Tree /><span className="float"><Santa /></span><Snowman /><Reindeer size={100} /><Tree size={100} />
        </div>
        <h1>Santa&apos;s Wishlist</h1>
        <p>Make a wish, share the joy, and let the magic of Christmas begin!</p>
        <div className="scene"><Gift /><Gift color="#14532D" size={64} /><Gift color="#D4AF37" size={72} /></div>
        <Link href="/register" className="btn gold" style={{ fontSize: '1.3rem', padding: '16px 44px' }}>Get Started</Link>
        <p style={{ fontSize: '1rem', marginTop: 18 }}>Already registered? <Link href="/login" style={{ color: '#D4AF37', fontWeight: 800 }}>Log in</Link></p>
      </section>
    </main>
  );
}
