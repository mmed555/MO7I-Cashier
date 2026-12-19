# Spec: Remaining ERP & Advanced Operations Modules

## Problem Statement

While MUQTAREN Cashier has successfully established its multi-tenant SaaS architecture, cloud database isolation, cross-platform clients (Web, Tauri Desktop, Expo Mobile), offline SQLite sync engine, and baseline POS/Treasury/Customer accounting, merchants and retail operations still lack the end-to-end ERP and advanced workflow modules defined in the system specifications. Specifically, retail stores cannot track inventory across multiple warehouses, manage supplier debts and purchase invoicing, record employee attendance and payroll, dispatch delivery couriers with cash custody, automate customer marketing and invoice dispatch via WhatsApp, monitor kitchen order preparation (KDS), service device maintenance with warranty validation, sell electronic top-ups, enforce action-level permissions with supervisor PIN overrides, or leverage AI-driven demand forecasting and automated operations. Without these remaining modules, merchants must rely on disconnected external tools, leading to inventory discrepancies, financial blind spots, and operational friction.

## Solution

Complete the remaining 12 operational modules across the unified Turborepo monorepo (`apps/backend`, `apps/web`, `apps/desktop`, `apps/mobile`, `packages/shared-types`, `packages/api-client`), structured as clean, domain-driven services honoring multi-tenant row isolation (`TenantScope`), the offline event queue (`SyncQueue`), and reactive interfaces:

1. **Multi-Warehouse & Inventory Control**: Real-time stock tracking across multiple warehouses, stock in/out vouchers, inter-warehouse transfer requests with approval workflow, physical inventory count/audits with variance resolution, waste/damaged goods tracking, and reorder point alerts.
2. **Suppliers & Purchasing Management**: Supplier directory, credit/debit balances, purchase invoice entry with automatic barcode auto-add, landed cost shipping distribution, margin protection warnings on cost increases, batch and expiry date tracking, purchase returns, and supplier B2B orders.
3. **Employees, Attendance & Payroll (HR)**: Employee directory, quick PIN POS access, shift scheduling, clock-in/out attendance tracking, salary advances, monthly payroll generation with automatic deductions, and employee ledger statements.
4. **Delivery Agents & Courier Logistics**: Courier dispatch assignment, courier mobile interface, cash-on-delivery (COD) custody, commission calculation, and end-of-shift cash drawer settlement.
5. **Promotions, Pricing, Quotations & Loyalty**: BOGO and bundle offers, volume discounts, coupon redemption at POS checkout, points-based customer loyalty earn/burn, and formal price quotations convertible to sales invoices.
6. **Maintenance & Warranty Tracking**: Device repair intake tickets, serial number tracking, technician assignment, spare parts deduction from inventory, status notifications, and warranty policy enforcement.
7. **Kitchen Display System (KDS)**: Real-time order preparation station screen with websocket/SSE live updates, stage tracking (Pending, Preparing, Ready, Served), timer thresholds with visual alert colors, and sound alerts.
8. **Digital Services & Electronic Wallets**: Airtime vouchers, utility bill payments, digital card sales, operator balance reconciliation, and commission accounting.
9. **WhatsApp Automation & Customer Engagement**: Hybrid WhatsApp gateway integration (Baileys / Evolution API), automatic invoice/receipt PDF dispatch, debt collection reminders, marketing broadcasts with customer segmentation, and interactive message templates.
10. **Advanced RBAC & Action-Level Permissions**: Granular permissions per page action (view cost, give discount, price override, void sale, manual drawer kick), predefined role templates, and supervisor modal PIN override.
11. **Comprehensive Reporting & Analytics Engine**: 10 dedicated report suites (Sales, Purchases, Inventory, Treasuries, Customers, Suppliers, Employees, Couriers, Offers, and Fast Aggregation Engine) with PDF and Excel export.
12. **Nova AI Assistant & Operational Automation**: Natural language chat interface embedded in POS/ERP, voice command shortcuts, inventory demand forecasting, anomaly alerts, automated reordering suggestions, and camera/OCR barcode and receipt scanning.

---

## User Stories

### 1. Multi-Warehouse & Inventory Control
1. As a warehouse manager, I want to define multiple warehouse locations (Main, Showroom, Cold Storage), so that I can isolate stock physically and assign dedicated warehouse keepers.
2. As a store supervisor, I want to create stock transfer requests between branches or warehouses, so that stock movements are systematically tracked and require destination receipt approval before balances shift.
3. As an inventory auditor, I want to initiate blind and guided inventory stock counts, so that I can compare physical items against system quantities and record variance adjustments.
4. As a store owner, I want damaged or expired stock to be logged with photos and disposal reasons, so that wastage expenses are booked against inventory loss accounts.
5. As an inventory manager, I want automated shortage alerts when stock levels fall below reorder thresholds, so that critical products are never out of stock.

