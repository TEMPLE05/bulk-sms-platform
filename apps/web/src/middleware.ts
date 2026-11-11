import { SESSION_COOKIE } from '@bulksms/shared/constants';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Cheap cookie-presence redirects. The real check happens server-side via /auth/me,
 * so an expired cookie still ends up at /login.
 */
export function middleware(req: NextRequest) {
  const hasSession = req.cookies.has(SESSION_COOKIE);
  const { pathname, search } = req.nextUrl;

  if (!hasSession && (pathname.startsWith('/dashboard') || pathname.startsWith('/wallet'))) {
    const url = new URL('/login', req.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (hasSession && (pathname === '/login' || pathname === '/signup')) {
    return NextResponse.redirect(new URL('/dashboard', req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/dashboard/:path*', '/wallet/:path*', '/login', '/signup'] };
