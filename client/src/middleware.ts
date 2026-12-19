import { NextRequest, NextResponse } from 'next/server';

export function middleware(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const api = new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api', req.url);
  const socket = new URL(process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000', req.url);
  const development = process.env.NODE_ENV === 'development';
  if (req.nextUrl.protocol === 'https:' &&
      [api, socket].some(endpoint => endpoint.protocol !== 'https:' || endpoint.username || endpoint.password)) {
    return new NextResponse('Secure service configuration required.', {status:503});
  }
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'" + (development ? " 'unsafe-eval'" : ''),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org",
    "connect-src 'self' " + [api.origin, socket.origin, socket.origin.replace(/^http/, 'ws'),
      ...(development ? [req.nextUrl.origin.replace(/^http/, 'ws')] : [])].join(' '),
    "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'",
  ].join('; ');
  const headers = new Headers(req.headers);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({request:{headers}});
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = { matcher: ['/((?!api/|_next/static|_next/image|favicon.svg).*)'] };