### 2. Suppliers & Purchasing Management
6. As a purchasing manager, I want to register supplier profiles with credit/debit opening balances, contact info, and tax records, so that I maintain accurate accounts payable.
7. As an inventory clerk, I want to record purchase invoices with barcode scanner auto-add and unit conversions (carton, pack, piece), so that warehouse stock increments instantly.
8. As a store manager, I want the system to alert me when a purchase price increases and calculate the decreased profit margin, so that I can update consumer retail prices on the spot.
9. As a purchasing manager, I want to record batch numbers and expiration dates during purchase invoice entry, so that food items and medicines can be tracked and rotated (FIFO).
10. As an accountant, I want shipping and transport costs to be distributed across purchase line items (landed cost), so that unit cost reflect true expenses.
11. As a purchasing clerk, I want to record purchase return invoices to suppliers with stock decrement and supplier credit balance adjustment, so that returned goods are properly accounted for.
12. As an accountant, I want to disburse supplier payments from specified cash drawers or bank accounts with instant receipt printing and WhatsApp voucher dispatch, so that liabilities decrease accurately.

### 3. Employees, Attendance & Payroll
13. As an HR supervisor, I want to manage employee records with salary structures, assigned roles, and quick PIN codes, so that employees can quickly authenticate at POS terminals.
14. As a store manager, I want employees to log daily attendance (clock-in and clock-out) with shift tracking, so that hours worked and late penalties are calculated automatically.
15. As an accountant, I want to disburse employee salary advances (سلف) with drawer deduction and automatic ledger booking, so that advances are automatically deducted from monthly payrolls.
16. As an accountant, I want to generate monthly payroll sheets reflecting base salary, overtime, deductions, and advances, so that salary payments can be reviewed, approved, and disbursed.
17. As an employee, I want to view my personal account statement showing salary credits, advances taken, and net payouts, so that pay calculations remain transparent.

### 4. Delivery Agents & Courier Logistics
18. As a dispatcher, I want to assign pending delivery sales invoices to specific delivery couriers, so that orders move to "Out for Delivery" with route tracking.
19. As a delivery driver, I want a simplified mobile view listing my assigned orders, customer addresses, phone numbers, and cash-on-delivery amounts, so that I can confirm delivery and collect payments.
20. As a cashier, I want to settle courier shifts by receiving collected cash into the POS drawer, recording delivery commissions, and closing out the courier's financial custody.

### 5. Promotions, Pricing, Quotations & Loyalty
21. As a marketing manager, I want to create promotional rules (BOGO, percentage discounts, category bundles) with valid date ranges, so that the POS automatically applies them during checkout.
22. As a cashier, I want to apply discount coupons entered by customers, so that the total invoice amount is discounted according to single-use or multi-use coupon rules.
23. As a customer, I want to earn loyalty points on every purchase and redeem points for cash discounts at checkout, so that I am rewarded for recurring visits.
24. As a sales executive, I want to generate formal price quotations (عروض أسعار) for B2B clients and convert approved quotations directly into sales invoices with a single click.

### 6. Maintenance & Warranty Tracking
25. As a maintenance receptionist, I want to create repair tickets recording customer device details, serial numbers, reported defects, and received accessories, so that devices are securely received.
26. As a technician, I want to log repair findings, record spare parts consumed from inventory, and update ticket progress (Received, Under Inspection, Repaired, Delivered), so that inventory and labor costs are calculated.
27. As a store manager, I want to verify product warranty status by serial number or purchase invoice date, so that valid claims receive free repair while expired claims are billed.

### 7. Kitchen Display System (KDS)
28. As a kitchen chef, I want an interactive touch-screen monitor displaying incoming food and drink preparation orders in real time, so that kitchen staff know what to prepare immediately.
29. As a kitchen chef, I want prep orders to be color-coded based on wait time (green for fresh, yellow for nearing limit, red for overdue) with audible chime notifications, so that orders are prepared promptly.
30. As a prep station operator, I want to tap items to mark them "In Preparation" and "Ready", so that dispatchers and cashiers receive real-time readiness status.

