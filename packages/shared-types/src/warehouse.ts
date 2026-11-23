export type WarehouseStatus = 'active' | 'suspended' | 'archived';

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
  notes?: string | null;
  total_stock?: number;
  inventory_count?: number;
  keeper?: {
    id: number;
    name: string;
    email: string;
  } | null;
  created_at?: string;
  updated_at?: string;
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
  warehouse?: Warehouse;
  product?: {
    id: number;
    name: string;
    barcode: string;
    price?: number;
    selling_price?: number;
    purchase_price?: number;
    min_stock_level?: number;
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
  items?: WarehouseTransferItem[];
  creator?: { id: number; name: string } | null;
  approver?: { id: number; name: string } | null;
  receiver?: { id: number; name: string } | null;
  created_at?: string;
  updated_at?: string;
}

export type StockAuditType = 'blind' | 'guided';
export type StockAuditStatus = 'draft' | 'in_progress' | 'completed' | 'cancelled';

export interface StockAuditItem {
  id: number;
  tenant_id?: number;
  stock_audit_id: number;
  product_id: number;
  system_quantity: number;
  counted_quantity: number;
  variance: number;
  notes?: string | null;
  product?: {
    id: number;
    name: string;
    barcode: string;
    price?: number;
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
  status: StockAuditStatus;
  counted_items: number;
  total_variance: number;
  notes?: string | null;
  auditor_id?: number | null;
  completed_at?: string | null;
  warehouse?: Warehouse;
  auditor?: { id: number; name: string } | null;
  items?: StockAuditItem[];
  created_at?: string;
  updated_at?: string;
}

export type DamagedGoodsReason = 'damaged' | 'expired' | 'lost' | 'other';
export type DisposalStatus = 'pending' | 'disposed' | 'repaired' | 'written_off';

export interface DamagedGoods {
  id: number;
  tenant_id?: number;
  tracking_number: string;
  warehouse_id: number;
  product_id: number;
  quantity: number;
  cost_value: number;
  total_cost: number;
  reason: DamagedGoodsReason;
  disposal_status: DisposalStatus;
  notes?: string | null;
  image_url?: string | null;
  recorded_by?: number | null;
  disposed_at?: string | null;
  warehouse?: Warehouse;
  product?: {
    id: number;
    name: string;
    barcode: string;
    price?: number;
    purchase_price?: number;
    unit?: string;
  };
  recorder?: { id: number; name: string } | null;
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
  notes?: string;
  product_ids?: number[];
}

export interface CountedAuditItemInput {
  product_id: number;
  counted_quantity: number;
  notes?: string;
}

export interface UpdateAuditItemsDto {
  items: CountedAuditItemInput[];
}

export interface CreateDamagedGoodsDto {
  warehouse_id: number;
  product_id: number;
  quantity: number;
  cost_value?: number;
  reason: DamagedGoodsReason;
  disposal_status?: DisposalStatus;
  notes?: string;
  image_url?: string;
}
