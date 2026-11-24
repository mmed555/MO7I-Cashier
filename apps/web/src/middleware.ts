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

  // Sanitize incoming headers to prevent untrusted external clients from spoofing tenant identity
  try {
    request.headers.delete('x-tenant-slug');
    request.headers.delete('x-tenant-custom-domain');
  } catch {
    // request.headers may be immutable in some runtimes
  }
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete('x-tenant-slug');
  requestHeaders.delete('x-tenant-custom-domain');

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
    if (
      parts.length === 3 &&
      ((parts[1] === 'casher' && parts[2] === 'app') ||
        (parts[1] === 'mo7i-cashier' && parts[2] === 'com'))
    ) {
      subdomain = parts[0];
    } else if (isTunnelOrPreview) {
      // Cloudflare tunnel and dev preview proxies represent the root platform
      subdomain = null;
    } else {
      // Custom Domain (e.g., storename.com)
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
      return NextResponse.rewrite(url, {
        request: {
          headers: requestHeaders,
        },
      });
    }
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  // Handle Tenant Subdomain (e.g. elbasha.casher.app)
  if (subdomain && !['app', 'www', 'api'].includes(subdomain)) {
    requestHeaders.set('x-tenant-slug', subdomain);

    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });

    response.headers.set('x-tenant-slug', subdomain);
    return response;
  }

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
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