### 8. Digital Services & Electronic Wallets
31. As a cashier, I want to sell mobile recharge cards, top-up mobile lines, and process utility bill payments directly from the POS interface, so that the store offers full digital services.
32. As an accountant, I want to maintain digital provider balances and track commission margins earned on each transaction, so that digital profit is isolated from physical retail margin.

### 9. WhatsApp Automation & Customer Engagement
33. As a merchant, I want to connect my WhatsApp business account via QR code (Baileys/Evolution engine), so that the system can send automated messages directly from my store's number.
34. As a customer, I want to receive an electronic PDF receipt of my purchases on WhatsApp immediately after POS checkout, so that I have a paperless digital invoice.
35. As an accountant, I want automated payment reminder messages sent to overdue debt customers and installment payers with invoice links, so that collection rates increase.
36. As a marketing manager, I want to dispatch targeted promotional broadcasts on WhatsApp to customer segments (e.g., VIP customers, inactive customers) without getting banned, so that marketing ROI improves.

### 10. Advanced RBAC & Action-Level Permissions
37. As an administrator, I want to define granular permission matrices for roles, controlling specific actions (view profit margin, override sale price, void invoice, manual cash drawer opening), so that unauthorized actions are blocked.
38. As a cashier attempting a restricted action (such as voiding an existing line item), I want a supervisor PIN prompt to appear, so that a supervisor can authorize the action immediately without switching logins.
39. As a security auditor, I want all supervisor overrides, manual drawer openings, and voided invoices logged in an audit trail with timestamp and supervisor ID, so that shrinkage and theft are prevented.

### 11. Comprehensive Reporting & Analytics Engine
40. As a store owner, I want a comprehensive Profit & Loss (P&L) report comparing net sales against cost of goods sold (COGS), operating expenses, and wastage, so that I know my net margins.
41. As an inventory manager, I want an ABC inventory analysis report showing fast-moving vs slow-moving/stagnant products, so that capital is not tied up in dead stock.
42. As a general manager, I want to export any report to Excel or PDF with custom date ranges, branch filters, and grouping, so that external audits and accounting reviews are streamlined.

### 12. Nova AI Assistant & Operational Automation
43. As a store manager, I want to converse with Nova AI in Arabic or English ("ما هي أكثر 5 أصناف مبيعاً هذا الأسبوع؟"), so that I get instant actionable business insights without manually generating complex reports.
44. As a cashier, I want to dictate voice commands to the POS ("أضف 2 كرتونة لبن جهينة جهينة كامل الدسم"), so that checkout speed increases during rush hours.
45. As an inventory planner, I want Nova AI to predict stock depletion dates and generate automated purchase orders before critical items run out, so that replenishment is automated.
46. As a store accountant, I want Nova AI to scan supplier paper invoices via camera/OCR and populate purchase invoice drafts automatically, so that manual data entry errors are eliminated.

---

## Implementation Decisions

### Modules Built and Modified

- **`apps/backend` (Laravel 11 REST API)**:
  - `WarehouseController`, `StockTransferController`, `StockAuditController`, `DamagedGoodsController`: Full warehouse lifecycle.
  - `SupplierController`, `PurchaseInvoiceController`, `PurchaseReturnController`, `SupplierPaymentController`: Supply chain and accounts payable.
  - `EmployeeController`, `AttendanceController`, `PayrollController`, `EmployeeAdvanceController`: Workforce management.
  - `DeliveryAgentController`, `DeliveryDispatchController`, `CourierSettlementController`: Logistics and COD management.
  - `PromotionController`, `CouponController`, `LoyaltyPointController`, `PriceQuotationController`: Pricing and discounts.
  - `MaintenanceTicketController`, `WarrantyController`: Device repair and serial inspection.
  - `KdsController` (with Pusher / WebSocket / Server-Sent Events broadcasting): Kitchen display system.
  - `DigitalServiceController`, `DigitalWalletController`: Telecom and bill payments.
  - `WhatsAppController` (Baileys/Evolution API webhook & worker integration): Automated messaging.
  - `RbacController` & `ActionPermissionMiddleware`: Fine-grained permission checks and supervisor PIN validation.
  - `ReportEngineController`: Optimized SQL aggregation queries for the 10 domain report categories.
  - `NovaAiController`: Integration with LLM reasoning, voice processing endpoints, and OCR document parsing.

