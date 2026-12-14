export type ReportSuiteType =
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'treasury'
  | 'customers'
  | 'suppliers'
  | 'employees'
  | 'couriers'
  | 'promotions'
  | 'pnl';

export interface ReportFilterParams {
  from_date?: string;
  to_date?: string;
  branch_name?: string;
  warehouse_id?: number | string;
  cashier_id?: number | string;
  supplier_id?: number | string;
  customer_id?: number | string;
  safe_id?: number | string;
  category_id?: number | string;
  payment_method?: string;
  status?: string;
}

// 1. Sales Report
export interface SalesReportData {
  summary: {
    total_invoices_count: number;
    total_gross_sales: number;
    total_discounts: number;
    total_tax: number;
    total_delivery_fees: number;
    total_net_sales: number;
    total_cogs: number;
    total_gross_profit: number;
    gross_profit_margin_percent: number;
    average_invoice_value: number;
  };
  payment_methods_breakdown: Array<{
    method: string;
    count: number;
    total: number;
  }>;
  cashier_performance: Array<{
    cashier_id: number;
    cashier_name: string;
    invoices_count: number;
    total_sales: number;
  }>;
  hourly_trend: Array<{
    hour: number;
    hour_label: string;
    count: number;
    total: number;
  }>;
  top_products: Array<{
    product_id: number;
    product_name: string;
    sku?: string;
    quantity_sold: number;
    revenue: number;
    profit: number;
  }>;
}

// 2. Purchases Report
export interface PurchasesReportData {
  summary: {
    total_purchase_invoices: number;
    total_purchase_amount: number;
    total_paid_amount: number;
    total_remaining_amount: number;
    total_discount_amount: number;
    total_tax_amount: number;
  };
  payment_status_breakdown: Array<{
    status: string;
    count: number;
    total: number;
  }>;
  top_suppliers: Array<{
    supplier_id: number;
    supplier_name: string;
    invoices_count: number;
    total_amount: number;
    total_paid: number;
    total_remaining: number;
  }>;
  recent_invoices: Array<{
    id: number;
    invoice_number: string;
    supplier_name: string;
    invoice_date: string;
    total_amount: number;
    paid_amount: number;
    payment_status: string;
  }>;
}

// 3. Inventory & ABC Velocity Report
export interface InventoryAbcItem {
  product_id: number;
  product_name: string;
  barcode: string | null;
  sku: string | null;
  category_name?: string;
  current_stock: number;
  min_stock_alert: number;
  cost_price: number;
  selling_price: number;
  total_inventory_cost: number;
  total_inventory_retail: number;
  units_sold: number;
  revenue: number;
  cumulative_revenue_percent: number;
  abc_class: 'A' | 'B' | 'C'; // A: 80% revenue, B: 15%, C: 5%
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock';
}

export interface InventoryReportData {
  summary: {
    total_products_count: number;
    total_inventory_cost_value: number;
    total_inventory_retail_value: number;
    potential_profit_value: number;
    low_stock_count: number;
    out_of_stock_count: number;
    class_a_count: number;
    class_b_count: number;
    class_c_count: number;
  };
  warehouse_breakdown: Array<{
    warehouse_id: number;
    warehouse_name: string;
    products_count: number;
    total_quantity: number;
    total_cost_value: number;
  }>;
  items: InventoryAbcItem[];
}

// 4. Treasury Report
export interface TreasuryReportData {
  summary: {
    total_safes_balance: number;
    total_inflows: number;
    total_outflows: number;
    net_cash_flow: number;
    total_expenses: number;
    active_safes_count: number;
  };
  safes_list: Array<{
    id: number;
    code: string;
    name_ar: string;
    type: string;
    current_balance: number;
    branch_name: string;
    status: string;
  }>;
  expenses_by_category: Array<{
    category_id: number | null;
    category_name: string;
    total_amount: number;
    count: number;
  }>;
  cashier_shifts_variances: Array<{
    shift_id: number;
    shift_number: string;
    cashier_name: string;
    closing_balance: number;
    actual_cash_counted: number;
    variance: number;
    status: string;
  }>;
}

