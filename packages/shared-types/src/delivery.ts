export type VehicleType = 'motorcycle' | 'car' | 'bicycle' | 'van';

export type DeliveryAgentStatus = 'available' | 'on_delivery' | 'busy' | 'offline';

export type DeliveryOrderStatus = 
  | 'pending'
  | 'dispatched'
  | 'in_transit'
  | 'delivered'
  | 'failed'
  | 'returned'
  | 'cancelled';

export interface DeliveryAgent {
  id: number;
  tenant_id: number;
  employee_id?: number | null;
  name: string;
  phone: string;
  vehicle_type: VehicleType;
  plate_number?: string | null;
  commission_rate: number;
  status: DeliveryAgentStatus;
  current_cash_balance: number;
  notes?: string | null;
  employee?: {
    id: number;
    name: string;
    code?: string;
    phone?: string;
    job_title?: string;
  } | null;
  active_orders_count?: number;
  orders_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CreateDeliveryAgentDto {
  name: string;
  phone: string;
  vehicle_type: VehicleType;
  plate_number?: string;
  employee_id?: number;
  commission_rate?: number;
  status?: DeliveryAgentStatus;
  notes?: string;
}

export interface UpdateDeliveryAgentDto extends Partial<CreateDeliveryAgentDto> {}

export interface DeliveryOrder {
  id: number;
  tenant_id: number;
  delivery_order_number: string;
  invoice_id: number;
  delivery_agent_id?: number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  order_amount: number;
  delivery_fee: number;
  total_to_collect: number;
  cod_collected: number;
  status: DeliveryOrderStatus;
  dispatched_at?: string | null;
  delivered_at?: string | null;
  returned_at?: string | null;
  failure_reason?: string | null;
  notes?: string | null;
  created_by?: number | null;
  agent?: DeliveryAgent | null;
  invoice?: {
    id: number;
    invoice_no: string;
    client_name?: string;
    client_phone?: string;
    total_net: number;
    paid_amount: number;
    remaining_amount: number;
    items?: Array<{
      id: number;
      product_name: string;
      quantity: number;
      unit_price: number;
      total_price: number;
    }>;
  } | null;
  creator?: {
    id: number;
    name: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateDeliveryOrderDto {
  invoice_id: number;
  delivery_agent_id?: number;
  customer_name?: string;
  customer_phone?: string;
  customer_address?: string;
  latitude?: number;
  longitude?: number;
  order_amount?: number;
  delivery_fee?: number;
  total_to_collect?: number;
  notes?: string;
}

export interface UpdateDeliveryOrderDto {
  customer_name?: string;
  customer_phone?: string;
  customer_address?: string;
  latitude?: number;
  longitude?: number;
  order_amount?: number;
  delivery_fee?: number;
  total_to_collect?: number;
  notes?: string;
}

export interface AssignDeliveryOrderDto {
  delivery_agent_id: number;
}

export interface UpdateDeliveryOrderStatusDto {
  status: DeliveryOrderStatus;
  cod_collected?: number;
  failure_reason?: string;
  notes?: string;
}

export interface CourierSettlement {
  id: number;
  tenant_id: number;
  settlement_number: string;
  delivery_agent_id: number;
  safe_id: number;
  amount: number;
  agent_balance_before: number;
  agent_balance_after: number;
  safe_balance_before: number;
  safe_balance_after: number;
  settlement_date: string;
  notes?: string | null;
  received_by?: number | null;
  agent?: DeliveryAgent | null;
  safe?: {
    id: number;
    name_ar?: string;
    name_en?: string;
    current_balance?: number;
  } | null;
  receivedBy?: {
    id: number;
    name: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateCourierSettlementDto {
  delivery_agent_id: number;
  safe_id: number;
  amount: number;
  settlement_date?: string;
  notes?: string;
}

export interface DeliveryStats {
  total_agents: number;
  available_agents: number;
  on_delivery_agents: number;
  busy_agents: number;
  offline_agents: number;
  pending_orders: number;
  dispatched_orders: number;
  in_transit_orders: number;
  delivered_today: number;
  failed_today: number;
  total_cash_in_custody: number;
  total_settled_today: number;
  total_delivery_fees_today: number;
}
