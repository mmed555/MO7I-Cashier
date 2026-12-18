import type { Product } from '@mo7i/shared-types';

export interface MediaCacheEntry {
  cacheKey: string;
  tenantId: number;
  productId: number;
  productUnitId: number | null;
  remoteUrl: string;
  localUri: string;
  sizeBytes: number;
  contentType?: string;
  cachedAt: string;
  lastAccessedAt: number;
}

export interface MediaCacheStorageAdapter {
  write(key: string, data: Uint8Array, contentType?: string): Promise<{ localUri: string; sizeBytes: number }>;
  read(localUri: string): Promise<Uint8Array | null>;
  exists(localUri: string): Promise<boolean>;
  remove(localUri: string): Promise<void>;
  clearAll?(): Promise<void>;
}

export class MemoryMediaCacheStorageAdapter implements MediaCacheStorageAdapter {
  private files: Map<string, { data: Uint8Array; contentType?: string }> = new Map();

  async write(key: string, data: Uint8Array, contentType?: string): Promise<{ localUri: string; sizeBytes: number }> {
    const safeKey = encodeURIComponent(key);
    const localUri = `mem://media-cache/${safeKey}`;
    this.files.set(localUri, { data: new Uint8Array(data), contentType });
    return { localUri, sizeBytes: data.byteLength };
  }

  async read(localUri: string): Promise<Uint8Array | null> {
    return this.files.get(localUri)?.data ?? null;
  }

  async exists(localUri: string): Promise<boolean> {
    return this.files.has(localUri);
  }

  async remove(localUri: string): Promise<void> {
    this.files.delete(localUri);
  }

  async clearAll(): Promise<void> {
    this.files.clear();
  }
}

export interface MediaCacheManagerOptions {
  storage?: MediaCacheStorageAdapter;
  maxBytes?: number;
  fetchFn?: typeof fetch;
  baseUrl?: string;
}

export interface PrefetchMediaResult {
  fetched: number;
  skipped: number;
  failed: number;
  evicted: number;
  totalBytes: number;
}

