import test from 'node:test';
import assert from 'node:assert';
import { MediaCacheManager, MemoryMediaCacheStorageAdapter } from './media-cache';
import type { Product } from '@mo7i/shared-types';

function makeProduct(id: number, tenantId = 1): Product {
  return {
    id,
    tenantId,
    barcode: `PRD-${id}`,
    name: `Product ${id}`,
    category: 'Beverages',
    purchasePrice: 5,
    sellingPrice: 8,
    stockQuantity: 100,
    minStockLevel: 5,
    unit: 'piece',
    isTaxable: true,
    imageUrl: `/api/media/tenants/${tenantId}/products/${id}-main.png`,
    thumbnailUrl: `/api/media/tenants/${tenantId}/products/${id}-thumb.png`,
    units: [
      {
        id: id * 10 + 1,
        name: 'piece',
        factor: 1,
        barcode: `U-${id}-1`,
        purchase_price: 5,
        selling_price: 8,
        thumbnail_url: `/api/media/tenants/${tenantId}/products/${id}-piece-thumb.png`,
      },
      {
        id: id * 10 + 2,
        name: 'carton',
        factor: 12,
        barcode: `U-${id}-12`,
        purchase_price: 55,
        selling_price: 88,
        thumbnail_url: `/api/media/tenants/${tenantId}/products/${id}-carton-thumb.png`,
      },
    ],
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

test('MediaCacheManager prefetches product & unit thumbnails differentially and isolates tenants', async () => {
  const fetchCalls: string[] = [];
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    fetchCalls.push(url);
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'image/png' },
      arrayBuffer: async () => new Uint8Array(600).buffer,
    } as unknown as Response;
  };

  const manager = new MediaCacheManager(1, {
    baseUrl: 'https://cdn.muqtaren.test',
    maxBytes: 1024 * 1024,
    fetchFn: mockFetch,
  });

  const p1 = makeProduct(10, 1);
  const foreignProduct = makeProduct(99, 2); // different tenant -> must be skipped

  const firstRun = await manager.prefetchCatalogThumbnails([p1, foreignProduct]);
  assert.strictEqual(firstRun.fetched, 3); // product + piece + carton
  assert.strictEqual(firstRun.skipped, 0);
  assert.strictEqual(firstRun.failed, 0);
  assert.strictEqual(fetchCalls.length, 3);

  // Second run with unchanged URLs skips all 3 without network fetches
  const secondRun = await manager.prefetchCatalogThumbnails([p1]);
  assert.strictEqual(secondRun.fetched, 0);
  assert.strictEqual(secondRun.skipped, 3);
  assert.strictEqual(fetchCalls.length, 3);

  // Resolving unit vs product images returns local mem:// URIs
  const cartonUri = await manager.resolveOfflineImage(p1, 102);
  const pieceUri = await manager.resolveOfflineImage(p1, 101);
  assert.ok(cartonUri?.startsWith('mem://media-cache/'));
  assert.ok(pieceUri?.startsWith('mem://media-cache/'));
  assert.notStrictEqual(cartonUri, pieceUri);

  // Foreign tenant product returns null
  assert.strictEqual(await manager.resolveOfflineImage(foreignProduct, 991), null);
});

test('MediaCacheManager enforces LRU eviction under maxBytes budget and wipes on clearTenantCache', async () => {
  const storage = new MemoryMediaCacheStorageAdapter();
  const manager = new MediaCacheManager(7, {
    storage,
    maxBytes: 1500, // holds at most two 600-byte entries
    fetchFn: async () =>
      ({
        ok: true,
        status: 200,
        headers: { get: () => 'image/webp' },
        arrayBuffer: async () => new Uint8Array(600).buffer,
      }) as unknown as Response,
  });

  await manager.cacheImageBytes(1, 11, '/img/1', new Uint8Array(600));
  await manager.cacheImageBytes(2, 22, '/img/2', new Uint8Array(600));

  // Access entry 1 so entry 2 becomes least recently used
  const hit1 = await manager.getCachedUri(1, 11);
  assert.ok(hit1);

  // Insert entry 3 -> triggers eviction of entry 2
  const { evicted } = await manager.cacheImageBytes(3, 33, '/img/3', new Uint8Array(600));
  assert.strictEqual(evicted, 1);
  assert.strictEqual(await manager.getCachedUri(2, 22), null);
  assert.ok(await manager.getCachedUri(1, 11));
  assert.ok(await manager.getCachedUri(3, 33));

  const removed = await manager.clearTenantCache(7);
  assert.strictEqual(removed, 2);
  assert.strictEqual(manager.getStats().entryCount, 0);
  assert.strictEqual(manager.getStats().totalBytes, 0);
});
