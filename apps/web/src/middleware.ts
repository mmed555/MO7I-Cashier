import { NextRequest, NextResponse } from 'next/server';

/** Platform hosts that must never be treated as Tenant Storefront Hosts. */
const BUILTIN_PLATFORM_HOSTS = [
  'casher.app',
  'www.casher.app',
  'mo7i-cashier.com',
  'www.mo7i-cashier.com',
  'cashier.muqtaren.com',
  'muqtaren.com',
  'www.muqtaren.com',
] as const;

/**
 * Reserved left-most labels on platform apex domains.
 * They are never Tenant slugs (admin/super-admin still route to SuperAdmin).
 */
const RESERVED_SUBDOMAIN_LABELS = [
  'cashier',
  'www',
  'api',
  'admin',
  'super-admin',
  'app',
  'landing',
  'feedback',
  'roadmap',
] as const;

function parseCsvEnv(value: string | undefined): string[] {
  return (value || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

function isReservedSubdomainLabel(label: string): boolean {
  return (RESERVED_SUBDOMAIN_LABELS as readonly string[]).includes(label);
}

/**
 * Extract Tenant slug (or admin/super-admin label) from a known platform apex host.
 * Returns null for reserved non-admin labels and unrecognized shapes.
 */
function slugFromPlatformApexHost(hostWithoutPort: string): string | null {
  const parts = hostWithoutPort.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [label, second, tld] = parts;
  const isCasher = second === 'casher' && tld === 'app';
  const isMo7i = second === 'mo7i-cashier' && tld === 'com';
  const isMuqtaren = second === 'muqtaren' && tld === 'com';

  if (!isCasher && !isMo7i && !isMuqtaren) {
    return null;
  }

  if (label === 'admin' || label === 'super-admin') {
    return label;
  }

  if (isReservedSubdomainLabel(label)) {
    return null;
  }

  return label;
}

/**
 * Next.js Edge Middleware for SaaS Platform Host vs Tenant Storefront Host routing.
 */
export function middleware(request: NextRequest) {
  const url = request.nextUrl;
  const hostname = request.headers.get('host') || '';

  // Clean host (remove port if local development, e.g. localhost:3000 -> localhost)
  const hostWithoutPort = hostname.split(':')[0].toLowerCase();

  // Configured domain lists from environment variables
  const configuredLandingDomains = parseCsvEnv(
    process.env.LANDING_DOMAINS || process.env.NEXT_PUBLIC_LANDING_DOMAIN
  );

  const configuredStoreDomains = parseCsvEnv(
    process.env.STORE_DOMAINS ||
      process.env.DEMO_STORE_DOMAIN ||
      process.env.NEXT_PUBLIC_STORE_DOMAIN ||
      process.env.NEXT_PUBLIC_DEMO_STORE_DOMAIN
  );

  const defaultDemoTenant = process.env.DEMO_TENANT_SLUG || 'store';

  // Root or platform reserved hosts
  const isLocalhost = hostWithoutPort === 'localhost' || hostWithoutPort === '127.0.0.1';
  const isTunnelOrPreview =
    hostWithoutPort.endsWith('.trycloudflare.com') ||
    hostWithoutPort.endsWith('.localtunnel.me') ||
    hostWithoutPort.endsWith('.ngrok-free.app') ||
    hostWithoutPort.endsWith('.ngrok.io');
  const rootDomains = [...BUILTIN_PLATFORM_HOSTS, ...configuredLandingDomains];

  // Sanitize incoming headers to prevent untrusted external clients from spoofing tenant identity
  try {
    request.headers.delete('x-tenant-slug');
    request.headers.delete('x-tenant-custom-domain');
    request.headers.delete('x-pathname');
  } catch {
    // request.headers may be immutable in some runtimes
  }
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete('x-tenant-slug');
  requestHeaders.delete('x-tenant-custom-domain');
  requestHeaders.set('x-pathname', url.pathname);

  // Determine subdomain
  let subdomain: string | null = null;
  let isCustomDomain = false;

  // 1. Check if explicit store domain configured in env (e.g. second cloudflare tunnel or custom domain)
  if (configuredStoreDomains.includes(hostWithoutPort)) {
    subdomain = defaultDemoTenant;
  }
  // 2. Check if host has store/demo prefix (e.g. store-xxx.trycloudflare.com, demo.localhost, shop.casher.app)
  //    demo.muqtaren.com / store.muqtaren.com map to DEMO_TENANT_SLUG (not arbitrary slug space).
  else if (
    hostWithoutPort.startsWith('store.') ||
    hostWithoutPort.startsWith('store-') ||
    hostWithoutPort.startsWith('shop.') ||
    hostWithoutPort.startsWith('shop-') ||
    hostWithoutPort.startsWith('demo.') ||
    hostWithoutPort.startsWith('demo-') ||
    hostWithoutPort.startsWith('market.')
  ) {
    subdomain = defaultDemoTenant;
  }
  // 3. Localhost testing with subdomains (e.g. tenant.localhost:3000)
  else if (isLocalhost) {
    const parts = hostWithoutPort.split('.');
    if (parts.length > 1 && parts[parts.length - 1] === 'localhost') {
      subdomain = parts[0];
    }
  }
  // 4. Non-root platform domain parsing ({slug}.muqtaren.com / casher.app / mo7i-cashier.com)
  else if (!rootDomains.includes(hostWithoutPort)) {
    const platformSlug = slugFromPlatformApexHost(hostWithoutPort);
    if (platformSlug !== null) {
      subdomain = platformSlug;
    } else if (isTunnelOrPreview) {
      // Cloudflare tunnel and dev preview proxies default to landing platform
      subdomain = null;
    } else if (!hostWithoutPort.endsWith('.muqtaren.com')) {
      // Custom Domain (e.g., storename.com) — defer early return until after auth guards
      isCustomDomain = true;
    }
    // else: reserved *.muqtaren.com label that is not a Tenant slug → platform behavior
  }

  // Evaluate /admin and /super-admin auth guards BEFORE any custom domain,
  // storefront subdomain, or query-param (?tenant= / ?mode=storefront) early return.
  const pathname = url.pathname;
  const isAdminSubdomain = subdomain === 'admin' || subdomain === 'super-admin';
  const effectivePathname =
    isAdminSubdomain && !pathname.startsWith('/super-admin') && !pathname.startsWith('/api')
      ? `/super-admin${pathname === '/' ? '' : pathname}`
      : pathname;
  const normalizedEffective = effectivePathname.toLowerCase();

  const isSuperAdminLogin =
    normalizedEffective === '/super-admin/login' ||
    normalizedEffective.startsWith('/super-admin/login/');
  const isSuperAdminRoute =
    !isSuperAdminLogin &&
    (normalizedEffective === '/super-admin' || normalizedEffective.startsWith('/super-admin/'));
  const isAdminRoute =
    normalizedEffective === '/admin' || normalizedEffective.startsWith('/admin/');

  const token = request.cookies.get('casher_token')?.value?.trim() || '';
  // NOTE: `casher_role` is an unsigned client cookie and is NEVER used to grant access.
  // It is only used below for restrictive, non-authoritative UX redirects; authoritative
  // authentication and RBAC are enforced by the Laravel Sanctum API and layout /me checks.
  const role = (request.cookies.get('casher_role')?.value || '').trim().toLowerCase();

  if (isSuperAdminRoute) {
    if (!token || (role !== '' && role !== 'super_admin')) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/super-admin/login';
      loginUrl.search = '';
      loginUrl.searchParams.set('next', `${effectivePathname}${url.search}`);
      return NextResponse.redirect(loginUrl);
    }
  }

  if (isAdminRoute) {
    if (!token) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.search = '';
      loginUrl.searchParams.set('next', `${pathname}${url.search}`);
      return NextResponse.redirect(loginUrl);
    }

    if (role === 'driver' || role === 'courier') {
      const driverUrl = request.nextUrl.clone();
      driverUrl.pathname = '/delivery/driver';
      driverUrl.search = '';
      return NextResponse.redirect(driverUrl);
    }

    if (role === 'cashier' || role === 'tenant_user') {
      const isGuaranteedAdminOnly =
        normalizedEffective === '/admin' ||
        normalizedEffective === '/admin/settings' ||
        normalizedEffective.startsWith('/admin/settings/') ||
        normalizedEffective === '/admin/accounting' ||
        normalizedEffective.startsWith('/admin/accounting/') ||
        normalizedEffective === '/admin/reports' ||
        normalizedEffective.startsWith('/admin/reports/') ||
        normalizedEffective === '/admin/subscription' ||
        normalizedEffective.startsWith('/admin/subscription/');

      if (isGuaranteedAdminOnly) {
        const posUrl = request.nextUrl.clone();
        posUrl.pathname = '/admin/pos';
        posUrl.search = '';
        return NextResponse.redirect(posUrl);
      }
    }
  }

  // Custom domain storefront routing (runs only after protected route guards pass)
  if (isCustomDomain) {
    // Custom Domain (e.g., storename.com) — never expose platform /feedback board
    if (url.pathname === '/feedback' || url.pathname.startsWith('/feedback/')) {
      return new NextResponse('Not Found', { status: 404 });
    }
    requestHeaders.set('x-tenant-custom-domain', hostWithoutPort);
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  // 5. Query parameter override (e.g. ?mode=storefront or ?tenant=store) — storefront routes only
  const modeParam = url.searchParams.get('mode');
  const tenantParam = url.searchParams.get('tenant');
  if (!isAdminRoute && !isSuperAdminRoute && !isSuperAdminLogin && (modeParam === 'storefront' || tenantParam)) {
    subdomain = tenantParam || subdomain || defaultDemoTenant;
  }

  // Dedicated /store|/demo|/demo-store paths: set Tenant context and stay on the public host.
  // Do NOT rewrite to the Next bind address (localhost:3100) — serve /store page via next().
  if (url.pathname === '/store' || url.pathname === '/demo' || url.pathname === '/demo-store') {
    const demoSlug = defaultDemoTenant;
    requestHeaders.set('x-tenant-slug', demoSlug);

    if (url.pathname === '/store') {
      const response = NextResponse.next({
        request: {
          headers: requestHeaders,
        },
      });
      response.headers.set('x-tenant-slug', demoSlug);
      return response;
    }

    // Internal path-only rewrite to /store (same origin as nextUrl — never absolute public/localhost swap)
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = '/store';
    rewriteUrl.searchParams.set('mode', 'storefront');
    rewriteUrl.searchParams.set('tenant', demoSlug);
    const response = NextResponse.rewrite(rewriteUrl, {
      request: {
        headers: requestHeaders,
      },
    });
    response.headers.set('x-tenant-slug', demoSlug);
    return response;
  }

  // Handle platform super-admin routing
  if (isAdminSubdomain) {
    if (!url.pathname.startsWith('/super-admin') && !url.pathname.startsWith('/api')) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = `/super-admin${url.pathname === '/' ? '' : url.pathname}`;
      return NextResponse.rewrite(rewriteUrl, {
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

  // Handle Tenant Storefront Host (e.g. elbasha.muqtaren.com / elbasha.casher.app)
  if (subdomain && !isReservedSubdomainLabel(subdomain) && !isAdminRoute && !isSuperAdminRoute && !isSuperAdminLogin) {
    // Public platform /feedback roadmap must never render under a Tenant Storefront Host
    if (url.pathname === '/feedback' || url.pathname.startsWith('/feedback/')) {
      return new NextResponse('Not Found', { status: 404 });
    }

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
