import type { AppMode, MobileTenantContext, MobileAppState } from './types';
import type { Product, ProductUnitDto, SalesInvoice, SyncEventPayload } from '@mo7i/shared-types';
import {
  MediaCacheManager,
  SyncQueueManager,
  type MediaCacheManagerOptions,
  type PrefetchMediaResult,
} from '@mo7i/sync-engine';

export class MobileAppManager {
  private state: MobileAppState;
  private syncQueue: SyncQueueManager;
  private mediaCache: MediaCacheManager;
  private mediaCacheOptions?: MediaCacheManagerOptions;
  private listeners: Set<(state: MobileAppState) => void> = new Set();

  constructor(
    tenant: MobileTenantContext,
    terminalId = 'MOBILE-TERM-01',
    initialMode: AppMode = 'STOREFRONT',
    syncQueue?: SyncQueueManager,
    mediaCacheOptions?: MediaCacheManagerOptions
  ) {
    this.syncQueue = syncQueue ?? new SyncQueueManager(tenant.tenantId, terminalId);
    this.mediaCacheOptions = mediaCacheOptions;
    this.mediaCache = new MediaCacheManager(tenant.tenantId, mediaCacheOptions);
    this.state = {
      mode: initialMode,
      tenant,
      cart: [],
      terminalId,
    };
  }

  getState(): MobileAppState {
    return { ...this.state, cart: [...this.state.cart] };
  }

  subscribe(listener: (state: MobileAppState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    const currentState = this.getState();
    this.listeners.forEach((fn) => fn(currentState));
  }

  /**
   * Switch between Storefront Mode and Merchant POS Mode.
   */
  setMode(mode: AppMode): void {
    if (this.state.mode !== mode) {
      this.state.mode = mode;
      this.state.cart = []; // clear cart on mode switch
      this.notify();
    }
  }

  /**
   * Switch active tenant context and isolate local media cache & sync queue.
   */
  setTenant(tenant: MobileTenantContext): void {
    void this.mediaCache.clearTenantCache(this.state.tenant.tenantId);
    this.state.tenant = tenant;
    this.state.cart = [];
    this.syncQueue = new SyncQueueManager(tenant.tenantId, this.state.terminalId);
    this.mediaCache = new MediaCacheManager(tenant.tenantId, this.mediaCacheOptions);
    this.notify();
  }

  /**
   * Add product (optionally with specific unit such as carton/piece) to current cart.
   */
  addToCart(product: Product, quantity = 1, unit?: ProductUnitDto): void {
    const unitId = unit?.id ?? null;
    const unitName = unit?.name ?? product.unit;
    const unitPrice = unit ? unit.selling_price : product.sellingPrice;
    const conversionFactor = unit?.factor ?? 1;
    const barcode = unit?.barcode ?? product.barcode;

    const existingIndex = this.state.cart.findIndex(
      (item) =>
        item.product.id === product.id &&
        (item.productUnitId ?? null) === unitId &&
        (item.unitName ?? product.unit) === unitName
    );

    if (existingIndex >= 0) {
      const existing = this.state.cart[existingIndex];
      const newQty = existing.quantity + quantity;
      this.state.cart[existingIndex] = {
        ...existing,
        quantity: newQty,
        total: newQty * existing.unitPrice,
      };
    } else {
      this.state.cart.push({
        product,
        productUnitId: unitId,
        unitName,
        conversionFactor,
        barcode,
        quantity,
        unitPrice,
        total: quantity * unitPrice,
      });
    }

    this.notify();
  }

  /**
   * Update item quantity in cart.
   */
  updateCartQuantity(productId: number, quantity: number, productUnitId?: number | null): void {
    const matchesTarget = (item: MobileAppState['cart'][number]) =>
      item.product.id === productId &&
      (productUnitId === undefined || (item.productUnitId ?? null) === productUnitId);

    if (quantity <= 0) {
      this.state.cart = this.state.cart.filter((item) => !matchesTarget(item));
    } else {
      const item = this.state.cart.find(matchesTarget);
      if (item) {
        item.quantity = quantity;
        item.total = quantity * item.unitPrice;
      }
    }
    this.notify();
  }

  /**
   * Clear current cart.
   */
  clearCart(): void {
    this.state.cart = [];
    this.notify();
  }

  /**
   * Calculate cart financial totals.
   */
  calculateTotals(): { subtotal: number; tax: number; grandTotal: number; itemCount: number } {
    let subtotal = 0;
    let itemCount = 0;

    for (const item of this.state.cart) {
      subtotal += item.total;
      itemCount += item.quantity;
    }

    const tax = Number((subtotal * 0.14).toFixed(2));
    const grandTotal = Number((subtotal + tax).toFixed(2));

    return { subtotal, tax, grandTotal, itemCount };
  }

  /**
   * Checkout in Merchant POS Mode, saving transaction offline into sync queue with unit conversion metadata.
   */
  async checkoutMerchantSale(cashierId: number, shiftId: number, paymentMethod: 'cash' | 'card' = 'cash'): Promise<SyncEventPayload<SalesInvoice>> {
    const { subtotal, tax, grandTotal } = this.calculateTotals();
    const clientUuid = crypto.randomUUID();

    const invoice: SalesInvoice = {
      clientUuid,
      tenantId: this.state.tenant.tenantId,
      invoiceNumber: `MOB-${Date.now().toString().slice(-6)}`,
      cashierId,
      shiftId,
      subtotal,
      discountTotal: 0,
      taxTotal: tax,
      grandTotal,
      paidAmount: grandTotal,
      remainingAmount: 0,
      paymentMethod,
      items: this.state.cart.map((item) => ({
        productId: item.product.id,
        productUnitId: item.productUnitId ?? null,
        unitName: item.unitName ?? item.product.unit,
        conversionFactor: item.conversionFactor ?? 1,
        productName: item.product.name,
        barcode: item.barcode ?? item.product.barcode,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: 0,
        total: item.total,
      })),
      isSynced: false,
      createdAt: new Date().toISOString(),
    };

    const event = await this.syncQueue.enqueue('invoice_created', invoice, clientUuid);
    this.clearCart();
    return event;
  }

  getSyncQueue(): SyncQueueManager {
    return this.syncQueue;
  }

  getMediaCache(): MediaCacheManager {
    return this.mediaCache;
  }

  async prefetchProductMedia(products: Product[]): Promise<PrefetchMediaResult> {
    return this.mediaCache.prefetchCatalogThumbnails(products);
  }

  async resolveOfflineProductImage(product: Product, unitId?: number | null): Promise<string | null> {
    return this.mediaCache.resolveOfflineImage(product, unitId);
  }
}
