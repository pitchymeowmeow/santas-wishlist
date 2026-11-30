import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';

// Server-side route protection: never render the admin portal without an admin session.
export default function ProtectedAdminLayout({ children }) {
  try {
    requireAdmin();
  } catch {
    redirect('/admin/login');
  }
  return children;
}
