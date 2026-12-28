import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyCartItemUnitPrice,
  buildBarcodeIndex,
  calculatePosDeliveryFee,
  calculateSplitAmounts,
  clearPersistedPosState,
  compareArabicAlphabetical,
  createEmptyDeliveryDetails,
  getPosCartStorageKey,
  isPosQuickPickProduct,
  looksLikeBarcodeQuery,
  lookupBarcodeInIndex,
  normalizeArabicSearchText,
  normalizeHistoryInvoiceType,
  POS_AUTO_PRINT_STORAGE_KEY,
  productHasRegisteredBarcode,
  readPersistedPosState,
  readPosAutoPrintSetting,
  repriceCartItems,
  upsertCartItemFront,
  writePersistedPosState,
  writePosAutoPrintSetting,
  type PosCartItem,
  type PosProduct,
} from "./pos-helpers";
import type { PosProductFamily } from "../components/pos/FamilyVariantPickerDrawer";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.resolve(HERE, "..");

function readWebSrc(rel: string): string {
  return fs.readFileSync(path.join(WEB_SRC, rel), "utf8");
}

const sampleProducts: PosProduct[] = [
  {
    id: 10,
    name: "قهوة عربية مختصة",
    sku: "PRD-0010",
    barcode: "6281000000010",
    sale_price: 45,
    wholesale_price: 38,
    stock: 24,
    unit: "كيس",
    units: [
      {
        id: 101,
        product_id: 10,
        name: "كيس",
        unit_type: "base",
        factor: 1,
        barcode: "6281000000010",
        is_default_sale: true,
        selling_price: 45,
        wholesale_price: 38,
        barcodes: [
          { id: 1, barcode: "6281000000010", is_primary: true },
          { id: 2, barcode: "ALIAS-COF-10", is_primary: false },
        ],
      },
      {
        id: 102,
        product_id: 10,
        name: "كرتون",
        unit_type: "large",
        factor: 12,
        barcode: "6281000000102",
        is_default_sale: false,
        selling_price: 500,
        wholesale_price: 430,
        barcodes: [{ id: 3, barcode: "CTN-COF-12", is_primary: false }],
      },
    ],
  },
  {
    id: 20,
    name: "جبن أبيض طازج",
    sku: "PRD-0020",
    barcode: "0020",
    sale_price: 32,
    wholesale_price: 28,
    stock: 15,
    unit: "كيلو",
    is_scale_item: true,
    units: [],
  },
];

const sampleFamilies: PosProductFamily[] = [
  {
    id: 500,
    name: "تيشيرت قطن",
    axes: [],
    members_count: 1,
    price_min: 75,
    price_max: 75,
    members: [
      {
        id: 501,
        product_family_id: 500,
        name: "تيشيرت قطن - أسود L",
        barcode: "6285000005011",
        sale_price: 75,
        wholesale_price: 60,
        stock_quantity: 8,
        is_active: true,
        units: [
          {
            id: 5011,
            product_id: 501,
            name: "قطعة",
            factor: 1,
            barcode: "6285000005011",
            is_default_sale: true,
            selling_price: 75,
            wholesale_price: 60,
          },
        ],
      },
    ],
  },
];

test("POS O(1) barcode index resolves primary, alias, carton, family member, and scale barcodes", () => {
  const index = buildBarcodeIndex(sampleProducts, sampleFamilies);

  // Alias barcode on base unit
  const aliasHit = lookupBarcodeInIndex("ALIAS-COF-10", index, sampleProducts);
  assert.ok(aliasHit);
  assert.equal(aliasHit.product.id, 10);
  assert.equal(aliasHit.unit.id, 101);
  assert.equal(aliasHit.qty, 1);

  // Carton alias barcode on large unit
  const cartonHit = lookupBarcodeInIndex("CTN-COF-12", index, sampleProducts);
  assert.ok(cartonHit);
  assert.equal(cartonHit.product.id, 10);
  assert.equal(cartonHit.unit.id, 102);
  assert.equal(cartonHit.unit.factor, 12);

  // Family member barcode
  const familyHit = lookupBarcodeInIndex("6285000005011", index, sampleProducts);
  assert.ok(familyHit);
  assert.equal(familyHit.product.id, 501);

  // Scale barcode: prefix 20 + PLU 0020 + 01250 (1.250 kg) + check digits 00
  const scaleHit = lookupBarcodeInIndex("2000200125000", index, sampleProducts);
  assert.ok(scaleHit);
  assert.equal(scaleHit.product.id, 20);
  assert.equal(scaleHit.isScale, true);
  assert.equal(scaleHit.qty, 1.25);

  // Partial name fallback stays disabled unless explicitly allowed
  assert.equal(lookupBarcodeInIndex("قهوة", index, sampleProducts, { allowPartialFallback: false }), null);
  const partialHit = lookupBarcodeInIndex("قهوة", index, sampleProducts, { allowPartialFallback: true });
  assert.ok(partialHit);
  assert.equal(partialHit.product.id, 10);
});

