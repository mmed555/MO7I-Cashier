/**
 * Edge RBAC redirect tests for /admin routes in Next.js middleware.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { middleware } from './middleware';

function adminRequest(path: string, cookies: Record<string, string> = {}) {
  const cookieHeader = Object.entries(cookies)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('; ');

  const headers: Record<string, string> = {
    host: 'cashier.muqtaren.com',
  };
  if (cookieHeader) {
    headers.cookie = cookieHeader;
  }

  return new NextRequest(`https://cashier.muqtaren.com${path}`, { headers });
}

test('unauthenticated /admin request redirects to /login with next parameter', () => {
  const response = middleware(adminRequest('/admin/settings/roles?tab=matrix'));
  assert.equal(response.status, 307);
  const location = response.headers.get('location') || '';
  assert.ok(location.includes('/login'));
  assert.ok(location.includes('next=%2Fadmin%2Fsettings%2Froles%3Ftab%3Dmatrix'));
});

test('driver and courier roles are redirected away from /admin to /delivery/driver', () => {
  for (const role of ['driver', 'courier']) {
    const response = middleware(
      adminRequest('/admin/pos', { casher_token: 'tok', casher_role: role })
    );
    assert.equal(response.status, 307);
    const location = new URL(response.headers.get('location') || '');
    assert.equal(location.pathname, '/delivery/driver');
  }
});

test('cashier and tenant_user are redirected from guaranteed admin-only paths to /admin/pos', () => {
  const blockedPaths = [
    '/admin',
    '/admin/settings',
    '/admin/settings/roles',
    '/admin/accounting',
    '/admin/accounting/journal-entries',
    '/admin/reports',
    '/admin/reports/sales',
    '/admin/subscription',
  ];

  for (const role of ['cashier', 'tenant_user']) {
    for (const path of blockedPaths) {
      const response = middleware(
        adminRequest(path, { casher_token: 'tok', casher_role: role })
      );
      assert.equal(response.status, 307, `expected redirect for ${role} on ${path}`);
      const location = new URL(response.headers.get('location') || '');
      assert.equal(location.pathname, '/admin/pos');
    }
  }
});

test('cashier can still pass through edge middleware to /admin/pos and /admin/employees/attendance', () => {
  for (const path of ['/admin/pos', '/admin/employees/attendance']) {
    const response = middleware(
      adminRequest(path, { casher_token: 'tok', casher_role: 'cashier' })
    );
    assert.equal(response.headers.get('location'), null);
  }
});

test('admin passes through edge middleware to /admin/settings/roles', () => {
  const response = middleware(
    adminRequest('/admin/settings/roles', { casher_token: 'tok', casher_role: 'admin' })
  );
  assert.equal(response.headers.get('location'), null);
});
