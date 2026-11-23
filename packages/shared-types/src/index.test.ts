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
