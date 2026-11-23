# Remaining ERP & Advanced Operations Modules: Implementation Roadmap

This roadmap breaks down the remaining system specification into **12 discrete, sequenced, tracer-bullet implementation tickets** (Tickets 8 through 19), with clear dependencies, deliverables, and verification criteria.

Parent Specification: [Issue #12: Spec: Remaining ERP & Advanced Operations Modules](https://github.com/mmed555/MO7I-Cashier/issues/12)

---

```mermaid
flowchart TD
    subgraph Wave1["Wave 1: Supply Chain & Workforce Foundation"]
        T8["Ticket 8: Multi-Warehouse & Inventory Control"]
        T10["Ticket 10: Employees, Attendance & Payroll"]
        T12["Ticket 12: Promotions, Coupons & Loyalty"]
        T14["Ticket 14: Kitchen Display System (KDS)"]
        T15["Ticket 15: Digital Services & Utility Top-Ups"]
        T16["Ticket 16: WhatsApp Gateway & Automated Messaging"]
    end

    subgraph Wave2["Wave 2: Downstream Operational Workflows"]
        T9["Ticket 9: Suppliers & Purchasing Management"]
        T11["Ticket 11: Delivery Agents & Courier Logistics"]
        T13["Ticket 13: Maintenance & Warranty Tracking"]
        T17["Ticket 17: Granular RBAC & Supervisor PIN Overrides"]
    end

    subgraph Wave3["Wave 3: Intelligence & Comprehensive Analytics"]
        T18["Ticket 18: Comprehensive Reporting & Fast Analytics Engine"]
        T19["Ticket 19: Nova AI Assistant & Operational Automation"]
    end

    T8 --> T9
    T8 --> T13
    T10 --> T11
    T10 --> T17
    T9 --> T18
    T8 --> T18
    T10 --> T18
    T11 --> T18
    T18 --> T19
```

---

## Detailed Ticket Breakdown

### Ticket 8: Multi-Warehouse Management & Inventory Control Core
- **Blocked by:** None
- **Scope:**
  - Multi-warehouse locations (`warehouses` table) with keeper assignment and branch links.
  - Warehouse stock balances (`warehouse_inventory`), stock in/out vouchers (`stock_transactions`).
  - Inter-warehouse transfers (`warehouse_transfers`) with multi-step approval workflow.
  - Physical stock auditing (`stock_audits`) with blind/guided counts and automatic variance adjustments.
  - Wastage and damaged goods management (`damaged_goods`) with expense ledger booking.
  - Low stock shortage alerts based on minimum reorder levels.
- **Deliverables:**
  - Backend: Migrations, Eloquent models with `TenantScope`, controllers, and API routes.
  - Frontend: `/admin/inventory/warehouses`, `/admin/inventory/transfers`, `/admin/inventory/audits`, `/admin/inventory/waste`.
  - Types: DTOs in `packages/shared-types`.

---

### Ticket 9: Suppliers Directory & Purchasing Management
- **Blocked by:** Ticket 8
- **Scope:**
  - Supplier profiles (`suppliers`), credit/debit balances, contact details, and tax data.
  - Purchase invoices (`purchase_invoices`, `purchase_invoice_items`) with barcode scanner auto-add, unit factor conversions, and landed cost shipping distribution.
  - Margin protection alerts when new cost exceeds previous cost.
  - Batch number and expiration date tracking for perishable goods.
  - Purchase returns (`purchase_returns`) with automatic warehouse decrement.
  - Supplier payment disbursements (`supplier_payments`) deducting from safes and updating supplier ledgers.
- **Deliverables:**
  - Backend: Migrations, Models, `SupplierController`, `PurchaseInvoiceController`, `PurchaseReturnController`, `SupplierPaymentController`.
  - Frontend: `/admin/suppliers`, `/admin/purchases/invoices`, `/admin/purchases/invoices/new`, `/admin/purchases/returns`.

---

### Ticket 10: Employees, Attendance & Payroll (HR)
- **Blocked by:** None
- **Scope:**
  - Employee directory (`employees`), roles, and 4-6 digit quick PIN codes.
  - Attendance tracking (`attendance_logs`) with clock-in/out, work hour aggregation, and late penalties.
  - Employee salary advances (`employee_advances`) with safe deduction and ledger recording.
  - Monthly payroll processing (`payroll_records`) calculating base pay, allowances, deductions, and advance payoffs.
  - Employee statement of account (كشف حساب الموظف).
- **Deliverables:**
  - Backend: Migrations, Models, `EmployeeController`, `AttendanceController`, `PayrollController`, `EmployeeAdvanceController`.
  - Frontend: `/admin/employees`, `/admin/employees/attendance`, `/admin/employees/payroll`, `/admin/employees/advances`.

---

### Ticket 11: Delivery Agents & Courier Logistics
- **Blocked by:** Ticket 10
- **Scope:**
  - Delivery agent profiles (`delivery_agents`) with vehicle types and commission structures.
  - Order dispatch assigning sales invoices to couriers (`delivery_orders`).
  - Courier mobile interface in `apps/mobile` for order checklist, GPS navigation, and customer delivery confirmation.
  - Cash-on-delivery (COD) custody tracking and end-of-day drawer cash settlement (`courier_settlements`).
- **Deliverables:**
  - Backend: Migrations, Models, `DeliveryAgentController`, `DeliveryDispatchController`, `CourierSettlementController`.
  - Frontend & Mobile: `/admin/delivery/agents`, `/admin/delivery/orders`, `/admin/delivery/settlements`, courier screens in Expo mobile app.

---

### Ticket 12: Promotions, Discounts, Quotations & Customer Loyalty
- **Blocked by:** None
- **Scope:**
  - Promotional rules engine (`promotions`): BOGO, bundle discounts, percentage offers with date limits.
  - Discount coupons (`coupons`) with usage limits, minimum order values, and POS validation.
  - Customer loyalty points (`loyalty_points`) earn/burn rules integrated into checkout.
  - Formal price quotations (`price_quotations`) with one-click conversion to sales invoices.
- **Deliverables:**
  - Backend: Migrations, Models, `PromotionController`, `CouponController`, `LoyaltyPointController`, `PriceQuotationController`.
  - Frontend & POS: `/admin/promotions`, `/admin/coupons`, `/admin/loyalty`, `/admin/quotations`, and POS checkout integration.

---

### Ticket 13: Maintenance & Warranty Tracking
- **Blocked by:** Ticket 8
- **Scope:**
  - Device intake tickets (`maintenance_tickets`) recording device model, serial number, defect, and accessories.
  - Technician assignment, repair progress timeline, and spare parts consumption from inventory.
  - Warranty policy checking by serial number and sales invoice lookup.
  - Billing customer for parts and repair labor.
- **Deliverables:**
  - Backend: Migrations, Models, `MaintenanceTicketController`, `WarrantyController`.
  - Frontend: `/admin/maintenance`, `/admin/maintenance/[id]`, `/admin/maintenance/new`.

---

### Ticket 14: Kitchen Display System (KDS)
- **Blocked by:** None
- **Scope:**
  - Real-time kitchen order preparation screen with websocket/SSE live streaming.
  - Progress state tracking: Pending -> Preparing -> Ready -> Served.
  - Wait time thresholds with green, yellow, and red alert indicators.
  - Audio chimes on new incoming orders and touch item fulfillment.
- **Deliverables:**
  - Backend: `KdsController`, real-time event broadcasting.
  - Frontend: Dedicated `/admin/kds` touch UI with dark mode high-contrast display.

---

### Ticket 15: Digital Services, Airtime & Utility Bills
- **Blocked by:** None
- **Scope:**
  - Digital service catalog (`digital_services`): Mobile top-ups, airtime recharge, utility bills, gift cards.
  - Operator balance and wallet management (`digital_wallets`).
  - Fast POS digital top-up modal and commission margin tracking.
- **Deliverables:**
  - Backend: Migrations, Models, `DigitalServiceController`, `DigitalWalletController`.
  - Frontend & POS: `/admin/digital-services` and POS quick panel for top-ups.

---

### Ticket 16: WhatsApp Automation & Customer Engagement
- **Blocked by:** None
- **Scope:**
  - Multi-session WhatsApp engine (Baileys / Evolution API) with QR pairing.
  - Automatic invoice and payment receipt PDF dispatch to customers and suppliers.
  - Automated debt collection and installment payment reminders.
  - Promotional broadcasts with customer tag segmentation and rate limiting.
- **Deliverables:**
  - Backend: Migrations, Models, `WhatsAppController`, queue workers.
  - Frontend: `/admin/whatsapp/settings`, `/admin/whatsapp/campaigns`, `/admin/whatsapp/templates`, `/admin/whatsapp/logs`.

---

### Ticket 17: Granular Action-Level Permissions & Supervisor Overrides (RBAC)
- **Blocked by:** Ticket 10
- **Scope:**
  - Page action definitions (`page_actions_meta`) and granular permissions matrix per role.
  - Restricting specific actions (view cost/profit, change sale price, apply manual discount, void line item, manual drawer opening).
  - Supervisor modal PIN override enabling restricted actions with a single supervisor PIN.
  - Comprehensive security override audit trail.
- **Deliverables:**
  - Backend: `RbacController`, `ActionPermissionMiddleware`, `supervisor_override_logs`.
  - Frontend: `/admin/settings/roles`, `/admin/settings/permissions`, dynamic UI button toggling, and global Supervisor PIN override modal.

---

### Ticket 18: Comprehensive Reports & Analytics Engine
- **Blocked by:** Tickets 8, 9, 10, 11
- **Scope:**
  - 10 domain report suites: Sales, Purchases, Inventory, Treasury, Customers, Suppliers, Employees, Couriers, Promotions, and Fast Reporting Engine.
  - Advanced multi-filter aggregations, Profit & Loss (P&L) statements, and ABC inventory velocity.
  - Universal export to Excel (.xlsx) and PDF with print-friendly formatting.
- **Deliverables:**
  - Backend: `ReportEngineController` with optimized SQL aggregation queries.
  - Frontend: Interactive reports dashboards under `/admin/reports/*`.

---

### Ticket 19: Nova AI Assistant & Operational Automation
- **Blocked by:** Ticket 18
- **Scope:**
  - Conversational Arabic & English AI interface embedded across POS and ERP dashboards.
  - Voice command processing for POS item addition and screen navigation.
  - Predictive stock replenishment suggestions and anomaly detection.
  - Camera and OCR barcode/invoice scanner to populate purchase orders automatically.
- **Deliverables:**
  - Backend: `NovaAiController`, LLM tool calling endpoints, OCR document parser.
  - Frontend: Nova AI assistant drawer, voice input modal, and smart predictive badges.
