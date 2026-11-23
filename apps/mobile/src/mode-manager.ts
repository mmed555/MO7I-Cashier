import type { AppMode, MobileCartItem, MobileTenantContext, MobileAppState } from './types';
import type { Product, SalesInvoice, SyncEventPayload } from '@mo7i/shared-types';
import { SyncQueueManager } from '@mo7i/sync-engine';

export class MobileAppManager {
  private state: MobileAppState;
  private syncQueue: SyncQueueManager;
  private listeners: Set<(state: MobileAppState) => void> = new Set();

  constructor(tenant: MobileTenantContext, terminalId = 'MOBILE-TERM-01', initialMode: AppMode = 'STOREFRONT', syncQueue?: SyncQueueManager) {
    this.syncQueue = syncQueue ?? new SyncQueueManager(tenant.tenantId, terminalId);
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
   * Switch active tenant context.
   */
  setTenant(tenant: MobileTenantContext): void {
    this.state.tenant = tenant;
    this.state.cart = [];
    this.syncQueue = new SyncQueueManager(tenant.tenantId, this.state.terminalId);
    this.notify();
  }

  /**
   * Add product to current cart.
   */
  addToCart(product: Product, quantity = 1): void {
    const existingIndex = this.state.cart.findIndex((item) => item.product.id === product.id);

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
        quantity,
        unitPrice: product.sellingPrice,
        total: quantity * product.sellingPrice,
      });
    }

    this.notify();
  }

  /**
   * Update item quantity in cart.
   */
  updateCartQuantity(productId: number, quantity: number): void {
    if (quantity <= 0) {
      this.state.cart = this.state.cart.filter((item) => item.product.id !== productId);
    } else {
      const item = this.state.cart.find((i) => i.product.id === productId);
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
   * Checkout in Merchant POS Mode, saving transaction offline into sync queue.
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
        productName: item.product.name,
        barcode: item.product.barcode,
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
}
