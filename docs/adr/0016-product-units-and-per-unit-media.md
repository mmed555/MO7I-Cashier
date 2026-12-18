# 0016. Product Units and Per-Unit Media Galleries

Each product stores base inventory once (`products.stock_quantity`) while supporting normalized unit tiers in `product_units` (piece, box, carton, etc., with `factor`, `barcode`, `selling_price`, `wholesale_price`, `is_default_sale`, and `show_in_store`) and separate media galleries in `product_images` (`product_unit_id` nullable for general product photos vs per-unit photos, plus `is_primary` and `sort_order`). Client uploads compress images in the browser to WebP (`max 1200px`, thumbnails `<= 320px`) and upload to `POST /api/media/upload`, stored per-tenant and served via `GET /api/media/{path}` without depending on OS symlinks. Unit barcodes resolve first across POS, Price Checker, and Product Search; sales and storefront orders deduct `qty * factor` from base stock while preserving backward compatibility with legacy single-unit products and `products.image_url`.

## Considered Options

1. Store comma-separated or JSON image URLs directly on `products` — rejected; prevents per-unit ordering, primary flags, clean foreign-key cascading, and unit-scoped filtering.
2. Separate stock counters per unit (`stock_cartons`, `stock_pieces`) — rejected; violates single-source-of-truth inventory invariants and causes drift when selling across pack levels.
3. Rely exclusively on `public/storage` symlink — rejected; fragile across worktree/container deployments; `GET /api/media/{path}` serves tenant media directly with path-traversal guards.

## Consequences

- Admin product create/edit/list pages expose general and per-unit drag/drop, clipboard paste, mobile camera capture, and external URL attachment with WebP compression.
- POS, Price Checker, and Storefront switch unit pricing, pack stock (`stock / factor`), and unit-specific photos dynamically; Storefront carts key lines by `product_id + product_unit_id/unit_name`.
- Barcodes center (`/admin/products/barcodes`) prints unit-specific stickers (`queueKey = productId::unitKey`) with pack factor (`× factor`) and pure-TS EAN-13/Code128/QR SVG rendering; `/admin/products/catalog` exports A4 RTL PDF catalogs and WhatsApp trade price lists; `POST /api/products/media/bulk-import` + `/admin/products/bulk-media` bulk-bind ZIP/CSV media by `unit_barcode`, `{sku}__{unit}`, `{sku}`, or `product.barcode` with `dry_run` preview and MIME verification.
- `@mo7i/sync-engine` `MediaCacheManager`, Desktop (`DesktopPosBridge`), Mobile (`MobileAppManager`), and browser Cache Storage (`warmPosMediaCache`) maintain tenant-isolated LRU offline thumbnail caches cleared on KillSwitch lock or tenant switch.
- Existing single-unit API consumers continue working via `products.image_url` and auto-seeded default base unit fallbacks.
