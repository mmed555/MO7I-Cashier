import { NextRequest, NextResponse } from 'next/server';

/**
 * Next.js Edge Middleware for SaaS Subdomain & Custom Domain Routing.
 */
export function middleware(request: NextRequest) {
  const url = request.nextUrl;
  const hostname = request.headers.get('host') || '';

  // Clean host (remove port if local development, e.g. localhost:3000 -> localhost)
  const hostWithoutPort = hostname.split(':')[0].toLowerCase();

  // Root or platform reserved hosts
  const isLocalhost = hostWithoutPort === 'localhost' || hostWithoutPort === '127.0.0.1';
  const isTunnelOrPreview =
    hostWithoutPort.endsWith('.trycloudflare.com') ||
    hostWithoutPort.endsWith('.localtunnel.me') ||
    hostWithoutPort.endsWith('.ngrok-free.app') ||
    hostWithoutPort.endsWith('.ngrok.io');
  const rootDomains = ['casher.app', 'www.casher.app', 'mo7i-cashier.com', 'www.mo7i-cashier.com'];

  // Determine subdomain
  let subdomain: string | null = null;

  if (isLocalhost) {
    // If testing with subdomains locally, e.g. tenant.localhost:3000
    const parts = hostWithoutPort.split('.');
    if (parts.length > 1 && parts[parts.length - 1] === 'localhost') {
      subdomain = parts[0];
    }
  } else if (!rootDomains.includes(hostWithoutPort)) {
    const parts = hostWithoutPort.split('.');
    if (parts.length === 3 && parts[1] === 'casher' && parts[2] === 'app') {
      subdomain = parts[0];
    } else if (isTunnelOrPreview) {
      // Cloudflare tunnel and dev preview proxies represent the root platform
      subdomain = null;
    } else {
      // Custom Domain (e.g., storename.com)
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set('x-tenant-custom-domain', hostWithoutPort);
      return NextResponse.next({
        request: {
          headers: requestHeaders,
        },
      });
    }
  }

  // Handle platform super-admin routing
  if (subdomain === 'admin' || subdomain === 'super-admin') {
    if (!url.pathname.startsWith('/super-admin') && !url.pathname.startsWith('/api')) {
      url.pathname = `/super-admin${url.pathname === '/' ? '' : url.pathname}`;
      return NextResponse.rewrite(url);
    }
    return NextResponse.next();
  }

  // Handle Tenant Subdomain (e.g. elbasha.casher.app)
  if (subdomain && !['app', 'www', 'api'].includes(subdomain)) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-tenant-slug', subdomain);

    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });

    response.headers.set('x-tenant-slug', subdomain);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (svg, png, jpg, etc.)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
