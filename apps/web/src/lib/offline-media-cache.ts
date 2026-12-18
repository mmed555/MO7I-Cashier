import { resolveMediaPreviewUrl } from "./resolve-media-url";

const POS_MEDIA_CACHE_NAME = "muqtaren-pos-media-v1";

export interface CacheableProductMedia {
  thumbnail_url?: string | null;
  image_url?: string | null;
  units?: Array<{
    thumbnail_url?: string | null;
    image_url?: string | null;
  }>;
}

/**
 * Differentially warms the browser Cache Storage for product & per-unit thumbnails
 * so POS cards stay visible during brief network interruptions.
 */
export async function warmPosMediaCache(
  products: CacheableProductMedia[],
  maxUrls = 200
): Promise<{ cached: number; skipped: number }> {
  if (typeof window === "undefined" || !("caches" in window)) {
    return { cached: 0, skipped: 0 };
  }

  const urls = new Set<string>();
  for (const product of products) {
    const prodThumb = resolveMediaPreviewUrl(product.thumbnail_url ?? product.image_url);
    if (prodThumb && !prodThumb.startsWith("data:") && !prodThumb.startsWith("blob:")) {
      urls.add(prodThumb);
    }
    for (const unit of product.units ?? []) {
      const unitThumb = resolveMediaPreviewUrl(unit.thumbnail_url ?? unit.image_url);
      if (unitThumb && !unitThumb.startsWith("data:") && !unitThumb.startsWith("blob:")) {
        urls.add(unitThumb);
      }
    }
    if (urls.size >= maxUrls) break;
  }

  if (urls.size === 0) {
    return { cached: 0, skipped: 0 };
  }

  let cached = 0;
  let skipped = 0;

  try {
    const cache = await window.caches.open(POS_MEDIA_CACHE_NAME);
    const list = Array.from(urls).slice(0, maxUrls);

    const concurrency = 4;
    let cursor = 0;
    const worker = async () => {
      while (cursor < list.length) {
        const url = list[cursor];
        cursor += 1;
        try {
          const hit = await cache.match(url);
          if (hit) {
            skipped += 1;
            continue;
          }
          const res = await fetch(url, { cache: "force-cache" });
          if (res.ok) {
            await cache.put(url, res);
            cached += 1;
          }
        } catch {
          // Non-fatal offline/network miss during warm-up
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, () => worker()));
  } catch {
    // Ignore storage quota or private browsing Cache API errors
  }

  return { cached, skipped };
}

export async function clearPosMediaCache(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    await window.caches.delete(POS_MEDIA_CACHE_NAME);
  } catch {
    // ignore
  }
}
