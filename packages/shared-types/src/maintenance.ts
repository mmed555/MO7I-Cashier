export type MaintenanceTicketStatus =
  | 'received'
  | 'diagnosing'
  | 'quoted'
  | 'approved'
  | 'in_progress'
  | 'ready_for_pickup'
  | 'delivered'
  | 'unrepairable'
  | 'cancelled';

export type MaintenancePriority = 'low' | 'normal' | 'high' | 'urgent';

export type MaintenanceDeviceType =
  | 'smartphone'
  | 'tablet'
  | 'laptop'
  | 'desktop'
  | 'printer'
  | 'pos_terminal'
  | 'appliance'
  | 'other';

export type MaintenancePaymentStatus = 'unpaid' | 'partial' | 'paid';

export interface MaintenancePartUsed {
  id: number;
  tenant_id: number;
  maintenance_ticket_id: number;
  product_id?: number | null;
  warehouse_id?: number | null;
  part_name: string;
  part_number?: string | null;
  quantity: number;
  unit_cost: number;
  unit_price: number;
  subtotal_cost: number;
  subtotal_price: number;
  is_stock_deducted: boolean;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  product?: {
    id: number;
    name: string;
    barcode?: string;
    price?: number;
  };
  warehouse?: {
    id: number;
    code: string;
    name: string;
  };
}

export interface MaintenanceTicket {
  id: number;
  tenant_id: number;
  ticket_number: string;
  customer_id?: number | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  device_type: MaintenanceDeviceType | string;
  brand: string;
  model: string;
  serial_number?: string | null;
  color?: string | null;
  passcode?: string | null;
  accessories_received?: string[];
  physical_condition_notes?: string | null;
  reported_fault: string;
  diagnosis_notes?: string | null;
  technician_id?: number | null;
  technician_name?: string | null;
  status: MaintenanceTicketStatus;
  priority: MaintenancePriority;
  cost_estimate: number;
  labor_cost: number;
  parts_cost: number;
  total_price: number;
  paid_amount: number;
  payment_status: MaintenancePaymentStatus;
  warranty_duration_days: number;
  warranty_expires_at?: string | null;
  completed_at?: string | null;
  delivered_at?: string | null;
  pickup_signature?: string | null;
  notes?: string | null;
  created_by?: number | null;
  created_at: string;
  updated_at: string;
  customer?: {
    id: number;
    name: string;
    phone_1?: string;
    phone?: string;
  };
  technician?: {
    id: number;
    name: string;
  };
  parts_used?: MaintenancePartUsed[];
  partsUsed?: MaintenancePartUsed[];
}

export interface MaintenanceTicketStats {
  total: number;
  received: number;
  diagnosing: number;
  quoted: number;
  approved: number;
  in_progress: number;
  ready_for_pickup: number;
  delivered: number;
  unrepairable: number;
  cancelled: number;
  total_revenue: number;
}
