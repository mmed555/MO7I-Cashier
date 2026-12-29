export type WarehouseStatus = 'active' | 'suspended' | 'archived';
export type WarehouseType = 'regular' | 'display' | 'branch';

export interface Warehouse {
  id: number;
  tenant_id?: number;
  code: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  keeper_id?: number | null;
  branch_id?: number | null;
  status: WarehouseStatus;
  warehouse_type?: WarehouseType;
  is_default_display?: boolean;
  notes?: string | null;
  total_stock?: number;
  reserved_stock?: number;
  available_stock?: number;
  total_value?: number;
  low_stock_count?: number;
  inventory_count?: number;
  transfers_count?: number;
  open_transfers_count?: number;
  stock_transactions_count?: number;
  stock_audits_count?: number;
  open_audits_count?: number;
  damaged_goods_count?: number;
  has_history?: boolean;
  keeper?: {
    id: number;
    name: string;
    email?: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface WarehouseSummaryStats {
  total_warehouses: number;
  active_warehouses: number;
  suspended_warehouses: number;
  archived_warehouses: number;
  regular_warehouses: number;
  display_warehouses: number;
  branch_warehouses: number;
  default_display_warehouse: {
    id: number;
    code: string;
    name: string;
  } | null;
  total_stock: number;
  total_reserved: number;
  total_available: number;
  total_value: number;
  display_gap_count: number;
}

export interface DisplayGapSourceWarehouse {
  warehouse_id: number;
  code: string;
  name: string;
  warehouse_type: WarehouseType;
  available_stock: number;
}

export interface DisplayGapAlertItem {
  product: {
    id: number;
    name: string;
    barcode?: string | null;
    unit: string;
    price: number;
    purchase_price: number;
  };
  display_quantity: number;
  display_reserved: number;
  display_available: number;
  source_available: number;
  source_total: number;
  effective_min_stock_level: number;
  effective_reorder_point: number;
  custom_min_stock_level?: number | null;
  custom_reorder_point?: number | null;
  location_bin?: string | null;
  gap_type: 'missing' | 'low' | 'reorder';
  suggested_transfer_qty: number;
  source_warehouses: DisplayGapSourceWarehouse[];
  primary_source_warehouse: DisplayGapSourceWarehouse | null;
}

export interface DisplayGapAlertSummary {
  total_gaps: number;
  missing_count: number;
  low_count: number;
  reorder_count: number;
  total_suggested_units: number;
}

export interface WarehouseInventory {
  id: number;
  tenant_id?: number;
  warehouse_id: number;
  product_id: number;
  quantity: number;
  reserved_quantity: number;
  available_quantity?: number;
  location_bin?: string | null;
  min_stock_level?: number | null;
  reorder_point?: number | null;
  effective_min_stock_level?: number;
  effective_reorder_point?: number;
  stock_status?: 'out' | 'low' | 'reorder' | 'ok';
  stock_value?: number;
  warehouse?: Warehouse;
  product?: {
    id: number;
    name: string;
    barcode: string;
    price?: number;
    selling_price?: number;
    purchase_price?: number;
    min_stock_level?: number;
    reorder_point?: number | null;
    unit?: string;
  };
  created_at?: string;
  updated_at?: string;
}

export type StockTransactionType = 'in' | 'out' | 'adjust';

export interface StockTransaction {
  id: number;
  tenant_id?: number;
  warehouse_id: number;
  product_id: number;
  type: StockTransactionType;
  quantity: number;
  balance_after: number;
  reference_type?: string | null;
  reference_id?: number | null;
  notes?: string | null;
  created_by?: number | null;
  warehouse?: Warehouse;
  product?: {
    id: number;
    name: string;
    barcode: string;
  };
  creator?: {
    id: number;
    name: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export type WarehouseTransferStatus = 'pending' | 'approved' | 'received' | 'rejected';

export interface WarehouseTransferItem {
  id: number;
  tenant_id?: number;
  warehouse_transfer_id: number;
  product_id: number;
  quantity: number;
  received_quantity?: number | null;
  notes?: string | null;
  product?: {
    id: number;
    name: string;
    barcode: string;
    unit?: string;
  };
  created_at?: string;
  updated_at?: string;
}

export interface WarehouseTransfer {
  id: number;
  tenant_id?: number;
  transfer_number: string;
  from_warehouse_id: number;
  to_warehouse_id: number;
  status: WarehouseTransferStatus;
  notes?: string | null;
  created_by?: number | null;
  approved_by?: number | null;
  received_by?: number | null;
  approved_at?: string | null;
  received_at?: string | null;
  fromWarehouse?: Warehouse;
  toWarehouse?: Warehouse;
  from_warehouse?: Warehouse;
  to_warehouse?: Warehouse;
  items?: WarehouseTransferItem[];
  creator?: { id: number; name: string } | null;
  approver?: { id: number; name: string } | null;
  receiver?: { id: number; name: string } | null;
  created_at?: string;
  updated_at?: string;
}

export type StockAuditType = 'blind' | 'guided';
export type StockAuditStatus = 'draft' | 'in_progress' | 'completed' | 'cancelled';
export type StockAuditScope = 'all' | 'category' | 'location_bin' | 'manual' | 'custom';
export type StockAuditUncountedPolicy = 'skip' | 'match_system' | 'zero';
export type StockAuditCountedVia = 'web' | 'mobile_qr' | 'mobile_app';
export type StockAuditMobileSessionStatus = 'active' | 'claimed' | 'submitted' | 'expired' | 'revoked';

export interface StockAuditItem {
  id: number;
  tenant_id?: number;
  stock_audit_id: number;
  product_id: number;
  system_quantity: number | null;
  live_system_quantity?: number | null;
  system_quantity_at_count?: number | null;
  counted_quantity: number | null;
  variance: number | null;
  unit_cost?: number | null;
  variance_value?: number | null;
  location_bin?: string | null;
  has_movement_since_start?: boolean;
  counted_at?: string | null;
  counted_by?: number | null;
  counted_by_name?: string | null;
  counted_via?: StockAuditCountedVia;
  mobile_session_id?: number | null;
  notes?: string | null;
  product?: {
    id: number;
    name: string;
    barcode: string;
    price?: number;
    purchase_price?: number;
    wholesale_price?: number;
    min_stock_level?: number;
    category?: string | null;
    unit?: string;
  };
  created_at?: string;
  updated_at?: string;
}

export interface StockAudit {
  id: number;
  tenant_id?: number;
  audit_number: string;
  warehouse_id: number;
  type: StockAuditType;
  scope?: StockAuditScope;
  scope_value?: string | null;
  status: StockAuditStatus;
  blind_masked?: boolean;
  total_items?: number;
  counted_items: number;
  uncounted_items?: number;
  movement_warning_count?: number;
  active_mobile_sessions_count?: number;
  variance_items_count?: number;
  total_variance: number | null;
  total_shortage_value?: number | null;
  total_surplus_value?: number | null;
  net_variance_value?: number | null;
  uncounted_policy?: StockAuditUncountedPolicy;
  auto_create_waste?: boolean;
  journal_entry_id?: number | null;
  notes?: string | null;
  auditor_id?: number | null;
  approved_by?: number | null;
  cancelled_by?: number | null;
  cancel_reason?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  warehouse?: Warehouse;
  auditor?: { id: number; name: string } | null;
  approver?: { id: number; name: string } | null;
  items?: StockAuditItem[];
  created_at?: string;
  updated_at?: string;
}

export interface StockAuditMobileSession {
  id: number;
  stock_audit_id: number;
  label?: string | null;
  counter_name?: string | null;
  status: StockAuditMobileSessionStatus;
  requires_pin: boolean;
  expires_at: string;
  session_expires_at?: string | null;
  consumed_at?: string | null;
  submitted_at?: string | null;
  revoked_at?: string | null;
  last_activity_at?: string | null;
  counted_updates_count: number;
  creator?: { id: number; name: string } | null;
  revoker?: { id: number; name: string } | null;
  claimed_by_user?: { id: number; name: string } | null;
  created_at?: string;
}

export type DamagedGoodsReason = 'damaged' | 'expired' | 'lost' | 'other';
export type DisposalStatus = 'pending' | 'disposed' | 'repaired' | 'written_off';

export interface DamagedGoods {
  id: number;
  tenant_id?: number;
  tracking_number: string;
  voucher_number?: string | null;
  warehouse_id: number;
  product_id: number;
  product_unit_id?: number | null;
  unit_name?: string | null;
  conversion_factor?: number | string;
  base_quantity?: number | string | null;
  quantity: number;
  cost_value: number;
  total_cost: number;
  reason: DamagedGoodsReason;
  disposal_status: DisposalStatus;
  stock_deducted?: boolean;
  source_audit_id?: number | null;
  journal_entry_id?: number | null;
  notes?: string | null;
  image_url?: string | null;
  recorded_by?: number | null;
  reversed_by?: number | null;
  reversal_reason?: string | null;
  disposed_at?: string | null;
  reversed_at?: string | null;
  warehouse?: Warehouse;
  product?: {
    id: number;
    name: string;
    barcode: string;
    sku?: string | null;
    price?: number;
    purchase_price?: number;
    unit?: string;
  };
  recorder?: { id: number; name: string } | null;
  reverser?: { id: number; name: string } | null;
  source_audit?: { id: number; audit_number: string } | null;
  created_at?: string;
  updated_at?: string;
}

export interface LowStockAlert {
  id: number;
  warehouse: Warehouse;
  product: {
    id: number;
    name: string;
    barcode: string;
    min_stock_level: number;
    unit?: string;
    price?: number;
  };
  current_stock: number;
  reserved_stock: number;
  available_stock: number;
  min_stock_level: number;
  shortage_quantity: number;
  reorder_urgency: 'critical' | 'high' | 'medium';
}

export interface CreateWarehouseDto {
  name: string;
  code?: string;
  address?: string;
  phone?: string;
  keeper_id?: number;
  branch_id?: number;
  status?: WarehouseStatus;
  notes?: string;
}

export interface UpdateWarehouseDto {
  name?: string;
  code?: string;
  address?: string;
  phone?: string;
  keeper_id?: number;
  branch_id?: number;
  status?: WarehouseStatus;
  notes?: string;
}

export interface TransferItemInput {
  product_id: number;
  quantity: number;
  notes?: string;
}

export interface CreateWarehouseTransferDto {
  from_warehouse_id: number;
  to_warehouse_id: number;
  notes?: string;
  items: TransferItemInput[];
}

export interface CreateStockAuditDto {
  warehouse_id: number;
  type?: StockAuditType;
  scope?: StockAuditScope;
  scope_value?: string;
  auto_create_waste?: boolean;
  notes?: string;
  product_ids?: number[];
}

export interface CountedAuditItemInput {
  product_id: number;
  counted_quantity: number | null;
  mode?: 'set' | 'add';
  notes?: string;
}

export interface UpdateAuditItemsDto {
  items: CountedAuditItemInput[];
}

export interface CreateDamagedGoodsDto {
  warehouse_id: number;
  product_id: number;
  product_unit_id?: number | null;
  quantity: number;
  cost_value?: number;
  reason: DamagedGoodsReason;
  disposal_status?: DisposalStatus;
  notes?: string;
  image_url?: string;
}
