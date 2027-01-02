/**
 * Host-header seam tests for Platform Host vs Tenant Storefront Host routing.
 * Asserts external behavior only: Host in → x-tenant-slug / rewrite out.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { middleware } from './middleware';

function requestFor(host: string, path = '/', init?: { url?: string }) {
  const url = init?.url ?? `https://${host}${path}`;
  return new NextRequest(url, {
    headers: {
      host,
    },
  });
}

test('Host: {slug}.muqtaren.com sets x-tenant-slug to that slug', () => {
  const response = middleware(requestFor('elbasha.muqtaren.com'));
  assert.equal(response.headers.get('x-tenant-slug'), 'elbasha');
});

test('Host: cashier.muqtaren.com is Platform Host (no tenant slug)', () => {
  const response = middleware(requestFor('cashier.muqtaren.com'));
  assert.equal(response.headers.get('x-tenant-slug'), null);
});

test('Host: muqtaren.com and www.muqtaren.com are Platform Hosts', () => {
  assert.equal(middleware(requestFor('muqtaren.com')).headers.get('x-tenant-slug'), null);
  assert.equal(middleware(requestFor('www.muqtaren.com')).headers.get('x-tenant-slug'), null);
});

test('reserved labels on muqtaren.com are not Tenant slugs', () => {
  for (const label of ['api', 'app', 'landing', 'cashier', 'www', 'feedback', 'roadmap']) {
    const response = middleware(requestFor(`${label}.muqtaren.com`));
    assert.equal(
      response.headers.get('x-tenant-slug'),
      null,
      `expected ${label}.muqtaren.com to omit x-tenant-slug`
    );
  }
});

test('/feedback is blocked on Tenant Storefront Hosts and allowed on Platform Host', () => {
  const tenantRes = middleware(requestFor('elbasha.muqtaren.com', '/feedback'));
  assert.equal(tenantRes.status, 404);

  const customRes = middleware(requestFor('boutique.merchant-brand.test', '/feedback'));
  assert.equal(customRes.status, 404);

  const platformRes = middleware(requestFor('cashier.muqtaren.com', '/feedback'));
  assert.notEqual(platformRes.status, 404);
  assert.equal(platformRes.headers.get('x-tenant-slug'), null);
});

test('casher.app and mo7i-cashier.com Tenant hosts still set x-tenant-slug', () => {
  assert.equal(
    middleware(requestFor('grocery.casher.app')).headers.get('x-tenant-slug'),
    'grocery'
  );
  assert.equal(
    middleware(requestFor('grocery.mo7i-cashier.com')).headers.get('x-tenant-slug'),
    'grocery'
  );
});

test('casher.app and mo7i-cashier.com Platform roots stay without tenant slug', () => {
  assert.equal(middleware(requestFor('casher.app')).headers.get('x-tenant-slug'), null);
  assert.equal(middleware(requestFor('www.casher.app')).headers.get('x-tenant-slug'), null);
  assert.equal(middleware(requestFor('mo7i-cashier.com')).headers.get('x-tenant-slug'), null);
});

test('/store on Platform Host sets demo tenant slug without rewriting to localhost:3100', () => {
  // Simulate aaPanel/nginx → Next bind address while Host stays public
  const response = middleware(
    requestFor('cashier.muqtaren.com', '/store', {
      url: 'http://127.0.0.1:3100/store',
    })
  );

  assert.equal(response.headers.get('x-tenant-slug'), 'store');

  const rewrite = response.headers.get('x-middleware-rewrite');
  assert.equal(rewrite, null, ' /store must use next(), not a rewrite');
  if (rewrite) {
    assert.doesNotMatch(rewrite, /localhost:3100|127\.0\.0\.1:3100/);
  }
});

test('/store on public URL also sets demo tenant and does not rewrite', () => {
  const response = middleware(requestFor('cashier.muqtaren.com', '/store'));
  assert.equal(response.headers.get('x-tenant-slug'), 'store');
  assert.equal(response.headers.get('x-middleware-rewrite'), null);
});

test('demo.muqtaren.com maps to DEMO_TENANT_SLUG (store)', () => {
  const response = middleware(requestFor('demo.muqtaren.com'));
  assert.equal(response.headers.get('x-tenant-slug'), 'store');
});

test('custom domain host does not invent a Tenant slug from the Host label', () => {
  // Avoid store./shop./demo. prefixes (those map to DEMO_TENANT_SLUG by design).
  const response = middleware(requestFor('boutique.merchant-brand.test'));
  assert.equal(response.headers.get('x-tenant-slug'), null);
  assert.equal(response.headers.get('x-middleware-rewrite'), null);
});
