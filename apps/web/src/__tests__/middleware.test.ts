/**
 * Regression tests for MO7I-SEC-024:
 * Next.js Edge Middleware /admin & /super-admin auth guards must run BEFORE
 * storefront subdomain, custom domain, or query-param early returns.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { middleware } from '../middleware';

function makeRequest(
  host: string,
  path: string,
  cookies: Record<string, string> = {},
  extraHeaders: Record<string, string> = {},
) {
  const cookieHeader = Object.entries(cookies)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('; ');

  const headers: Record<string, string> = {
    host,
    ...extraHeaders,
  };
  if (cookieHeader) {
    headers.cookie = cookieHeader;
  }

  return new NextRequest(`https://${host}${path}`, { headers });
}

test('unauthenticated /admin with ?mode=storefront or ?tenant= redirects to /login', () => {
  const bypassAttempts = [
    '/admin',
    '/admin/dashboard?mode=storefront',
    '/admin/settings?tenant=store',
    '/admin/settings?tenant=elbasha&mode=storefront',
  ];

  for (const path of bypassAttempts) {
    const response = middleware(makeRequest('cashier.muqtaren.com', path));
    assert.equal(response.status, 307, `expected 307 redirect for ${path}`);
    const location = new URL(response.headers.get('location') || '');
    assert.equal(location.pathname, '/login');
    assert.equal(location.searchParams.get('next'), path);
  }
});

test('unauthenticated /admin on tenant subdomain or custom domain redirects to /login', () => {
  for (const host of ['elbasha.muqtaren.com', 'myshop.example']) {
    const response = middleware(makeRequest(host, '/admin/settings?mode=storefront'));
    assert.equal(response.status, 307, `expected 307 redirect for ${host}`);
    const location = new URL(response.headers.get('location') || '');
    assert.equal(location.pathname, '/login');
    assert.equal(location.searchParams.get('next'), '/admin/settings?mode=storefront');
  }
});

test('unauthenticated /super-admin routes redirect to /super-admin/login even with storefront query params', () => {
  const paths = [
    '/super-admin',
    '/super-admin/tenants',
    '/super-admin/tenants?mode=storefront',
    '/super-admin/settings?tenant=store',
  ];

  for (const path of paths) {
    const response = middleware(makeRequest('cashier.muqtaren.com', path));
    assert.equal(response.status, 307, `expected 307 redirect for ${path}`);
    const location = new URL(response.headers.get('location') || '');
    assert.equal(location.pathname, '/super-admin/login');
    assert.equal(location.searchParams.get('next'), path);
  }
});

test('unauthenticated requests to admin/super-admin subdomains redirect to /super-admin/login', () => {
  for (const [host, path, expectedNext] of [
    ['admin.muqtaren.com', '/', '/super-admin'],
    ['admin.muqtaren.com', '/tenants', '/super-admin/tenants'],
    ['super-admin.muqtaren.com', '/billing?mode=storefront', '/super-admin/billing?mode=storefront'],
  ] as const) {
    const response = middleware(makeRequest(host, path));
    assert.equal(response.status, 307, `expected 307 redirect for ${host}${path}`);
    const location = new URL(response.headers.get('location') || '');
    assert.equal(location.pathname, '/super-admin/login');
    assert.equal(location.searchParams.get('next'), expectedNext);
  }
});

test('/super-admin/login remains accessible without auth cookie (no redirect loop)', () => {
  for (const [host, path] of [
    ['cashier.muqtaren.com', '/super-admin/login'],
    ['admin.muqtaren.com', '/login'],
    ['admin.muqtaren.com', '/super-admin/login'],
  ] as const) {
    const response = middleware(makeRequest(host, path));
    assert.equal(response.headers.get('location'), null, `unexpected redirect on ${host}${path}`);
  }
});

test('non-super-admin role cookie is rejected from /super-admin routes', () => {
  for (const role of ['admin', 'cashier', 'driver', 'tenant_user']) {
    const response = middleware(
      makeRequest('cashier.muqtaren.com', '/super-admin/tenants', {
        casher_token: 'tok',
        casher_role: role,
      }),
    );
    assert.equal(response.status, 307, `expected redirect for role ${role}`);
    const location = new URL(response.headers.get('location') || '');
    assert.equal(location.pathname, '/super-admin/login');
  }
});

test('whitespace-only casher_token is treated as unauthenticated', () => {
  const adminRes = middleware(
    makeRequest('cashier.muqtaren.com', '/admin/dashboard', { casher_token: '   ' }),
  );
  assert.equal(adminRes.status, 307);
  assert.equal(new URL(adminRes.headers.get('location') || '').pathname, '/login');

  const superRes = middleware(
    makeRequest('cashier.muqtaren.com', '/super-admin/tenants', { casher_token: '   ' }),
  );
  assert.equal(superRes.status, 307);
  assert.equal(new URL(superRes.headers.get('location') || '').pathname, '/super-admin/login');
});

test('authenticated /super-admin request passes through to server/layout verification', () => {
  const response = middleware(
    makeRequest('cashier.muqtaren.com', '/super-admin/tenants', {
      casher_token: 'tok',
      casher_role: 'super_admin',
    }),
  );
  assert.equal(response.headers.get('location'), null);
});

test('legitimate storefront subdomain, custom domain, and query routing keep working', () => {
  const subRes = middleware(makeRequest('elbasha.muqtaren.com', '/'));
  assert.equal(subRes.headers.get('location'), null);
  assert.equal(subRes.headers.get('x-tenant-slug'), 'elbasha');

  const customRes = middleware(
    makeRequest('myshop.example', '/', {}, { 'x-tenant-slug': 'spoofed' }),
  );
  assert.equal(customRes.headers.get('location'), null);
  assert.equal(customRes.headers.get('x-tenant-slug'), null);

  const queryRes = middleware(makeRequest('cashier.muqtaren.com', '/?mode=storefront&tenant=elbasha'));
  assert.equal(queryRes.headers.get('location'), null);
  assert.equal(queryRes.headers.get('x-tenant-slug'), 'elbasha');
});
