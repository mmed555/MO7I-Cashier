<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Add business_type to tenants
        if (Schema::hasTable('tenants') && !Schema::hasColumn('tenants', 'business_type')) {
            Schema::table('tenants', function (Blueprint $table) {
                $table->string('business_type', 64)->nullable()->after('currency');
            });
        }

        // 2. Create product_categories table (strictly tenant-scoped)
        if (!Schema::hasTable('product_categories')) {
            Schema::create('product_categories', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('parent_id')->nullable()->constrained('product_categories')->nullOnDelete();
                $table->string('name', 150);
                $table->string('name_en', 150)->nullable();
                $table->string('slug', 160)->nullable();
                $table->string('code', 60)->nullable();
                $table->integer('sort_order')->default(0);
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->index(['tenant_id', 'name']);
                $table->index(['tenant_id', 'is_active']);
            });
        }

        // 3. Complete product columns needed by catalog/edit forms
        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                if (!Schema::hasColumn('products', 'category_id')) {
                    $table->foreignId('category_id')->nullable()->after('category')->constrained('product_categories')->nullOnDelete();
                }
                if (!Schema::hasColumn('products', 'sku')) {
                    $table->string('sku', 100)->nullable()->after('barcode');
                    $table->index(['tenant_id', 'sku']);
                }
                if (!Schema::hasColumn('products', 'half_wholesale_price')) {
                    $table->decimal('half_wholesale_price', 10, 2)->nullable()->after('wholesale_price');
                }
                if (!Schema::hasColumn('products', 'min_price')) {
                    $table->decimal('min_price', 10, 2)->nullable()->after('half_wholesale_price');
                }
                if (!Schema::hasColumn('products', 'brand')) {
                    $table->string('brand', 120)->nullable()->after('unit');
                }
                if (!Schema::hasColumn('products', 'expiry_date')) {
                    $table->date('expiry_date')->nullable()->after('brand');
                }
            });
        }

        // 4. Add customer_id + tenant_id to sales_returns_invoices
        if (Schema::hasTable('sales_returns_invoices')) {
            Schema::table('sales_returns_invoices', function (Blueprint $table) {
                if (!Schema::hasColumn('sales_returns_invoices', 'tenant_id')) {
                    $table->foreignId('tenant_id')->nullable()->after('id')->constrained('tenants')->cascadeOnDelete();
                    $table->index('tenant_id');
                }
                if (!Schema::hasColumn('sales_returns_invoices', 'customer_id')) {
                    $table->foreignId('customer_id')->nullable()->after('cashier_id')->constrained('customers')->nullOnDelete();
                    $table->index('customer_id');
                }
            });
        }

        // 5. Add tenant_id to all remaining tenant-owned tables
        $tablesToScope = [
            'sales_invoice_items',
            'suspended_invoices',
            'sales_return_items',
            'customer_collections',
            'customer_monthly_payments',
            'linked_customer_logs',
            'safe_transactions',
            'safe_transfers',
            'safe_voucher_categories',
            'cash_vouchers',
            'expense_categories',
            'expenses',
            'drawer_open_logs',
            'change_requests',
            'shift_settlement_denominations',
            'chart_of_accounts',
            'fiscal_years',
            'journal_entries',
            'journal_entry_lines',
            'purchase_invoice_items',
            'purchase_return_items',
            'price_quotation_items',
            'kitchen_order_items',
        ];

        foreach ($tablesToScope as $tableName) {
            if (Schema::hasTable($tableName) && !Schema::hasColumn($tableName, 'tenant_id')) {
                Schema::table($tableName, function (Blueprint $table) use ($tableName) {
                    $table->foreignId('tenant_id')->nullable()->after('id')->constrained('tenants')->cascadeOnDelete();
                    $table->index('tenant_id', "{$tableName}_tenant_id_idx");
                });
            }
        }

        // 6. Backfill tenant_id from parent records
        $this->backfillFromParent('sales_invoice_items', 'sales_invoices', 'invoice_id');
        $this->backfillFromParent('sales_returns_invoices', 'sales_invoices', 'original_invoice_id');
        $this->backfillFromParent('sales_returns_invoices', 'cashier_shifts', 'shift_id');
        $this->backfillFromParent('sales_return_items', 'sales_returns_invoices', 'return_invoice_id');
        $this->backfillFromParent('suspended_invoices', 'cashier_shifts', 'shift_id');
        $this->backfillFromParent('customer_collections', 'customers', 'customer_id');
        $this->backfillFromParent('customer_monthly_payments', 'customers', 'customer_id');
        $this->backfillFromParent('linked_customer_logs', 'customers', 'parent_customer_id');
        $this->backfillFromParent('safe_transactions', 'safes', 'safe_id');
        $this->backfillFromParent('safe_transfers', 'safes', 'from_safe_id');
        $this->backfillFromParent('cash_vouchers', 'safes', 'safe_id');
        $this->backfillFromParent('expenses', 'safes', 'safe_id');
        $this->backfillFromParent('drawer_open_logs', 'safes', 'safe_id');
        $this->backfillFromParent('change_requests', 'safes', 'from_safe_id');
        $this->backfillFromParent('shift_settlement_denominations', 'cashier_shifts', 'shift_id');
        $this->backfillFromParent('journal_entry_lines', 'journal_entries', 'journal_entry_id');
        $this->backfillFromParent('purchase_invoice_items', 'purchase_invoices', 'purchase_invoice_id');
        $this->backfillFromParent('purchase_return_items', 'purchase_returns', 'purchase_return_id');
        $this->backfillFromParent('price_quotation_items', 'price_quotations', 'price_quotation_id');
        $this->backfillFromParent('kitchen_order_items', 'kitchen_orders', 'kitchen_order_id');

        // 7. Convert global unique indexes into tenant-scoped unique indexes
        $this->scopeUniqueIndex('safes', 'safes_code_unique', ['tenant_id', 'code'], 'safes_tenant_code_unique');
        $this->scopeUniqueIndex('expense_categories', 'expense_categories_code_unique', ['tenant_id', 'code'], 'expense_categories_tenant_code_unique');
        $this->scopeUniqueIndex('chart_of_accounts', 'chart_of_accounts_code_unique', ['tenant_id', 'code'], 'chart_of_accounts_tenant_code_unique');
        $this->scopeUniqueIndex('journal_entries', 'journal_entries_entry_number_unique', ['tenant_id', 'entry_number'], 'journal_entries_tenant_entry_no_unique');
    }

    public function down(): void
    {
        $this->restoreUniqueIndex('journal_entries', 'journal_entries_tenant_entry_no_unique', ['entry_number']);
        $this->restoreUniqueIndex('chart_of_accounts', 'chart_of_accounts_tenant_code_unique', ['code']);
        $this->restoreUniqueIndex('expense_categories', 'expense_categories_tenant_code_unique', ['code']);
        $this->restoreUniqueIndex('safes', 'safes_tenant_code_unique', ['code']);

        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                if (Schema::hasColumn('products', 'category_id')) {
                    $table->dropConstrainedForeignId('category_id');
                }
                foreach (['sku', 'half_wholesale_price', 'min_price', 'brand', 'expiry_date'] as $col) {
                    if (Schema::hasColumn('products', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        Schema::dropIfExists('product_categories');

        if (Schema::hasTable('tenants') && Schema::hasColumn('tenants', 'business_type')) {
            Schema::table('tenants', function (Blueprint $table) {
                $table->dropColumn('business_type');
            });
        }
    }

    private function backfillFromParent(string $childTable, string $parentTable, string $fkCol): void
    {
        if (
            !Schema::hasTable($childTable)
            || !Schema::hasTable($parentTable)
            || !Schema::hasColumn($childTable, 'tenant_id')
            || !Schema::hasColumn($childTable, $fkCol)
            || !Schema::hasColumn($parentTable, 'tenant_id')
        ) {
            return;
        }

        $rows = DB::table($childTable)
            ->whereNull('tenant_id')
            ->whereNotNull($fkCol)
            ->select(['id', $fkCol])
            ->get();

        foreach ($rows as $row) {
            $tenantId = DB::table($parentTable)->where('id', $row->{$fkCol})->value('tenant_id');
            if ($tenantId !== null) {
                DB::table($childTable)->where('id', $row->id)->update(['tenant_id' => $tenantId]);
            }
        }
    }

    private function scopeUniqueIndex(string $table, string $oldIndex, array $columns, string $newIndex): void
    {
        if (!Schema::hasTable($table)) {
            return;
        }

        if (Schema::hasIndex($table, $oldIndex)) {
            Schema::table($table, function (Blueprint $blueprint) use ($oldIndex) {
                $blueprint->dropUnique($oldIndex);
            });
        }

        if (!Schema::hasIndex($table, $newIndex)) {
            Schema::table($table, function (Blueprint $blueprint) use ($columns, $newIndex) {
                $blueprint->unique($columns, $newIndex);
            });
        }
    }

    private function restoreUniqueIndex(string $table, string $newIndex, array $oldColumns): void
    {
        if (!Schema::hasTable($table)) {
            return;
        }

        if (Schema::hasIndex($table, $newIndex)) {
            Schema::table($table, function (Blueprint $blueprint) use ($newIndex) {
                $blueprint->dropUnique($newIndex);
            });
        }

        Schema::table($table, function (Blueprint $blueprint) use ($oldColumns) {
            $blueprint->unique($oldColumns);
        });
    }
};
