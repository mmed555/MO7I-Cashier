import test from 'node:test';
import assert from 'node:assert';
import type { Tenant, Product, SalesInvoice, SyncBatchRequest } from './index';

test('Tenant domain model adheres to contract', () => {
  const tenant: Tenant = {
    id: 1,
    name: 'El Basha Store',
    slug: 'elbasha',
    ownerName: 'Ahmed',
    email: 'ahmed@example.com',
    phone: '0100000000',
    currency: 'EGP',
    isActive: true,
    planId: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  assert.strictEqual(tenant.slug, 'elbasha');
  assert.strictEqual(tenant.isActive, true);
});

test('SalesInvoice domain model adheres to contract', () => {
  const invoice: SalesInvoice = {
    clientUuid: '123e4567-e89b-12d3-a456-426614174000',
    tenantId: 1,
    invoiceNumber: 'INV-2026-0001',
    cashierId: 5,
    shiftId: 12,
    subtotal: 100,
    discountTotal: 10,
    taxTotal: 14,
    grandTotal: 104,
    paidAmount: 104,
    remainingAmount: 0,
    paymentMethod: 'cash',
    items: [
      {
        productId: 10,
        productName: 'Rice 1KG',
        barcode: '6221234567890',
        quantity: 2,
        unitPrice: 50,
        discount: 10,
        total: 90,
      },
    ],
    isSynced: false,
    createdAt: new Date().toISOString(),
  };

  assert.strictEqual(invoice.grandTotal, 104);
  assert.strictEqual(invoice.paymentMethod, 'cash');
  assert.strictEqual(invoice.items.length, 1);
});

test('Warehouse domain model adheres to contract', () => {
  const warehouse = {
    id: 1,
    code: 'WH-001',
    name: 'Main Warehouse',
    status: 'active' as const,
    total_stock: 1500,
    inventory_count: 80,
  };

  assert.strictEqual(warehouse.code, 'WH-001');
  assert.strictEqual(warehouse.status, 'active');
  assert.strictEqual(warehouse.total_stock, 1500);
});

test('WarehouseTransfer workflow statuses adhere to contract', () => {
  const transfer = {
    id: 1,
    transfer_number: 'TRF-20261123-0001',
    from_warehouse_id: 1,
    to_warehouse_id: 2,
    status: 'pending' as const,
    items: [
      {
        id: 1,
        warehouse_transfer_id: 1,
        product_id: 10,
        quantity: 25,
      },
    ],
  };

  assert.strictEqual(transfer.status, 'pending');
  assert.strictEqual(transfer.items[0].quantity, 25);
});

test('StockAudit and DamagedGoods adhere to contract', () => {
  const audit = {
    id: 1,
    audit_number: 'AUD-20261123-0001',
    warehouse_id: 1,
    type: 'guided' as const,
    status: 'in_progress' as const,
    counted_items: 5,
    total_variance: -2,
  };

  const waste = {
    id: 1,
    tracking_number: 'DMG-20261123-0001',
    warehouse_id: 1,
    product_id: 10,
    quantity: 4,
    cost_value: 25,
    total_cost: 100,
    reason: 'damaged' as const,
    disposal_status: 'disposed' as const,
  };

  assert.strictEqual(audit.total_variance, -2);
  assert.strictEqual(waste.total_cost, 100);
  assert.strictEqual(waste.reason, 'damaged');
});

test('Supplier, PurchaseInvoice, PurchaseReturn and SupplierPayment adhere to contract', () => {
  const supplier = {
    id: 1,
    code: 'SUP-001',
    name: 'Al-Baraka Food Supplies',
    opening_balance: 5000,
    balance_type: 'credit' as const,
    current_balance: 5000,
    status: 'active' as const,
  };

  const invoice = {
    id: 1,
    invoice_number: 'PINV-20261123-0001',
    supplier_id: 1,
    warehouse_id: 2,
    invoice_date: '2026-11-23',
    subtotal: 1000,
    shipping_cost: 100,
    total_amount: 1100,
    paid_amount: 500,
    remaining_amount: 600,
    payment_status: 'partial' as const,
    items: [
      {
        id: 1,
        purchase_invoice_id: 1,
        product_id: 10,
        unit_name: 'كرتونة',
        unit_factor: 12,
        quantity: 10,
        unit_price: 100,
        subtotal: 1000,
        landed_cost: 110,
      },
    ],
  };

  const purchaseReturn = {
    id: 1,
    return_number: 'PRET-20261123-0001',
    purchase_invoice_id: 1,
    supplier_id: 1,
    warehouse_id: 2,
    return_date: '2026-11-23',
    total_amount: 220,
    refund_method: 'credit_balance' as const,
    refund_status: 'completed' as const,
  };

  const payment = {
    id: 1,
    payment_number: 'SPAY-20261123-0001',
    supplier_id: 1,
    safe_id: 1,
    amount: 300,
    payment_method: 'cash' as const,
    payment_date: '2026-11-23',
  };

  assert.strictEqual(supplier.code, 'SUP-001');
  assert.strictEqual(supplier.balance_type, 'credit');
  assert.strictEqual(invoice.payment_status, 'partial');
  assert.strictEqual(invoice.items[0].landed_cost, 110);
  assert.strictEqual(purchaseReturn.refund_method, 'credit_balance');
  assert.strictEqual(payment.amount, 300);
});

test('MaintenanceTicket and ProductWarranty adhere to contract', () => {
  const ticket = {
    id: 1,
    tenant_id: 1,
    ticket_number: 'MT-20261123-0001',
    customer_name: 'Khalid',
    customer_phone: '0551112233',
    device_type: 'smartphone' as const,
    brand: 'Apple',
    model: 'iPhone 14',
    reported_fault: 'Battery drain',
    status: 'received' as const,
    priority: 'normal' as const,
    cost_estimate: 250,
    labor_cost: 50,
    parts_cost: 200,
    total_price: 250,
    paid_amount: 0,
    payment_status: 'unpaid' as const,
    warranty_duration_days: 90,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const warranty = {
    id: 1,
    tenant_id: 1,
    serial_number: 'SN-IP14-001',
    start_date: '2026-11-23',
    end_date: '2027-02-23',
    status: 'active' as const,
    claims_count: 0,
  };

  assert.strictEqual(ticket.ticket_number, 'MT-20261123-0001');
  assert.strictEqual(ticket.status, 'received');
  assert.strictEqual(warranty.status, 'active');
  assert.strictEqual(warranty.claims_count, 0);
});