- **`apps/web` (Next.js 16 Web & ERP Dashboards)**:
  - New route groups under `src/app/admin/`:
    - `/admin/inventory/warehouses`, `/admin/inventory/transfers`, `/admin/inventory/audits`, `/admin/inventory/waste`
    - `/admin/purchases/invoices`, `/admin/purchases/invoices/new`, `/admin/purchases/returns`, `/admin/purchases/b2b`
    - `/admin/suppliers`, `/admin/suppliers/[id]`, `/admin/suppliers/payments`
    - `/admin/employees`, `/admin/employees/attendance`, `/admin/employees/payroll`, `/admin/employees/advances`
    - `/admin/delivery/agents`, `/admin/delivery/orders`, `/admin/delivery/settlements`
    - `/admin/promotions`, `/admin/coupons`, `/admin/loyalty`, `/admin/quotations`
    - `/admin/maintenance`, `/admin/maintenance/[id]`, `/admin/maintenance/new`
    - `/admin/kds` (Interactive real-time order board for kitchen staff)
    - `/admin/digital-services`
    - `/admin/whatsapp/settings`, `/admin/whatsapp/campaigns`, `/admin/whatsapp/templates`, `/admin/whatsapp/logs`
    - `/admin/settings/roles`, `/admin/settings/permissions`, `/admin/settings/shortcuts`
    - `/admin/reports/sales`, `/admin/reports/inventory`, `/admin/reports/financial`, `/admin/reports/suppliers`, `/admin/reports/employees`, `/admin/reports/pnl`
  - Integrated Nova AI assistant drawer and voice modal accessible across all admin views.

- **`apps/desktop` (Tauri v2 POS)**:
  - Offline cache extensions for local warehouse selection, coupon validation, customer loyalty point deduction, and supervisor PIN prompt.
  - KDS touch view support for kitchen terminals.

- **`apps/mobile` (Expo React Native)**:
  - Dedicated **Courier Mode**: Order list, GPS directions, cash collection confirmation, digital signature capture.
  - Dedicated **KDS Mode**: Tablet view for food preparation lines.
  - Dedicated **Manager Mode**: Mobile dashboard metrics and Nova AI voice queries.

- **`packages/shared-types` & `packages/api-client`**:
  - Full TypeScript interfaces and validation schemas for all entities (Warehouses, Suppliers, Purchases, Employees, Couriers, Promotions, Maintenance, KDS, WhatsApp, Reports, AI).

### Database Schema Changes

