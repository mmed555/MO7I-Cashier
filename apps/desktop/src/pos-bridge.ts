import { SyncQueueManager } from '@mo7i/sync-engine';
import type { SalesInvoice, SyncEventPayload } from '@mo7i/shared-types';

export type PosKeyAction =
  | 'NEW_SALE'
  | 'FOCUS_SEARCH'
  | 'QUICK_CASH'
  | 'QUICK_CARD'
  | 'TOGGLE_FULLSCREEN'
  | 'CLEAR_CART';

export interface PosShortcutHandler {
  (action: PosKeyAction): void;
}

/**
 * Desktop POS Bridge linking hardware, keyboard shortcuts, and offline sync.
 */
export class DesktopPosBridge {
  private syncQueue: SyncQueueManager;
  private shortcutListeners: Set<PosShortcutHandler> = new Set();
  private keydownHandler?: (e: KeyboardEvent) => void;

  constructor(tenantId: number, terminalId: string, syncQueue?: SyncQueueManager) {
    this.syncQueue = syncQueue ?? new SyncQueueManager(tenantId, terminalId);
  }

  /**
   * Register a shortcut action listener.
   */
  onShortcut(handler: PosShortcutHandler): () => void {
    this.shortcutListeners.add(handler);
    return () => this.shortcutListeners.delete(handler);
  }

  /**
   * Initialize global keyboard listeners for high-speed cashier operation.
   */
  initKeyboardListeners(): void {
    if (typeof window === 'undefined') return;

    this.keydownHandler = (event: KeyboardEvent) => {
      let action: PosKeyAction | null = null;

      switch (event.key) {
        case 'F1':
          action = 'NEW_SALE';
          break;
        case 'F2':
          action = 'FOCUS_SEARCH';
          break;
        case 'F9':
          action = 'QUICK_CASH';
          break;
        case 'F10':
          action = 'QUICK_CARD';
          break;
        case 'F11':
          action = 'TOGGLE_FULLSCREEN';
          break;
        case 'Escape':
          action = 'CLEAR_CART';
          break;
      }

      if (action) {
        event.preventDefault();
        this.shortcutListeners.forEach((fn) => fn(action!));
      }
    };

    window.addEventListener('keydown', this.keydownHandler);
  }

  /**
   * Clean up keyboard listeners.
   */
  destroy(): void {
    if (typeof window !== 'undefined' && this.keydownHandler) {
      window.removeEventListener('keydown', this.keydownHandler);
    }
  }

  /**
   * Record a completed offline sale through the sync queue.
   */
  async recordOfflineSale(invoice: SalesInvoice): Promise<SyncEventPayload<SalesInvoice>> {
    return this.syncQueue.enqueue('invoice_created', invoice, invoice.clientUuid);
  }

  /**
   * Access underlying sync queue manager.
   */
  getQueue(): SyncQueueManager {
    return this.syncQueue;
  }
}