// 5. Customers Report
export interface CustomersReportData {
  summary: {
    total_customers_count: number;
    active_customers_count: number;
    total_receivables_balance: number;
    total_credit_limits: number;
    total_loyalty_points_balance: number;
  };
  aging_analysis: {
    current_0_30: number;
    aging_31_60: number;
    aging_61_90: number;
    over_90: number;
  };
  top_debtors: Array<{
    id: number;
    name: string;
    phone: string;
    current_balance: number;
    credit_limit: number;
    last_payment_date?: string;
  }>;
  top_spenders: Array<{
    id: number;
    name: string;
    phone: string;
    invoices_count: number;
    total_spent: number;
    loyalty_points: number;
  }>;
}

// 6. Suppliers Report
export interface SuppliersReportData {
  summary: {
    total_suppliers_count: number;
    active_suppliers_count: number;
    total_payables_balance: number;
    total_purchases_recorded: number;
    total_payments_made: number;
  };
  top_payables: Array<{
    id: number;
    code: string;
    name: string;
    phone: string;
    current_balance: number;
    total_purchases: number;
  }>;
}

// 7. Employees Report
export interface EmployeesReportData {
  summary: {
    total_employees: number;
    active_employees: number;
    total_attendance_days: number;
    total_late_minutes: number;
    total_advances_balance: number;
    total_net_payroll: number;
  };
  attendance_stats: {
    present_count: number;
    absent_count: number;
    late_count: number;
    excused_count: number;
  };
  payroll_breakdown: Array<{
    employee_id: number;
    employee_name: string;
    job_title: string;
    department: string;
    base_salary: number;
    total_allowances: number;
    total_deductions: number;
    net_salary: number;
  }>;
}

// 8. Couriers Report
export interface CouriersReportData {
  summary: {
    total_delivery_orders: number;
    total_cod_collected: number;
    total_delivery_fees: number;
    pending_safe_settlement: number;
    delivery_success_rate: number;
  };
  status_breakdown: Array<{
    status: string;
    count: number;
    percentage: number;
  }>;
  couriers_performance: Array<{
    agent_id: number;
    name: string;
    phone: string;
    orders_assigned: number;
    orders_delivered: number;
    orders_returned: number;
    success_rate: number;
    total_cash_collected: number;
    pending_settlement_balance: number;
  }>;
}

// 9. Promotions & Loyalty Report
export interface PromotionsReportData {
  summary: {
    active_promotions_count: number;
    active_coupons_count: number;
    total_coupons_redeemed: number;
    total_discounts_granted: number;
    loyalty_points_earned: number;
    loyalty_points_redeemed: number;
    quotations_total_count: number;
    quotations_converted_count: number;
    quotations_conversion_rate: number;
  };
  top_applied_promotions: Array<{
    id: number;
    name_ar: string;
    type: string;
    times_applied: number;
    total_discount_amount: number;
  }>;
  top_coupons: Array<{
    id: number;
    code: string;
    discount_type: string;
    discount_value: number;
    usage_count: number;
    total_savings: number;
  }>;
}

// 10. Profit & Loss (P&L) Statement & Fast Engine
export interface PnlStatementData {
  period: {
    from_date: string;
    to_date: string;
    branch_name?: string;
  };
  revenues: {
    gross_sales: number;
    sales_returns: number;
    net_sales: number;
    delivery_revenue: number;
    other_operating_income: number;
    total_revenues: number;
  };
  cogs: {
    opening_inventory: number;
    net_purchases: number;
    closing_inventory: number;
    cogs_amount: number;
  };
  gross_profit: {
    amount: number;
    margin_percent: number;
  };
  operating_expenses: {
    expense_categories: Array<{ category_id: number | null; name: string; amount: number }>;
    general_expenses_total: number;
    salaries_and_payroll: number;
    courier_delivery_costs: number;
    depreciation_and_maintenance: number;
    total_operating_expenses: number;
  };
  operating_income_ebit: {
    amount: number;
    margin_percent: number;
  };
  taxes_and_adjustments: {
    sales_tax_collected: number;
    safe_discrepancies: number;
  };
  net_profit: {
    amount: number;
    margin_percent: number;
  };
  monthly_trend: Array<{
    month: string;
    revenue: number;
    cogs: number;
    expenses: number;
    net_profit: number;
  }>;
}
