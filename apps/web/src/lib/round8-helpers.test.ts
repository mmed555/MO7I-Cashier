import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canSubmitShiftClose,
  resolveZReportStatusLabel,
  shouldShowCountBadge,
} from './round8-helpers';
import {
  buildInitialCatalogKey,
  fetchInitialStorefrontCatalog,
  parseStorefrontCatalogPayload,
} from './storefront-server';

test('R8-3: a zero blind count needs an explicit confirmation before closing the shift', () => {
  assert.equal(canSubmitShiftClose({ submitting: false, totalActualCash: 0, zeroCountConfirmed: false }), false);
  assert.equal(canSubmitShiftClose({ submitting: false, totalActualCash: 0, zeroCountConfirmed: true }), true);
  assert.equal(canSubmitShiftClose({ submitting: false, totalActualCash: 250, zeroCountConfirmed: false }), true);
  assert.equal(canSubmitShiftClose({ submitting: true, totalActualCash: 250, zeroCountConfirmed: true }), false);
  assert.equal(canSubmitShiftClose({ submitting: false, totalActualCash: -1, zeroCountConfirmed: true }), false);
  assert.equal(canSubmitShiftClose({ submitting: false, totalActualCash: Number.NaN, zeroCountConfirmed: true }), false);
});

test('R8-6: count badges stay hidden until localStorage has been read', () => {
  assert.equal(shouldShowCountBadge(false), false);
  assert.equal(shouldShowCountBadge(true), true);
});

test('R8-2: Z-report status label understands the Arabic words returned by the backend', () => {
  assert.equal(resolveZReportStatusLabel('متزن'), 'مطابق دفترياً 100%');
  assert.equal(resolveZReportStatusLabel('زيادة'), 'زيادة نقدية');
  assert.equal(resolveZReportStatusLabel('عجز'), 'عجز نقدي');
  assert.equal(resolveZReportStatusLabel('matched'), 'مطابق دفترياً 100%');
  assert.equal(resolveZReportStatusLabel(undefined), 'مغلق');
});

test('R8-6: initial catalog key mirrors the provider request key', () => {
  assert.equal(buildInitialCatalogKey('acme', null), 'acme|');
  assert.equal(buildInitialCatalogKey(null, 'shop.example.com'), '|shop.example.com');
  assert.equal(buildInitialCatalogKey(null, null), '');
});

test('R8-6: parseStorefrontCatalogPayload requires a store and defaults the rest to empty lists', () => {
  assert.equal(parseStorefrontCatalogPayload({ data: {} }), null);
  assert.equal(parseStorefrontCatalogPayload(null), null);
  const parsed = parseStorefrontCatalogPayload({ data: { store: { name: 'متجر النور' } } });
  assert.ok(parsed);
  assert.equal(parsed.store.name, 'متجر النور');
  assert.deepEqual(parsed.categories, []);
  assert.deepEqual(parsed.brands, []);
  assert.deepEqual(parsed.product_families, []);
  assert.deepEqual(parsed.products, []);
  assert.deepEqual(parsed.promotions, []);
});

test('R8-6: fetchInitialStorefrontCatalog sends tenant headers and returns the server catalog', async () => {
  let seenUrl = '';
  let seenHeaders: Record<string, string> = {};
  const fakeFetch = (async (url: string, init?: { headers?: Record<string, string> }) => {
    seenUrl = String(url);
    seenHeaders = init?.headers ?? {};
    return {
      ok: true,
      json: async () => ({
        data: {
          store: { name: 'متجر النور' },
          categories: [{ id: 1 }],
          brands: [{ id: 2, name: 'تايجر' }],
          product_families: [{ id: 3, name: 'شيبسي تايجر' }],
          products: [],
          promotions: [],
        },
      }),
    };
  }) as unknown as typeof fetch;

  const result = await fetchInitialStorefrontCatalog({
    slug: 'noor',
    customDomain: null,
    origin: 'http://backend.test',
    fetchImpl: fakeFetch,
  });

  assert.equal(seenUrl, 'http://backend.test/api/public/storefront?tenant=noor');
  assert.equal(seenHeaders['X-Tenant-Slug'], 'noor');
  assert.equal(result?.store.name, 'متجر النور');
  assert.equal(result?.categories.length, 1);
  assert.equal(result?.brands.length, 1);
  assert.equal(result?.product_families.length, 1);
});

test('R8-6: fetchInitialStorefrontCatalog never throws and falls back to null', async () => {
  const failing = (async () => {
    throw new Error('network down');
  }) as unknown as typeof fetch;
  const notOk = (async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;

  assert.equal(await fetchInitialStorefrontCatalog({ slug: 'noor', customDomain: null, fetchImpl: failing }), null);
  assert.equal(await fetchInitialStorefrontCatalog({ slug: 'noor', customDomain: null, fetchImpl: notOk }), null);
  assert.equal(await fetchInitialStorefrontCatalog({ slug: null, customDomain: null, fetchImpl: notOk }), null);
});