All tables strictly enforce row-level isolation with `tenant_id` and indexed foreign keys:
- `warehouses`: `id`, `tenant_id`, `code`, `name`, `keeper_id`, `branch_id`, `status`, `timestamps`
- `warehouse_inventory`: `id`, `tenant_id`, `warehouse_id`, `product_id`, `quantity`, `reserved_quantity`, `location_bin`
- `stock_transactions`: `id`, `tenant_id`, `warehouse_id`, `product_id`, `type` (in/out/adjust), `quantity`, `reference_type`, `reference_id`
- `warehouse_transfers`: `id`, `tenant_id`, `from_warehouse_id`, `to_warehouse_id`, `status` (pending/approved/received/rejected), `created_by`, `approved_by`
- `stock_audits`: `id`, `tenant_id`, `warehouse_id`, `status`, `counted_items`, `adjustments_total`
- `damaged_goods`: `id`, `tenant_id`, `warehouse_id`, `product_id`, `quantity`, `reason`, `cost_value`, `disposal_status`
- `suppliers`: `id`, `tenant_id`, `code`, `name`, `phone`, `address`, `tax_number`, `opening_balance`, `current_balance`
- `supplier_payments`: `id`, `tenant_id`, `supplier_id`, `safe_id`, `amount`, `payment_method`, `reference_number`
- `purchase_invoices`: `id`, `tenant_id`, `invoice_number`, `supplier_id`, `warehouse_id`, `safe_id`, `subtotal`, `discount_amount`, `shipping_cost`, `total_amount`, `paid_amount`, `payment_status`
- `purchase_invoice_items`: `id`, `purchase_invoice_id`, `product_id`, `unit_name`, `unit_factor`, `quantity`, `unit_price`, `batch_number`, `expiry_date`, `landed_cost`
- `purchase_returns`: `id`, `tenant_id`, `return_number`, `purchase_invoice_id`, `supplier_id`, `total_amount`, `refund_status`
- `employees`: `id`, `tenant_id`, `code`, `name`, `username`, `phone`, `national_id`, `hire_date`, `base_salary`, `role_id`, `pin_code_hash`, `status`
- `attendance_logs`: `id`, `tenant_id`, `employee_id`, `date`, `clock_in`, `clock_out`, `work_hours`, `late_minutes`, `status`
- `employee_advances`: `id`, `tenant_id`, `employee_id`, `safe_id`, `amount`, `deduction_month`, `status`
- `payroll_records`: `id`, `tenant_id`, `employee_id`, `month`, `year`, `base_salary`, `allowances`, `deductions`, `advances_deducted`, `net_salary`, `payment_status`
- `delivery_agents`: `id`, `tenant_id`, `name`, `phone`, `vehicle_type`, `commission_rate`, `status`
- `delivery_orders`: `id`, `tenant_id`, `sales_invoice_id`, `delivery_agent_id`, `status` (assigned/on_way/delivered/cancelled), `delivery_fee`, `cod_collected`
- `promotions`: `id`, `tenant_id`, `title`, `type` (percentage/fixed/bogo/bundle), `rules_payload`, `start_date`, `end_date`, `is_active`
- `coupons`: `id`, `tenant_id`, `code`, `discount_type`, `discount_value`, `min_spend`, `max_discount`, `usage_limit`, `times_used`, `expires_at`
- `loyalty_points`: `id`, `tenant_id`, `customer_id`, `sales_invoice_id`, `points_earned`, `points_redeemed`, `balance`
- `price_quotations`: `id`, `tenant_id`, `quote_number`, `customer_id`, `subtotal`, `discount`, `tax`, `total_amount`, `status` (draft/sent/accepted/converted)
- `maintenance_tickets`: `id`, `tenant_id`, `ticket_number`, `customer_id`, `device_brand`, `device_model`, `serial_number`, `defect_description`, `technician_id`, `cost_estimate`, `status`
- `kds_order_tickets`: `id`, `tenant_id`, `sales_invoice_id`, `station_id`, `status` (pending/preparing/ready/served), `started_at`, `completed_at`
- `digital_services`: `id`, `tenant_id`, `service_code`, `provider_name`, `category`, `commission_rate`, `is_active`
- `digital_wallets`: `id`, `tenant_id`, `service_id`, `balance`, `last_reconciled_at`
- `whatsapp_instances`: `id`, `tenant_id`, `session_name`, `phone_number`, `status` (connected/disconnected), `auth_qr`
- `whatsapp_logs`: `id`, `tenant_id`, `recipient`, `template_name`, `status`, `message_payload`, `sent_at`
- `action_permissions`: `id`, `role_id`, `page_identifier`, `action_code`, `is_allowed`
- `supervisor_override_logs`: `id`, `tenant_id`, `supervisor_id`, `cashier_id`, `action_code`, `reason`, `created_at`
- `nova_ai_logs`: `id`, `tenant_id`, `user_id`, `prompt`, `response_summary`, `actions_triggered`

---

## Testing Decisions

- **Testing Seam**: The highest-level architectural seam is the unified HTTP/REST API boundary, Eloquent `TenantScope` enforcement, and domain event hooks.
- **Multi-Tenant Security Gate**: Every new controller endpoint must assert strict tenant isolation: attempting to view or modify an entity belonging to another `tenant_id` must return `403 Forbidden` or `404 Not Found`.
- **Atomic Double-Entry Bookkeeping**: Tests must assert that purchase payments, supplier disbursements, employee advances, and delivery settlements consistently update both source safes and general ledger accounts without fractional cent divergence.
- **Inventory Balance Integrity**: Tests must assert that stock quantity increments atomically upon purchase receipt, decrements on sale or transfer out, and reconciles properly upon inventory audit approvals.
- **End-to-End Client Behavior**: Next.js route rendering and interactive forms must validate required fields, responsive touch layouts, and real-time calculation of totals and taxes.

---

## Out of Scope

- Multi-warehouse automatic robotic picking or automated conveyor routing.
- Direct hardware integration with proprietary biometric fingerprint timeclocks (standard web/PIN/barcode clock-in is implemented; ZKTeco SDK bridge is out of scope).
- External carrier API integrations (e.g., DHL, FedEx, Aramex API automated label printing); internal fleet courier management is provided.
- Third-party telecom direct core gateway protocols (SMPP/SS7); HTTP aggregators and internal wallet ledger models are used.
- Custom machine learning model training infrastructure (Nova AI connects to foundation LLMs and cloud OCR endpoints).

---

## Further Notes

- Execution will proceed across sequenced tracer-bullet tickets, ensuring each ticket delivers fully working backend endpoints, database migrations, typed DTOs, and frontend UI screens before moving to the next.