function resolveRemoteUrl(rawUrl: string | null | undefined, baseUrl?: string): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();
  if (/^(https?:|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }
  if (baseUrl) {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${cleanBase}${cleanPath}`;
  }
  return trimmed;
}

export class MediaCacheManager {
  private tenantId: number;
  private storage: MediaCacheStorageAdapter;
  private maxBytes: number;
  private fetchFn: typeof fetch;
  private baseUrl?: string;
  private entries: Map<string, MediaCacheEntry> = new Map();
  private accessTick = 0;

  constructor(tenantId: number, options?: MediaCacheManagerOptions) {
    this.tenantId = tenantId;
    this.storage = options?.storage ?? new MemoryMediaCacheStorageAdapter();
    this.maxBytes = Math.max(1024, options?.maxBytes ?? 50 * 1024 * 1024);
    this.fetchFn = options?.fetchFn ?? fetch;
    this.baseUrl = options?.baseUrl;
  }

  getTenantId(): number {
    return this.tenantId;
  }

  private makeKey(tenantId: number, productId: number, productUnitId: number | null): string {
    return `${tenantId}::${productId}::${productUnitId ?? 'base'}`;
  }

  private nextTick(): number {
    this.accessTick += 1;
    return this.accessTick;
  }

  private getCurrentTotalBytes(): number {
    let total = 0;
    for (const entry of this.entries.values()) {
      total += entry.sizeBytes;
    }
    return total;
  }

  private async evictIfNeeded(protectedKey?: string): Promise<number> {
    let evicted = 0;
    let totalBytes = this.getCurrentTotalBytes();

    if (totalBytes <= this.maxBytes) {
      return 0;
    }

    const candidates = Array.from(this.entries.values())
      .filter((entry) => entry.cacheKey !== protectedKey)
      .sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);

    for (const victim of candidates) {
      if (totalBytes <= this.maxBytes) break;
      await this.storage.remove(victim.localUri);
      this.entries.delete(victim.cacheKey);
      totalBytes -= victim.sizeBytes;
      evicted += 1;
    }

    return evicted;
  }

  /**
   * Cache a single thumbnail/image directly from raw bytes or via fetch.
   */
  async cacheImageBytes(
    productId: number,
    productUnitId: number | null,
    remoteUrl: string,
    bytes: Uint8Array,
    contentType?: string
  ): Promise<{ entry: MediaCacheEntry; evicted: number }> {
    const key = this.makeKey(this.tenantId, productId, productUnitId);
    const existing = this.entries.get(key);
    if (existing) {
      await this.storage.remove(existing.localUri);
      this.entries.delete(key);
    }

    const stored = await this.storage.write(key, bytes, contentType);
    const entry: MediaCacheEntry = {
      cacheKey: key,
      tenantId: this.tenantId,
      productId,
      productUnitId,
      remoteUrl,
      localUri: stored.localUri,
      sizeBytes: stored.sizeBytes,
      contentType,
      cachedAt: new Date().toISOString(),
      lastAccessedAt: this.nextTick(),
    };

    this.entries.set(key, entry);
    const evicted = await this.evictIfNeeded(key);
    return { entry, evicted };
  }

  /**
   * Differentially prefetch product & per-unit thumbnails for offline POS/Mobile availability.
   */
  async prefetchCatalogThumbnails(
    products: Product[],
    options?: { concurrency?: number }
  ): Promise<PrefetchMediaResult> {
    const targets: Array<{ productId: number; productUnitId: number | null; remoteUrl: string }> = [];
    const seenKeys = new Set<string>();

    for (const product of products) {
      if (product.tenantId && product.tenantId !== this.tenantId) {
        continue;
      }

      const productRemote = resolveRemoteUrl(product.thumbnailUrl ?? product.imageUrl, this.baseUrl);
      if (productRemote) {
        const pKey = this.makeKey(this.tenantId, product.id, null);
        if (!seenKeys.has(pKey)) {
          seenKeys.add(pKey);
          targets.push({ productId: product.id, productUnitId: null, remoteUrl: productRemote });
        }
      }

      for (const unit of product.units ?? []) {
        const unitId = unit.id ?? null;
        if (unitId === null) continue;
        const unitRemote = resolveRemoteUrl(
          unit.thumbnail_url ?? unit.image_url ?? unit.image,
          this.baseUrl
        );
        if (!unitRemote) continue;
        const uKey = this.makeKey(this.tenantId, product.id, unitId);
        if (!seenKeys.has(uKey)) {
          seenKeys.add(uKey);
          targets.push({ productId: product.id, productUnitId: unitId, remoteUrl: unitRemote });
        }
      }
    }

    let fetched = 0;
    let skipped = 0;
    let failed = 0;
    let evicted = 0;

    const concurrency = Math.max(1, options?.concurrency ?? 4);
    let cursor = 0;

    const worker = async () => {
      while (cursor < targets.length) {
        const target = targets[cursor];
        cursor += 1;
        const key = this.makeKey(this.tenantId, target.productId, target.productUnitId);
        const existing = this.entries.get(key);

        if (
          existing &&
          existing.remoteUrl === target.remoteUrl &&
          (await this.storage.exists(existing.localUri))
        ) {
          existing.lastAccessedAt = this.nextTick();
          skipped += 1;
          continue;
        }

        try {
          const response = await this.fetchFn(target.remoteUrl);
          if (!response.ok) {
            failed += 1;
            continue;
          }
          const buffer = await response.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          const contentType = response.headers?.get('content-type') ?? undefined;
          const result = await this.cacheImageBytes(
            target.productId,
            target.productUnitId,
            target.remoteUrl,
            bytes,
            contentType
          );
          fetched += 1;
          evicted += result.evicted;
        } catch {
          failed += 1;
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, targets.length || 1) }, () => worker()));

    return {
      fetched,
      skipped,
      failed,
      evicted,
      totalBytes: this.getCurrentTotalBytes(),
    };
  }

  /**
   * Strict cache lookup (returns localUri only if cached locally).
   */
  async getCachedUri(productId: number, unitId?: number | null): Promise<string | null> {
    const unitKey = this.makeKey(this.tenantId, productId, unitId ?? null);
    const unitEntry = this.entries.get(unitKey);
    if (unitEntry && (await this.storage.exists(unitEntry.localUri))) {
      unitEntry.lastAccessedAt = this.nextTick();
      return unitEntry.localUri;
    }

    if (unitId !== undefined && unitId !== null) {
      const baseKey = this.makeKey(this.tenantId, productId, null);
      const baseEntry = this.entries.get(baseKey);
      if (baseEntry && (await this.storage.exists(baseEntry.localUri))) {
        baseEntry.lastAccessedAt = this.nextTick();
        return baseEntry.localUri;
      }
    }

    return null;
  }

  /**
   * Resolve best offline local URI for a product/unit, falling back to remote URL if not yet cached.
   */
  async resolveOfflineImage(product: Product, unitId?: number | null): Promise<string | null> {
    if (product.tenantId && product.tenantId !== this.tenantId) {
      return null;
    }

    const cached = await this.getCachedUri(product.id, unitId);
    if (cached) {
      return cached;
    }

    if (unitId !== undefined && unitId !== null) {
      const unit = (product.units ?? []).find((u) => u.id === unitId);
      const unitRemote = resolveRemoteUrl(
        unit?.thumbnail_url ?? unit?.image_url ?? unit?.image,
        this.baseUrl
      );
      if (unitRemote) return unitRemote;
    }

    return resolveRemoteUrl(product.thumbnailUrl ?? product.imageUrl, this.baseUrl);
  }

  /**
   * Wipe all cached media entries for a tenant (e.g. KillSwitch or tenant logout).
   */
  async clearTenantCache(tenantId = this.tenantId): Promise<number> {
    const urisToRemove: string[] = [];
    for (const [key, entry] of this.entries.entries()) {
      if (entry.tenantId === tenantId) {
        urisToRemove.push(entry.localUri);
        this.entries.delete(key);
      }
    }
    if (urisToRemove.length > 0) {
      await Promise.all(urisToRemove.map((uri) => this.storage.remove(uri)));
    }
    return urisToRemove.length;
  }

  getStats(): { entryCount: number; totalBytes: number; maxBytes: number; tenantId: number } {
    return {
      entryCount: this.entries.size,
      totalBytes: this.getCurrentTotalBytes(),
      maxBytes: this.maxBytes,
      tenantId: this.tenantId,
    };
  }
}
