import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';

// Server-side route protection: participant pages require a verified participant session.
export default function ProtectedParticipantLayout({ children }) {
  try {
    requireUser();
  } catch {
    redirect('/login');
  }
  return children;
}
