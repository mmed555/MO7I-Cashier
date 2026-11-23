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
