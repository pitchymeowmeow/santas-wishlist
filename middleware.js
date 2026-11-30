import { NextResponse } from 'next/server';

// Cheap redirect guard only. Real authentication is enforced server-side in every API route.
export function middleware(req) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/dashboard') && !req.cookies.get('sw_session')) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  if (pathname.startsWith('/admin') && pathname !== '/admin/login' && !req.cookies.get('sw_admin')) {
    return NextResponse.redirect(new URL('/admin/login', req.url));
  }
  return NextResponse.next();
}
export const config = { matcher: ['/dashboard/:path*', '/admin/:path*'] };
