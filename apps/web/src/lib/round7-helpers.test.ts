import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStorefrontPreviewPath,
  buildStorefrontSubdomainUrl,
  formatBusinessTypeAr,
  resolveStoreNameFromSettings,
  selectDefaultExpenseSafeId,
  buildTenantHref,
} from './round7-helpers';

test('R7-1: storefront domain helpers use muqtaren.com and clean preview fallback', () => {
  assert.equal(
    buildStorefrontSubdomainUrl('mtgr-akhtbar-muqtarin-7'),
    'https://mtgr-akhtbar-muqtarin-7.muqtaren.com'
  );
  assert.equal(
    buildStorefrontSubdomainUrl(''),
    'https://your-store.muqtaren.com'
  );
  assert.equal(
    buildStorefrontPreviewPath('mtgr-akhtbar-muqtarin-7'),
    '/?mode=storefront&tenant=mtgr-akhtbar-muqtarin-7'
  );
});

test('R7-6 / R7-7: buildTenantHref appends ?tenant= when query tenant is active without duplicating', () => {
  assert.equal(
    buildTenantHref('/checkout', 'mtgr-akhtbar-muqtarin-7', true),
    '/checkout?tenant=mtgr-akhtbar-muqtarin-7'
  );
  assert.equal(
    buildTenantHref('/shop?category=drinks#top', 'mtgr-akhtbar-muqtarin-7', true),
    '/shop?category=drinks&tenant=mtgr-akhtbar-muqtarin-7#top'
  );
  assert.equal(
    buildTenantHref('/cart?tenant=mtgr-akhtbar-muqtarin-7', 'mtgr-akhtbar-muqtarin-7', true),
    '/cart?tenant=mtgr-akhtbar-muqtarin-7'
  );
  assert.equal(
    buildTenantHref('/cart', 'elbasha', false),
    '/cart'
  );
});

test('R7-11: selectDefaultExpenseSafeId prefers active pos_drawer with positive balance over 0.00 main safe', () => {
  const safes = [
    { id: 10, type: 'main_safe', status: 'active', current_balance: 0 },
    { id: 11, type: 'pos_drawer', status: 'active', current_balance: 12 },
  ];
  assert.equal(selectDefaultExpenseSafeId(safes), '11');

  const fallbackPositive = [
    { id: 10, type: 'pos_drawer', status: 'active', current_balance: 0 },
    { id: 11, type: 'main_safe', status: 'active', current_balance: 500 },
  ];
  assert.equal(selectDefaultExpenseSafeId(fallbackPositive), '11');

  const zeroDrawerOnly = [
    { id: 10, type: 'main_safe', status: 'active', current_balance: 0 },
    { id: 11, type: 'pos_drawer', status: 'active', current_balance: 0 },
  ];
  assert.equal(selectDefaultExpenseSafeId(zeroDrawerOnly), '11');
});

test('R7-14: resolveStoreNameFromSettings extracts store_name from store settings response', () => {
  assert.equal(
    resolveStoreNameFromSettings({ data: { store_name: 'متجر اختبار MUQTARIN 7' } }),
    'متجر اختبار MUQTARIN 7'
  );
  assert.equal(
    resolveStoreNameFromSettings({ data: { name: 'اسم بديل' } }),
    'اسم بديل'
  );
  assert.equal(
    resolveStoreNameFromSettings(null, 'متجر من الجلسة'),
    'متجر من الجلسة'
  );
});

test('R7-16: formatBusinessTypeAr translates raw business_type slugs to Arabic', () => {
  assert.equal(formatBusinessTypeAr('general'), 'متجر عام');
  assert.equal(formatBusinessTypeAr('supermarket'), 'سوبر ماركت وبقالة');
  assert.equal(formatBusinessTypeAr('pharmacy'), 'صيدلية ومستلزمات طبية');
  assert.equal(formatBusinessTypeAr('restaurant'), 'مطعم / كافيه');
  assert.equal(formatBusinessTypeAr('custom_ar_label'), 'custom_ar_label');
  assert.equal(formatBusinessTypeAr(''), '');
});
