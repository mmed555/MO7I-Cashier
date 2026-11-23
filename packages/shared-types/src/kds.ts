export type KitchenOrderStatus = 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';
export type KitchenItemStatus = 'pending' | 'preparing' | 'ready' | 'cancelled';
export type KitchenOrderPriority = 'normal' | 'urgent' | 'vip';
export type KitchenOrderType = 'dine_in' | 'takeaway' | 'delivery';
export type KitchenWaitStatus = 'normal' | 'warning' | 'delayed' | 'completed';

export interface KitchenOrderItem {
  id: number;
  kitchen_order_id: number;
  product_id?: number | null;
  item_name: string;
  quantity: number | string;
  station: string;
  modifiers?: string[] | null;
  notes?: string | null;
  status: KitchenItemStatus;
  ready_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface KitchenOrder {
  id: number;
  tenant_id?: number | null;
  invoice_id?: number | null;
  order_number: string;
  order_type: KitchenOrderType;
  table_number?: string | null;
  guest_count: number;
  waiter_name?: string | null;
  cashier_name?: string | null;
  status: KitchenOrderStatus;
  priority: KitchenOrderPriority;
  station: string;
  target_prep_minutes: number;
  started_at?: string | null;
  ready_at?: string | null;
  served_at?: string | null;
  notes?: string | null;
  elapsed_minutes: number;
  wait_status: KitchenWaitStatus;
  items: KitchenOrderItem[];
  created_at: string;
  updated_at: string;
}

export interface KdsStats {
  active_orders_count: number;
  pending_count: number;
  preparing_count: number;
  ready_count: number;
  delayed_count: number;
  avg_prep_minutes: number;
  completed_today_count: number;
}