test("repriceCartItems switches cart prices between retail and wholesale accurately", () => {
  const index = buildBarcodeIndex(sampleProducts, sampleFamilies);
  const initialCart: PosCartItem[] = [
    {
      cart_key: "10::101",
      product_id: 10,
      product_unit_id: 101,
      name: "قهوة عربية مختصة",
      barcode: "6281000000010",
      unit_price: 45,
      original_price: 45,
      quantity: 2,
      unit: "كيس",
      conversion_factor: 1,
      discount_amount: 0,
      subtotal: 90,
    },
    {
      cart_key: "10::102",
      product_id: 10,
      product_unit_id: 102,
      name: "قهوة عربية مختصة",
      barcode: "6281000000102",
      unit_price: 500,
      original_price: 500,
      quantity: 1,
      unit: "كرتون",
      conversion_factor: 12,
      discount_amount: 10,
      subtotal: 490,
    },
  ];

  const wholesaleCart = repriceCartItems(initialCart, "wholesale", index.productById);
  assert.equal(wholesaleCart[0].unit_price, 38);
  assert.equal(wholesaleCart[0].subtotal, 76);
  assert.equal(wholesaleCart[1].unit_price, 430);
  assert.equal(wholesaleCart[1].subtotal, 420);

  const retailCart = repriceCartItems(wholesaleCart, "retail", index.productById);
  assert.equal(retailCart[0].unit_price, 45);
  assert.equal(retailCart[0].subtotal, 90);
});

test("calculateSplitAmounts computes paid, remaining, and change accurately", () => {
  const exact = calculateSplitAmounts(150, "50", "100");
  assert.equal(exact.totalPaid, 150);
  assert.equal(exact.remaining, 0);
  assert.equal(exact.change, 0);

  const overpaid = calculateSplitAmounts(150, "100", "75");
  assert.equal(overpaid.totalPaid, 175);
  assert.equal(overpaid.remaining, 0);
  assert.equal(overpaid.change, 25);

  const underpaid = calculateSplitAmounts(150, "40", "50");
  assert.equal(underpaid.totalPaid, 90);
  assert.equal(underpaid.remaining, 60);
  assert.equal(underpaid.change, 0);
});

