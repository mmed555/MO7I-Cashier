import {
  MediaCacheManager,
  SyncClient,
  SyncQueueManager,
  type MediaCacheManagerOptions,
  type PrefetchMediaResult,
  type SyncClientConfig,
} from '@mo7i/sync-engine';
import type { Product, SalesInvoice, SyncEventPayload } from '@mo7i/shared-types';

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

export type TauriInvoker = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

export interface DesktopPosBridgeOptions {
  deviceFingerprint?: string;
  invoker?: TauriInvoker;
  syncClient?: SyncClient;
  syncConfig?: Omit<SyncClientConfig, 'tenantId' | 'terminalId'>;
  mediaCache?: MediaCacheManager;
  mediaCacheOptions?: MediaCacheManagerOptions;
  onTerminalLocked?: (reason: string) => void;
  onAuthRevoked?: (status: number, code?: string, message?: string) => void;
}

/**
 * Desktop POS Bridge linking hardware, keyboard shortcuts, device identity, and offline sync.
 */
export class DesktopPosBridge {
  private tenantId: number;
  private terminalId: string;
  private syncQueue: SyncQueueManager;
  private mediaCache: MediaCacheManager;
  private shortcutListeners: Set<PosShortcutHandler> = new Set();
  private keydownHandler?: (e: KeyboardEvent) => void;
  private deviceFingerprint?: string;
  private invoker?: TauriInvoker;
  private syncClient?: SyncClient;
  private options?: DesktopPosBridgeOptions;
  private locked = false;
  private lockReason: string | null = null;

  constructor(
    tenantId: number,
    terminalId: string,
    syncQueue?: SyncQueueManager,
    options?: DesktopPosBridgeOptions
  ) {
    this.tenantId = tenantId;
    this.terminalId = terminalId;
    this.syncQueue = syncQueue ?? new SyncQueueManager(tenantId, terminalId);
    this.mediaCache = options?.mediaCache ?? new MediaCacheManager(tenantId, options?.mediaCacheOptions);
    this.options = options;
    this.deviceFingerprint = options?.deviceFingerprint;
    this.invoker = options?.invoker;

    if (options?.syncClient) {
      this.syncClient = options.syncClient;
    } else if (options?.syncConfig) {
      this.createSyncClient(options.syncConfig);
    }
  }

  getDeviceFingerprint(): string | undefined {
    return this.deviceFingerprint;
  }

  setDeviceFingerprint(fingerprint: string): void {
    this.deviceFingerprint = fingerprint;
    this.syncClient?.setDeviceFingerprint(fingerprint);
  }

  /**
   * Resolve hardware device fingerprint via Tauri native command when available.
   */
  async resolveDeviceFingerprint(): Promise<string | undefined> {
    if (this.deviceFingerprint) {
      return this.deviceFingerprint;
    }
    if (!this.invoker) {
      return undefined;
    }

    const result = await this.invoker('get_device_fingerprint');
    if (typeof result === 'string' && result.length > 0) {
      this.setDeviceFingerprint(result);
      return result;
    }
    return undefined;
  }

  isLocked(): boolean {
    return this.locked;
  }

  getLockReason(): string | null {
    return this.lockReason;
  }

  /**
   * Lock terminal session (e.g. KillSwitch or device revocation) and clear local native session state + cached media.
   */
  async lockTerminal(reason = 'KILL_SWITCH_ACTIVE'): Promise<void> {
    this.locked = true;
    this.lockReason = reason;
    this.syncClient?.stopAutoSync();
    this.options?.onTerminalLocked?.(reason);

    if (this.invoker) {
      await this.invoker('lock_terminal_session', { reason });
      await this.invoker('clear_local_session_state');
    }
    await this.mediaCache.clearTenantCache(this.tenantId);
  }

  /**
   * Unlock terminal session after operator/re-auth verification.
   */
  unlockTerminal(): void {
    this.locked = false;
    this.lockReason = null;
  }

  getMediaCache(): MediaCacheManager {
    return this.mediaCache;
  }

  async prefetchProductMedia(products: Product[]): Promise<PrefetchMediaResult> {
    if (this.locked) {
      throw new Error(`Terminal is locked: ${this.lockReason ?? 'LOCKED'}`);
    }
    return this.mediaCache.prefetchCatalogThumbnails(products);
  }

  async resolveOfflineProductImage(product: Product, unitId?: number | null): Promise<string | null> {
    if (this.locked) return null;
    return this.mediaCache.resolveOfflineImage(product, unitId);
  }

  /**
   * Create and wire a SyncClient bound to this bridge's queue, device fingerprint, and lock hooks.
   */
  createSyncClient(config: Omit<SyncClientConfig, 'tenantId' | 'terminalId'>): SyncClient {
    const client = new SyncClient(this.syncQueue, {
      ...config,
      tenantId: this.tenantId,
      terminalId: this.terminalId,
      deviceFingerprint: config.deviceFingerprint ?? this.deviceFingerprint,
      onKillSwitch: (code, message) => {
        const reason = message ? `${code}: ${message}` : code;
        void this.lockTerminal(reason);
        config.onKillSwitch?.(code, message);
      },
      onAuthRevoked: (status, code, message) => {
        if ((code === 'DEVICE_REVOKED' || code === 'KILL_SWITCH_ACTIVE') && !this.locked) {
          const reason = message ? `${code}: ${message}` : code;
          void this.lockTerminal(reason);
        }
        this.options?.onAuthRevoked?.(status, code, message);
        config.onAuthRevoked?.(status, code, message);
      },
    });

    this.syncClient = client;
    return client;
  }

  getSyncClient(): SyncClient | undefined {
    return this.syncClient;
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
   * Clean up keyboard listeners and stop background sync.
   */
  destroy(): void {
    this.syncClient?.stopAutoSync();
    if (typeof window !== 'undefined' && this.keydownHandler) {
      window.removeEventListener('keydown', this.keydownHandler);
    }
  }

  /**
   * Record a completed offline sale through the sync queue.
   * Blocked when terminal is locked (e.g. via KillSwitch).
   */
  async recordOfflineSale(invoice: SalesInvoice): Promise<SyncEventPayload<SalesInvoice>> {
    if (this.locked) {
      throw new Error(`Terminal is locked: ${this.lockReason ?? 'LOCKED'}`);
    }
    return this.syncQueue.enqueue('invoice_created', invoice, invoice.clientUuid);
  }

  /**
   * Access underlying sync queue manager.
   */
  getQueue(): SyncQueueManager {
    return this.syncQueue;
  }
}

