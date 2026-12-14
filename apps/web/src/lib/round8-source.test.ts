import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(SRC, rel), 'utf8');
}

// R8-4: React renders `text {expr} text` as several adjacent DOM text nodes, and tools that read the
// page node by node glue them together ("لماذا تختارالمتجر؟"). One template string means one node.
const SPLIT_TEXT_NODES: Array<{ file: string; forbidden: RegExp; label: string }> = [
  { file: 'app/admin/sales/price-checker/page.tsx', forbidden: /الأسعار \{vatMode/, label: 'price checker VAT line' },
  { file: 'app/(storefront)/about/page.tsx', forbidden: /لماذا تختار \{brandName\}/, label: 'about heading' },
  { file: 'app/(storefront)/checkout/page.tsx', forbidden: /الضريبة \(\{store\?\.vat_rate/, label: 'checkout VAT summary' },
  { file: 'app/admin/employees/page.tsx', forbidden: /<\/span>\{" "\}\s*يمكن حفظ رمز PIN/, label: 'employees PIN note' },
  { file: 'app/admin/delivery/page.tsx', forbidden: /(?<!\$)\{stats\.available_agents\} متاح/, label: 'delivery available agents' },
  { file: 'app/admin/delivery/page.tsx', forbidden: /(?<!\$)\{stats\.on_delivery_agents\} بالطريق/, label: 'delivery on-route agents' },
  { file: 'app/admin/products/barcodes/page.tsx', forbidden: /\(\{formatArNumber\(totalLabelsToPrint\)\} ملصق\)/, label: 'barcodes print button' },
  { file: 'app/admin/products/barcodes/page.tsx', forbidden: /مقاس \{labelSize\} مم/, label: 'barcodes preview size' },
  { file: 'app/admin/products/barcodes/page.tsx', forbidden: /إجمالي \{formatArNumber\(queue\.length\)\} أصناف/, label: 'barcodes queue total' },
];

for (const { file, forbidden, label } of SPLIT_TEXT_NODES) {
  test(`R8-4: ${label} is rendered as a single text node`, () => {
    assert.doesNotMatch(read(file), forbidden);
  });
}

// R8-5: trust page cards must never clip their copy.
for (const page of ['terms', 'privacy', 'return-policy', 'about', 'contact']) {
  const rel = `app/(storefront)/${page}/page.tsx`;
  if (!fs.existsSync(path.join(SRC, rel))) continue;
  test(`R8-5: /${page} does not clip text with truncate, line-clamp or ellipsis`, () => {
    assert.doesNotMatch(read(rel), /\b(truncate|line-clamp-\d|text-ellipsis)\b/);
  });
}

test('R8-5: /terms cards let long Arabic copy wrap and grow', () => {
  const source = read('app/(storefront)/terms/page.tsx');
  assert.match(source, /whitespace-normal/);
  assert.match(source, /break-words/);
  assert.match(source, /min-w-0/);
});

test('R8-6: storefront layout and home seed the provider with the server catalog', () => {
  const layout = read('app/(storefront)/layout.tsx');
  const home = read('app/page.tsx');
  const shell = read('components/storefront/StorefrontShell.tsx');
  const provider = read('components/storefront/StorefrontProvider.tsx');
  assert.match(layout, /fetchInitialStorefrontCatalog/);
  assert.match(layout, /initialCatalog=/);
  assert.match(home, /fetchInitialStorefrontCatalog/);
  assert.match(home, /initialCatalog=/);
  assert.match(shell, /initialCatalog/);
  assert.match(provider, /initialCatalog/);
});

test('R8-11: admin main column cannot be pushed wider than the viewport', () => {
  const layout = read('app/admin/layout.tsx');
  const main = layout.match(/<main className="([^"]*)"/);
  assert.ok(main, 'admin layout must render a <main>');
  assert.match(main[1], /\bmin-w-0\b/);
  assert.match(main[1], /\boverflow-x-hidden\b/);
});

test('R8-11: barcodes grid columns can shrink below their content width', () => {
  const source = read('app/admin/products/barcodes/page.tsx');
  assert.match(source, /className="min-w-0 lg:col-span-4/);
  assert.match(source, /className="min-w-0 lg:col-span-8/);
});

test('R8-2: Z-report printing uses a laid-out iframe, not a 0x0 hidden one', () => {
  const source = read('app/admin/treasury/shift-closing/page.tsx');
  assert.doesNotMatch(source, /visibility\s*=\s*['"]hidden['"]/);
  assert.doesNotMatch(source, /width\s*=\s*['"]0['"]/);
  assert.match(source, /resolveZReportStatusLabel/);
});

test('R8-3: shift closing button uses the zero-count confirmation gate', () => {
  const source = read('app/admin/treasury/shift-closing/page.tsx');
  assert.match(source, /canSubmitShiftClose/);
  assert.match(source, /zeroCountConfirmed/);
  assert.doesNotMatch(source, /totalActualCash <= 0/);
});

test('R8-9: customer statement page surfaces load errors with a retry', () => {
  const source = read('app/admin/customers/[id]/statement/page.tsx');
  assert.match(source, /loadError/);
  assert.match(source, /إعادة المحاولة/);
});

test('R8 P&L: dashboard renders real expense categories instead of fabricated keys', () => {
  const dashboard = read('app/admin/reports/reports-dashboard.tsx');
  assert.match(dashboard, /expense_categories/);
  assert.doesNotMatch(dashboard, /administrative_expenses|marketing_and_promotions|petty_cash_expenses/);
});