test("cart persistence scopes keys by tenant/user and expires stale carts", () => {
  const store = new Map<string, string>();
  type GlobalWithWindow = Omit<typeof globalThis, "window"> & {
    window?: {
      localStorage: Storage;
    };
  };
  const globalObj = globalThis as unknown as GlobalWithWindow;
  const prevWindow = globalObj.window;
  globalObj.window = {
    localStorage: {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };

  try {
    const key = getPosCartStorageKey(42, 7);
    assert.equal(key, "mo7i_pos_cart_v1_42_7");

    writePersistedPosState(key, {
      cart: [
        {
          cart_key: "10::101",
          product_id: 10,
          product_unit_id: 101,
          name: "قهوة",
          barcode: "123",
          unit_price: 45,
          original_price: 45,
          quantity: 1,
          unit: "كيس",
          conversion_factor: 1,
          discount_amount: 0,
          subtotal: 45,
        },
      ],
      customerId: 9,
      customerName: "أحمد",
      invoiceType: "wholesale",
      manualDiscount: 5,
      savedAt: Date.now(),
    });

    const loaded = readPersistedPosState(key);
    assert.ok(loaded);
    assert.equal(loaded.cart.length, 1);
    assert.equal(loaded.invoiceType, "wholesale");
    assert.equal(loaded.customerId, 9);

    clearPersistedPosState(key);
    assert.equal(readPersistedPosState(key), null);

    // Expired entry (> 24h) is ignored and removed
    store.set(
      key,
      JSON.stringify({
        cart: [],
        customerId: null,
        customerName: "عميل نقدي",
        invoiceType: "retail",
        manualDiscount: 0,
        savedAt: Date.now() - 25 * 60 * 60 * 1000,
      }),
    );
    assert.equal(readPersistedPosState(key), null);
    assert.equal(store.has(key), false);
  } finally {
    if (prevWindow === undefined) {
      Reflect.deleteProperty(globalObj, "window");
    } else {
      globalObj.window = prevWindow;
    }
  }
});

test("quick-pick products are in-stock items with no registered barcode", () => {
  const gum: PosProduct = {
    id: 90,
    name: "لبان",
    barcode: "",
    sale_price: 2,
    stock: 40,
    units: [{ id: 901, name: "قطعة", factor: 1, barcode: null, selling_price: 2 }],
  };
  const eggs: PosProduct = {
    id: 91,
    name: "بيض",
    barcode: "   ",
    sale_price: 5,
    stock: 0,
    units: [],
  };
  const milk: PosProduct = {
    id: 92,
    name: "حليب",
    barcode: "6221001000011",
    sale_price: 46,
    stock: 10,
    units: [],
  };

  assert.equal(productHasRegisteredBarcode(gum), false);
  assert.equal(isPosQuickPickProduct(gum), true);
  assert.equal(isPosQuickPickProduct(eggs), false);
  assert.equal(isPosQuickPickProduct(milk), false);
});

test("barcode-like scanner queries skip name fallback and newest cart lines stay first", () => {
  assert.equal(looksLikeBarcodeQuery("0000000000000"), true);
  assert.equal(looksLikeBarcodeQuery("لبان"), false);
  assert.equal(looksLikeBarcodeQuery("حليب جهينة"), false);

  const first: PosCartItem = {
    cart_key: "1::a",
    product_id: 1,
    name: "أ",
    barcode: "",
    unit_price: 1,
    original_price: 1,
    quantity: 1,
    unit: "قطعة",
    conversion_factor: 1,
    discount_amount: 0,
    subtotal: 1,
  };
  const second: PosCartItem = { ...first, cart_key: "2::b", product_id: 2, name: "ب" };
  const bumped: PosCartItem = { ...first, quantity: 2, subtotal: 2 };

  const afterSecond = upsertCartItemFront([first], second);
  assert.deepEqual(afterSecond.map((item) => item.cart_key), ["2::b", "1::a"]);
  const afterBump = upsertCartItemFront(afterSecond, bumped);
  assert.deepEqual(afterBump.map((item) => item.cart_key), ["1::a", "2::b"]);
  assert.equal(afterBump[0].quantity, 2);
});

test("manual price override and per-line wholesale survive invoice-type reprice", () => {
  const index = buildBarcodeIndex(sampleProducts, sampleFamilies);
  const cart: PosCartItem[] = [
    {
      cart_key: "10::101",
      product_id: 10,
      product_unit_id: 101,
      name: "قهوة عربية مختصة",
      barcode: "6281000000010",
      unit_price: 45,
      original_price: 45,
      quantity: 1,
      unit: "كيس",
      conversion_factor: 1,
      discount_amount: 0,
      subtotal: 45,
    },
    {
      cart_key: "10::102",
      product_id: 10,
      product_unit_id: 102,
      name: "قهوة عربية مختصة",
      barcode: "6281000000102",
      unit_price: 41,
      original_price: 45,
      quantity: 1,
      unit: "كرتون",
      conversion_factor: 12,
      discount_amount: 0,
      subtotal: 41,
      price_overridden: true,
    },
  ];

  const overridden = applyCartItemUnitPrice(cart[0], 40);
  assert.equal(overridden.unit_price, 40);
  assert.equal(overridden.price_overridden, true);
  assert.equal(overridden.subtotal, 40);

  const wholesaleLine = repriceCartItems(
    [{ ...cart[0], line_price_mode: "wholesale" }, cart[1]],
    "retail",
    index.productById,
  );
  assert.equal(wholesaleLine[0].unit_price, 38);
  assert.equal(wholesaleLine[1].unit_price, 41);
});

test("Arabic search normalization, alphabetical sorting, delivery fee calculation, auto-print preference, and invoice type normalization", () => {
  assert.equal(normalizeArabicSearchText("أَلْبَان وإكسسوارات"), "البان واكسسوارات");
  assert.equal(normalizeArabicSearchText("شركة المراعى — القاهرة"), "شركه المراعي — القاهره");

  const sortedArabic = ["لبان", "أرز بسمتي", "بيض أبيض", "جبن أبيض", "إندومي 10", "إندومي 2"].sort(
    compareArabicAlphabetical,
  );
  assert.deepEqual(sortedArabic, ["أرز بسمتي", "إندومي 2", "إندومي 10", "بيض أبيض", "جبن أبيض", "لبان"]);

  const emptyDelivery = createEmptyDeliveryDetails();
  assert.equal(emptyDelivery.agentId, null);
  assert.equal(emptyDelivery.fee, 0);

  assert.equal(calculatePosDeliveryFee("retail", 25), 0);
  assert.equal(calculatePosDeliveryFee("wholesale", 25), 0);
  assert.equal(calculatePosDeliveryFee("delivery", 25.556), 25.56);
  assert.equal(calculatePosDeliveryFee("delivery", -10), 0);
  assert.equal(calculatePosDeliveryFee("delivery", Number.NaN), 0);

  assert.equal(normalizeHistoryInvoiceType("delivery"), "delivery");
  assert.equal(normalizeHistoryInvoiceType("wholesale"), "wholesale");
  assert.equal(normalizeHistoryInvoiceType("unknown"), "retail");

  const store = new Map<string, string>();
  type GlobalWithWindow = Omit<typeof globalThis, "window"> & {
    window?: {
      localStorage: Storage;
    };
  };
  const globalObj = globalThis as unknown as GlobalWithWindow;
  const prevWindow = globalObj.window;
  globalObj.window = {
    localStorage: {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };

  try {
    // Defaults to disabled when unset
    assert.equal(readPosAutoPrintSetting(), false);
    writePosAutoPrintSetting(true);
    assert.equal(store.get(POS_AUTO_PRINT_STORAGE_KEY), "1");
    assert.equal(readPosAutoPrintSetting(), true);
    writePosAutoPrintSetting(false);
    assert.equal(store.get(POS_AUTO_PRINT_STORAGE_KEY), "0");
    assert.equal(readPosAutoPrintSetting(), false);
  } finally {
    if (prevWindow === undefined) {
      Reflect.deleteProperty(globalObj, "window");
    } else {
      globalObj.window = prevWindow;
    }
  }
});

test("POS UI invariants: zero alert/confirm, all data-tour targets preserved, AdminLayout focus mode, 80mm receipt", () => {
  const posFiles = [
    "app/admin/pos/page.tsx",
    "components/pos/PosTopBar.tsx",
    "components/pos/PosCatalogPanel.tsx",
    "components/pos/PosProductCard.tsx",
    "components/pos/PosFamilyCard.tsx",
    "components/pos/PosCartPanel.tsx",
    "components/pos/PosCartItemRow.tsx",
    "components/pos/PosPaymentModal.tsx",
    "components/pos/PosReceiptModal.tsx",
    "components/pos/PosThermalReceipt.tsx",
    "components/pos/PosModals.tsx",
    "components/pos/PosToastBanner.tsx",
    "components/pos/PosCustomerPicker.tsx",
    "components/pos/PosSearchableSelect.tsx",
    "components/pos/PosQuickCustomerModal.tsx",
    "components/pos/PosPreviousInvoicesModal.tsx",
  ];

  const combined = posFiles.map(readWebSrc).join("\n");

  // No blocking browser alert() or confirm()
  assert.doesNotMatch(combined, /\balert\s*\(/);
  assert.doesNotMatch(combined, /\b(?:window\.)?confirm\s*\(/);

  // Blocking success modal is no longer rendered by the POS checkout page
  const posPageSource = readWebSrc("app/admin/pos/page.tsx");
  assert.doesNotMatch(posPageSource, /<PosReceiptModal\b/);

  // All 6 guided-tour targets remain intact
  for (const tourKey of [
    "pos-search-input",
    "pos-brand-chips",
    "pos-products-grid",
    "pos-cart-panel",
    "pos-hold-btn",
    "pos-checkout-btn",
  ]) {
    assert.match(combined, new RegExp(`data-tour="${tourKey}"`));
  }

  // Enter submit form in payment modal & 80mm print receipt
  const paymentModal = readWebSrc("components/pos/PosPaymentModal.tsx");
  assert.match(paymentModal, /<form\s+onSubmit=/);
  const thermalReceipt = readWebSrc("components/pos/PosThermalReceipt.tsx");
  assert.match(thermalReceipt, /hidden print:block/);
  assert.match(thermalReceipt, /w-\[80mm\]/);

  // AdminLayout POS focus mode
  const adminLayout = readWebSrc("app/admin/layout.tsx");
  assert.match(adminLayout, /isPosPage/);
  assert.match(adminLayout, /!isPosPage\s*&&\s*\(\s*<SaqrFloatingWidget/);
});
