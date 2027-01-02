<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

// Public catalog metadata for storefront / X-Tenant-ID; internal products & families require auth:sanctum.
Route::get('/product-categories', [\App\Http\Controllers\ProductController::class, 'indexCategories']);
Route::get('/brands', [\App\Http\Controllers\Api\BrandController::class, 'index']);
Route::get('/brands/{id}', [\App\Http\Controllers\Api\BrandController::class, 'show'])->whereNumber('id');
Route::get('/product-attributes', [\App\Http\Controllers\Api\ProductAttributeController::class, 'index']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/products', [\App\Http\Controllers\ProductController::class, 'index']);
    Route::get('/products/{id}', [\App\Http\Controllers\ProductController::class, 'show'])->whereNumber('id');
    Route::get('/product-families', [\App\Http\Controllers\Api\ProductFamilyController::class, 'index']);
    Route::get('/product-families/{id}', [\App\Http\Controllers\Api\ProductFamilyController::class, 'show'])->whereNumber('id');
});

Route::middleware(['auth:sanctum', 'store_manager'])->group(function () {
    Route::get('/catalog/search', [\App\Http\Controllers\Api\GlobalCatalogController::class, 'search']);
    Route::get('/catalog/categories', [\App\Http\Controllers\Api\GlobalCatalogController::class, 'categories']);
    Route::get('/catalog/{id}', [\App\Http\Controllers\Api\GlobalCatalogController::class, 'show'])->whereNumber('id');
    Route::post('/catalog/import', [\App\Http\Controllers\Api\GlobalCatalogController::class, 'import']);
    Route::post('/catalog/bulk-import', [\App\Http\Controllers\Api\GlobalCatalogController::class, 'bulkImport']);

    Route::get('/media/search', [\App\Http\Controllers\Api\MediaController::class, 'search']);
    Route::post('/media/import-from-url', [\App\Http\Controllers\Api\MediaController::class, 'importFromUrl']);
    Route::post('/media/upload', [\App\Http\Controllers\Api\MediaController::class, 'upload']);
    Route::post('/products/media/bulk-import', [\App\Http\Controllers\ProductController::class, 'bulkImportMedia']);
    Route::post('/products/{id}/nominate-catalog', [\App\Http\Controllers\Api\GlobalCatalogController::class, 'nominate'])->whereNumber('id');
    Route::post('/products', [\App\Http\Controllers\ProductController::class, 'store']);
    Route::put('/products/{id}', [\App\Http\Controllers\ProductController::class, 'update'])->whereNumber('id');
    Route::patch('/products/{id}', [\App\Http\Controllers\ProductController::class, 'update'])->whereNumber('id');
    Route::delete('/products/{id}', [\App\Http\Controllers\ProductController::class, 'destroy'])->whereNumber('id');
    Route::get('/products/{id}/movements', [\App\Http\Controllers\ProductController::class, 'movements'])->whereNumber('id');

    Route::post('/product-categories', [\App\Http\Controllers\ProductController::class, 'storeCategory']);
    Route::put('/product-categories/{id}', [\App\Http\Controllers\ProductController::class, 'updateCategory'])->whereNumber('id');
    Route::delete('/product-categories/{id}', [\App\Http\Controllers\ProductController::class, 'destroyCategory'])->whereNumber('id');

    // First-class Brands
    Route::post('/brands', [\App\Http\Controllers\Api\BrandController::class, 'store']);
    Route::put('/brands/{id}', [\App\Http\Controllers\Api\BrandController::class, 'update'])->whereNumber('id');
    Route::patch('/brands/{id}', [\App\Http\Controllers\Api\BrandController::class, 'update'])->whereNumber('id');
    Route::delete('/brands/{id}', [\App\Http\Controllers\Api\BrandController::class, 'destroy'])->whereNumber('id');

    // Tenant-unique Barcode Registry
    Route::get('/barcodes/check', [\App\Http\Controllers\Api\BarcodeController::class, 'check']);
    Route::get('/barcodes/conflicts', [\App\Http\Controllers\Api\BarcodeController::class, 'conflicts']);
    Route::post('/products/{id}/units/{unitId}/barcodes', [\App\Http\Controllers\Api\BarcodeController::class, 'store'])->whereNumber(['id', 'unitId']);
    Route::delete('/barcodes/{id}', [\App\Http\Controllers\Api\BarcodeController::class, 'destroy'])->whereNumber('id');

    // Product Attributes & Values
    Route::post('/product-attributes', [\App\Http\Controllers\Api\ProductAttributeController::class, 'store']);
    Route::post('/product-attributes/{id}/values', [\App\Http\Controllers\Api\ProductAttributeController::class, 'storeValue'])->whereNumber('id');
    Route::put('/product-attributes/values/{valueId}', [\App\Http\Controllers\Api\ProductAttributeController::class, 'updateValue'])->whereNumber('valueId');
    Route::put('/product-attributes/{id}', [\App\Http\Controllers\Api\ProductAttributeController::class, 'update'])->whereNumber('id');
    Route::delete('/product-attributes/{id}', [\App\Http\Controllers\Api\ProductAttributeController::class, 'destroy'])->whereNumber('id');

    // Product Families & Bulk Pricing
    Route::post('/product-families', [\App\Http\Controllers\Api\ProductFamilyController::class, 'store']);
    Route::put('/product-families/{id}', [\App\Http\Controllers\Api\ProductFamilyController::class, 'update'])->whereNumber('id');
    Route::post('/product-families/{id}/bulk-price', [\App\Http\Controllers\Api\ProductFamilyController::class, 'bulkPrice'])->whereNumber('id');
    Route::delete('/product-families/{id}', [\App\Http\Controllers\Api\ProductFamilyController::class, 'destroy'])->whereNumber('id');
});
Route::middleware('auth:sanctum')
    ->get('/media/{path}', [\App\Http\Controllers\Api\MediaController::class, 'show'])
    ->where('path', '(?:tenants/\d+|catalog)/stamps/.*');
Route::get('/media/{path}', [\App\Http\Controllers\Api\MediaController::class, 'show'])->where('path', '(?:tenants|catalog)/.*');

Route::middleware('auth:sanctum')->prefix('store')->group(function () {
    Route::get('settings', [\App\Http\Controllers\Api\StoreSettingsController::class, 'show']);
    Route::get('onboarding-status', [\App\Http\Controllers\Api\OnboardingController::class, 'status']);
    Route::middleware(['store_manager', 'can_action:settings_general'])->group(function () {
        Route::put('settings', [\App\Http\Controllers\Api\StoreSettingsController::class, 'update']);
        Route::patch('settings', [\App\Http\Controllers\Api\StoreSettingsController::class, 'update']);
        Route::post('subscription/change-plan', [\App\Http\Controllers\Api\StoreSettingsController::class, 'changePlan']);
        Route::patch('onboarding', [\App\Http\Controllers\Api\OnboardingController::class, 'update']);
    });
});

// Interactive Guided Tours & User Progress (Sanctum-authenticated, tenant/user isolated)
Route::middleware('auth:sanctum')->prefix('tours')->group(function () {
    Route::get('bootstrap', [\App\Http\Controllers\Api\TourController::class, 'bootstrap']);
    Route::post('welcome-seen', [\App\Http\Controllers\Api\TourController::class, 'markWelcomeSeen']);
    Route::post('{tourKey}/progress', [\App\Http\Controllers\Api\TourController::class, 'updateProgress'])
        ->where('tourKey', '[a-z0-9_]+');
});

// Storefront Theme Marketplace (tenant)
Route::middleware(['auth:sanctum', 'store_manager'])->prefix('storefront-themes')->group(function () {
    Route::get('catalog', [\App\Http\Controllers\Api\ThemeMarketplaceController::class, 'catalog']);
    Route::get('instances', [\App\Http\Controllers\Api\ThemeMarketplaceController::class, 'instances']);
    Route::get('entitlements', [\App\Http\Controllers\Api\ThemeMarketplaceController::class, 'entitlements']);
    Route::middleware('can_action:storefront.themes')->group(function () {
        Route::post('catalog/{id}/install-free', [\App\Http\Controllers\Api\ThemeMarketplaceController::class, 'installFree'])->whereNumber('id');
        Route::post('custom-upload', [\App\Http\Controllers\Api\ThemeMarketplaceController::class, 'customUpload']);
        Route::post('instances/{id}/activate', [\App\Http\Controllers\Api\ThemeMarketplaceController::class, 'activate'])->whereNumber('id');
        Route::put('instances/{id}/draft', [\App\Http\Controllers\Api\ThemeMarketplaceController::class, 'updateDraft'])->whereNumber('id');
        Route::post('instances/{id}/publish', [\App\Http\Controllers\Api\ThemeMarketplaceController::class, 'publish'])->whereNumber('id');
        Route::post('instances/{id}/preview-token', [\App\Http\Controllers\Api\ThemeMarketplaceController::class, 'previewToken'])->whereNumber('id');
    });
});

// Public marketing & read-only APIs (no auth)
Route::get('public/plans', [\App\Http\Controllers\Api\PublicPlansController::class, 'index']);
Route::get('public/storefront', [\App\Http\Controllers\Api\PublicStorefrontController::class, 'show']);
Route::post('public/storefront/orders', [\App\Http\Controllers\Api\PublicStorefrontController::class, 'storeOrder'])
    ->middleware('throttle:10,1');
Route::get('public/invoices/{token}.pdf', [\App\Http\Controllers\Api\PrintController::class, 'publicInvoicePdf'])
    ->middleware('throttle:60,1');

// Public ProductFeedback roadmap & voting board (strict allowlist Resource, zero PII)
Route::middleware('throttle:feedback-public')->prefix('public/feedbacks')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\PublicFeedbackController::class, 'index']);
    Route::get('{id}', [\App\Http\Controllers\Api\PublicFeedbackController::class, 'show'])->whereNumber('id');
});

// Invoice & Receipt Print Templates + Server-side PDF Rendering Engine
Route::middleware('auth:sanctum')->group(function () {
    Route::get('invoice-templates', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'index']);
    Route::get('invoice-templates/{id}', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'show'])->whereNumber('id');

    Route::get('print/{documentType}/{id}/pdf', [\App\Http\Controllers\Api\PrintController::class, 'documentPdf'])->whereNumber('id');
    Route::post('print/report/pdf', [\App\Http\Controllers\Api\PrintController::class, 'reportPdf'])
        ->middleware('throttle:30,1');

    Route::middleware(['store_manager', 'can_action:settings_general'])->group(function () {
        Route::post('invoice-templates/preview-html', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'previewHtml'])
            ->middleware('throttle:30,1');
        Route::post('invoice-templates/preview-pdf', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'previewPdf'])
            ->middleware('throttle:15,1');
        Route::post('invoice-templates', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'store']);
        Route::patch('invoice-templates/{id}', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'update'])->whereNumber('id');
        Route::put('invoice-templates/{id}', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'update'])->whereNumber('id');
        Route::post('invoice-templates/{id}/clone', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'clone'])->whereNumber('id');
        Route::post('invoice-templates/{id}/set-default', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'setDefault'])->whereNumber('id');
        Route::delete('invoice-templates/{id}', [\App\Http\Controllers\Api\InvoiceTemplateController::class, 'destroy'])->whereNumber('id');
    });
});

// Public Theme & PageGuard Read-Only APIs
Route::get('theme/active', [\App\Http\Controllers\ThemeController::class, 'active']);
Route::apiResource('themes', \App\Http\Controllers\ThemeController::class)->only(['index', 'show']);
Route::get('system-pages/manifest', [\App\Http\Controllers\SystemPageController::class, 'manifest']);
Route::apiResource('system-pages', \App\Http\Controllers\SystemPageController::class)->only(['index', 'show']);
Route::apiResource('page-sections', \App\Http\Controllers\PageSectionController::class)->only(['index', 'show']);

// Auth APIs
Route::post('auth/login', [\App\Http\Controllers\AuthController::class, 'login'])->middleware('throttle:10,1,auth_login');
Route::post('auth/signup-trial', [\App\Http\Controllers\Api\SignupController::class, 'signupTrial'])->middleware('throttle:5,1,auth_signup');
Route::post('auth/verify-otp', [\App\Http\Controllers\AuthController::class, 'verifyOtp'])->middleware('throttle:10,1,auth_verify_otp');
Route::post('auth/forgot-password', [\App\Http\Controllers\Api\PasswordResetController::class, 'forgotPassword'])->middleware('throttle:5,1,auth_forgot_password');
Route::post('auth/reset-password', [\App\Http\Controllers\Api\PasswordResetController::class, 'resetPassword'])->middleware('throttle:5,1,auth_reset_password');

Route::middleware('auth:sanctum')->group(function () {
    Route::get('auth/me', [\App\Http\Controllers\AuthController::class, 'me']);
    Route::post('auth/logout', [\App\Http\Controllers\AuthController::class, 'logout']);
});

// Offline Sync APIs
Route::post('sync/batch', [\App\Http\Controllers\Api\SyncController::class, 'batch']);

// Billing & Subscription Webhooks
Route::post('webhooks/stripe', [\App\Http\Controllers\Api\BillingWebhookController::class, 'handleStripe'])
    ->middleware('throttle:300,1');
Route::post('webhooks/paymob', [\App\Http\Controllers\Api\BillingWebhookController::class, 'handlePaymob'])
    ->middleware('throttle:300,1');
Route::post('auth/setup-password', \App\Http\Controllers\Api\PasswordSetupController::class)
    ->middleware('throttle:10,1');
Route::post('webhooks/wasender/{sessionId}', [\App\Http\Controllers\Api\WasenderWebhookController::class, '__invoke'])
    ->whereNumber('sessionId');
Route::get('webhooks/meta/{sessionId}', [\App\Http\Controllers\Api\MetaWebhookController::class, 'verify'])
    ->whereNumber('sessionId');
Route::post('webhooks/meta/{sessionId}', [\App\Http\Controllers\Api\MetaWebhookController::class, 'handle'])
    ->whereNumber('sessionId');

// Orca ProductFeedback triage bridge callback (HMAC-authenticated, CSRF-exempt)
Route::post('integrations/orca/feedback-callback', \App\Http\Controllers\Api\OrcaFeedbackCallbackController::class)
    ->middleware('throttle:orca-callback');

// SuperAdmin Control Plane Routes
require __DIR__ . '/super_admin.php';

// Tenant-facing ProductFeedback routes (strictly authenticated & tenant-isolated)
Route::middleware('auth:sanctum')->group(function () {
    Route::get('feedbacks', [\App\Http\Controllers\FeedbackController::class, 'index']);
    Route::get('feedbacks/{id}', [\App\Http\Controllers\FeedbackController::class, 'show'])->whereNumber('id');
    Route::post('feedbacks', [\App\Http\Controllers\FeedbackController::class, 'store'])
        ->middleware('throttle:feedback-submit');
    Route::post('feedbacks/{id}/vote', [\App\Http\Controllers\FeedbackController::class, 'toggleVote'])
        ->whereNumber('id')
        ->middleware('throttle:feedback-vote');
    Route::get('feedbacks/{id}/attachments/{attId}', [\App\Http\Controllers\FeedbackController::class, 'downloadAttachment'])
        ->whereNumber(['id', 'attId']);
});

// Module 02 - Sales Management APIs
Route::middleware('auth:sanctum')->prefix('sales')->group(function () {
    Route::get('shifts/current', [\App\Http\Controllers\Api\SalesController::class, 'currentShift']);
    Route::get('invoices', [\App\Http\Controllers\Api\SalesController::class, 'index']);
    Route::post('invoices', [\App\Http\Controllers\Api\SalesController::class, 'store']);
    Route::get('invoices/{id}', [\App\Http\Controllers\Api\SalesController::class, 'show']);
    Route::post('invoices/{id}/void', [\App\Http\Controllers\Api\SalesController::class, 'voidInvoice']);
    
    // Suspended (Held) Invoices
    Route::get('suspended', [\App\Http\Controllers\Api\SalesController::class, 'listSuspended']);
    Route::post('suspended', [\App\Http\Controllers\Api\SalesController::class, 'holdInvoice']);
    Route::delete('suspended/{id}', [\App\Http\Controllers\Api\SalesController::class, 'deleteSuspended']);
    
    // Returns
    Route::get('returns', [\App\Http\Controllers\Api\SalesController::class, 'listReturns']);
    Route::post('returns', [\App\Http\Controllers\Api\SalesController::class, 'storeReturn'])->middleware('can_action:sales_process_return');
    Route::post('returns/{id}/void', [\App\Http\Controllers\Api\SalesController::class, 'voidReturn']);
    
    // Price Checker
    Route::get('price-check/{barcode?}', [\App\Http\Controllers\Api\SalesController::class, 'priceCheck']);
});

// Module 03 - Customer Management APIs
Route::middleware('auth:sanctum')->prefix('customers')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\CustomerController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\CustomerController::class, 'store']);
    Route::get('/{id}', [\App\Http\Controllers\Api\CustomerController::class, 'show'])->whereNumber('id');
    Route::put('/{id}', [\App\Http\Controllers\Api\CustomerController::class, 'update'])->whereNumber('id');
    Route::post('/{id}/collect', [\App\Http\Controllers\Api\CustomerController::class, 'collect'])->whereNumber('id');
    Route::get('/{id}/statement', [\App\Http\Controllers\Api\CustomerController::class, 'statement'])->whereNumber('id');

    Route::middleware(['store_manager', 'can_action:customers_manage'])->group(function () {
        Route::get('/payments/monthly', [\App\Http\Controllers\Api\CustomerController::class, 'monthlyPayments']);
        Route::get('/analytics/dormant', [\App\Http\Controllers\Api\CustomerController::class, 'dormantAnalytics']);
        Route::delete('/{id}', [\App\Http\Controllers\Api\CustomerController::class, 'destroy'])->whereNumber('id');
        Route::post('/{id}/payout', [\App\Http\Controllers\Api\CustomerController::class, 'payout'])->whereNumber('id');
        Route::post('/{id}/postpone', [\App\Http\Controllers\Api\CustomerController::class, 'postponePayment'])->whereNumber('id');
    });
});

// Module 11 - Treasury & Safes Management APIs
Route::middleware('auth:sanctum')->prefix('treasury')->group(function () {
    // Operational POS endpoints accessible to cashiers
    Route::get('safes', [\App\Http\Controllers\Api\TreasuryController::class, 'listSafes']);
    Route::get('categories', [\App\Http\Controllers\Api\TreasuryController::class, 'categories']);
    Route::post('drawer/open-log', [\App\Http\Controllers\Api\TreasuryController::class, 'logDrawerOpen']);
    Route::get('drawer/status', [\App\Http\Controllers\Api\TreasuryController::class, 'getPosDrawerStatus']);
    Route::post('drawer/safe-drop', [\App\Http\Controllers\Api\TreasuryController::class, 'executeSafeDrop']);
    Route::get('change-requests', [\App\Http\Controllers\Api\TreasuryController::class, 'listChangeRequests']);
    Route::post('change-requests', [\App\Http\Controllers\Api\TreasuryController::class, 'storeChangeRequest']);
    Route::post('shifts/close-reconciliation', [\App\Http\Controllers\Api\TreasuryController::class, 'closeShiftReconciliation']);

    // Back-office treasury administration (managers / supervisors / accountants only)
    Route::middleware(['store_manager', 'can_action:treasury_manage'])->group(function () {
        Route::get('dashboard', [\App\Http\Controllers\Api\TreasuryController::class, 'dashboard']);
        Route::post('safes', [\App\Http\Controllers\Api\TreasuryController::class, 'storeSafe']);
        Route::put('safes/{id}', [\App\Http\Controllers\Api\TreasuryController::class, 'updateSafe']);
        Route::get('transactions', [\App\Http\Controllers\Api\TreasuryController::class, 'listTransactions']);
        Route::get('vouchers', [\App\Http\Controllers\Api\TreasuryController::class, 'listVouchers']);
        Route::post('vouchers', [\App\Http\Controllers\Api\TreasuryController::class, 'storeVoucher']);
        Route::get('transfers', [\App\Http\Controllers\Api\TreasuryController::class, 'listTransfers']);
        Route::post('transfers', [\App\Http\Controllers\Api\TreasuryController::class, 'storeTransfer']);
        Route::post('transfers/{id}/confirm', [\App\Http\Controllers\Api\TreasuryController::class, 'confirmTransfer']);
        Route::post('transfers/{id}/reject', [\App\Http\Controllers\Api\TreasuryController::class, 'rejectTransfer']);
        Route::post('expense-categories', [\App\Http\Controllers\Api\TreasuryController::class, 'storeExpenseCategory']);
        Route::get('expenses', [\App\Http\Controllers\Api\TreasuryController::class, 'listExpenses']);
        Route::post('expenses', [\App\Http\Controllers\Api\TreasuryController::class, 'storeExpense']);
        Route::get('drawer/logs', [\App\Http\Controllers\Api\TreasuryController::class, 'listDrawerOpenLogs']);
        Route::post('change-requests/{id}/fulfill', [\App\Http\Controllers\Api\TreasuryController::class, 'fulfillChangeRequest']);
        Route::post('change-requests/{id}/reject', [\App\Http\Controllers\Api\TreasuryController::class, 'rejectChangeRequest']);
    });
});

// Module 11-F - Double-Entry Accounting & General Ledger APIs
Route::middleware(['auth:sanctum', 'store_manager'])->prefix('accounting')->group(function () {
    Route::middleware('can_action:accounting_view')->group(function () {
        Route::get('chart-of-accounts', [\App\Http\Controllers\Api\AccountingController::class, 'chartOfAccounts']);
        Route::get('journal-entries', [\App\Http\Controllers\Api\AccountingController::class, 'listJournalEntries']);
        Route::get('journal-entries/{id}', [\App\Http\Controllers\Api\AccountingController::class, 'showJournalEntry']);
        Route::get('trial-balance', [\App\Http\Controllers\Api\AccountingController::class, 'trialBalance']);
        Route::get('income-statement', [\App\Http\Controllers\Api\AccountingController::class, 'incomeStatement']);
        Route::get('balance-sheet', [\App\Http\Controllers\Api\AccountingController::class, 'balanceSheet']);
        Route::get('general-ledger/{accountId}', [\App\Http\Controllers\Api\AccountingController::class, 'generalLedger']);
        Route::get('zakat-and-tax', [\App\Http\Controllers\Api\AccountingController::class, 'zakatAndTax']);
    });

    Route::middleware('can_action:accounting_post')->group(function () {
        Route::post('chart-of-accounts', [\App\Http\Controllers\Api\AccountingController::class, 'storeAccount']);
        Route::put('chart-of-accounts/{id}', [\App\Http\Controllers\Api\AccountingController::class, 'updateAccount']);
        Route::delete('chart-of-accounts/{id}', [\App\Http\Controllers\Api\AccountingController::class, 'destroyAccount']);
        Route::post('journal-entries', [\App\Http\Controllers\Api\AccountingController::class, 'storeJournalEntry']);
        Route::post('zakat/post-entry', [\App\Http\Controllers\Api\AccountingController::class, 'postZakatEntry']);
        Route::post('fiscal-years/lock', [\App\Http\Controllers\Api\AccountingController::class, 'lockFiscalPeriod']);
    });
});

// Module 08 - Multi-Warehouse Management & Inventory Control APIs
Route::middleware(['auth:sanctum', 'store_manager'])->prefix('inventory')->group(function () {
    // Warehouses
    Route::get('warehouses', [\App\Http\Controllers\Api\WarehouseController::class, 'index']);
    Route::get('warehouses/summary', [\App\Http\Controllers\Api\WarehouseController::class, 'summary']);
    Route::get('warehouses/keepers', [\App\Http\Controllers\Api\WarehouseController::class, 'keepers']);
    Route::post('warehouses', [\App\Http\Controllers\Api\WarehouseController::class, 'store']);
    Route::get('warehouses/{id}', [\App\Http\Controllers\Api\WarehouseController::class, 'show']);
    Route::put('warehouses/{id}', [\App\Http\Controllers\Api\WarehouseController::class, 'update']);
    Route::delete('warehouses/{id}', [\App\Http\Controllers\Api\WarehouseController::class, 'destroy']);
    Route::post('warehouses/{id}/set-default-display', [\App\Http\Controllers\Api\WarehouseController::class, 'setDefaultDisplay']);
    Route::put('warehouses/{id}/thresholds', [\App\Http\Controllers\Api\WarehouseController::class, 'updateThresholds']);
    Route::get('warehouses/{id}/stock/export', [\App\Http\Controllers\Api\WarehouseController::class, 'exportStock']);
    Route::get('warehouses/{id}/stock', [\App\Http\Controllers\Api\WarehouseController::class, 'stock']);
    Route::get('warehouses/{id}/transactions', [\App\Http\Controllers\Api\WarehouseController::class, 'transactions']);

    // Stock Balances, Matrix & Ledger Transactions
    Route::get('my-permissions', [\App\Http\Controllers\Api\WarehouseController::class, 'myPermissions']);
    Route::get('stock', [\App\Http\Controllers\Api\WarehouseController::class, 'allStock']);
    Route::get('matrix', [\App\Http\Controllers\Api\WarehouseController::class, 'stockMatrix']);
    Route::get('transactions/export', [\App\Http\Controllers\Api\WarehouseController::class, 'exportTransactions']);
    Route::get('transactions', [\App\Http\Controllers\Api\WarehouseController::class, 'allTransactions']);
    Route::post('adjust', [\App\Http\Controllers\Api\WarehouseController::class, 'adjustStock']);
    Route::get('alerts/low-stock', [\App\Http\Controllers\Api\WarehouseController::class, 'shortageAlerts']);
    Route::get('alerts/display-gaps', [\App\Http\Controllers\Api\WarehouseController::class, 'displayGapAlerts']);

    // Inter-Warehouse Transfers
    Route::get('transfers', [\App\Http\Controllers\Api\StockTransferController::class, 'index']);
    Route::post('transfers', [\App\Http\Controllers\Api\StockTransferController::class, 'store']);
    Route::get('transfers/{id}', [\App\Http\Controllers\Api\StockTransferController::class, 'show']);
    Route::post('transfers/{id}/approve', [\App\Http\Controllers\Api\StockTransferController::class, 'approve']);
    Route::post('transfers/{id}/receive', [\App\Http\Controllers\Api\StockTransferController::class, 'receive']);
    Route::post('transfers/{id}/reject', [\App\Http\Controllers\Api\StockTransferController::class, 'reject']);

    // Physical Stock Audits
    Route::get('audits', [\App\Http\Controllers\Api\StockAuditController::class, 'index']);
    Route::post('audits', [\App\Http\Controllers\Api\StockAuditController::class, 'store']);
    Route::get('audits/{id}', [\App\Http\Controllers\Api\StockAuditController::class, 'show']);
    Route::post('audits/{id}/items', [\App\Http\Controllers\Api\StockAuditController::class, 'updateItems']);
    Route::get('audits/{id}/lookup', [\App\Http\Controllers\Api\StockAuditController::class, 'lookup']);
    Route::post('audits/{id}/scan', [\App\Http\Controllers\Api\StockAuditController::class, 'scanBarcode']);
    Route::post('audits/{id}/match-remaining', [\App\Http\Controllers\Api\StockAuditController::class, 'matchRemaining']);
    Route::patch('audits/{id}/items/{itemId}/product', [\App\Http\Controllers\Api\StockAuditController::class, 'quickUpdateProduct']);
    Route::post('audits/{id}/complete', [\App\Http\Controllers\Api\StockAuditController::class, 'complete']);
    Route::post('audits/{id}/cancel', [\App\Http\Controllers\Api\StockAuditController::class, 'cancel']);
    Route::get('audits/{id}/export', [\App\Http\Controllers\Api\StockAuditController::class, 'export']);

    // Mobile QR Stock Audit Sessions (Manager Controls)
    Route::get('audits/{id}/mobile-sessions', [\App\Http\Controllers\Api\MobileStockAuditController::class, 'listSessions']);
    Route::post('audits/{id}/mobile-sessions', [\App\Http\Controllers\Api\MobileStockAuditController::class, 'createSession']);
    Route::post('audits/{id}/mobile-sessions/{sessionId}/revoke', [\App\Http\Controllers\Api\MobileStockAuditController::class, 'revokeSession']);

    // Damaged & Expired Goods (Waste & Multi-Item Vouchers)
    Route::get('waste/stats', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'stats']);
    Route::get('waste/products', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'lookupProducts']);
    Route::get('waste/export', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'export']);
    Route::get('waste/vouchers', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'vouchers']);
    Route::get('waste/vouchers/{voucherNumber}', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'showVoucher']);
    Route::post('waste/vouchers/{voucherNumber}/approve', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'approveVoucher']);
    Route::post('waste/vouchers/{voucherNumber}/reverse', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'reverseVoucher']);
    Route::post('waste/batch', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'storeBatch']);
    Route::get('waste', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'index']);
    Route::post('waste', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'store']);
    Route::get('waste/{id}', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'show']);
    Route::put('waste/{id}/status', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'updateStatus']);
    Route::post('waste/{id}/reverse', [\App\Http\Controllers\Api\DamagedGoodsController::class, 'reverse']);

    // Product Batches & Expiry Tracking
    Route::get('batches', [\App\Http\Controllers\Api\ProductBatchController::class, 'index']);
    Route::post('batches', [\App\Http\Controllers\Api\ProductBatchController::class, 'store']);
    Route::put('batches/{id}', [\App\Http\Controllers\Api\ProductBatchController::class, 'update']);
    Route::delete('batches/{id}', [\App\Http\Controllers\Api\ProductBatchController::class, 'destroy']);
    Route::post('batches/{id}/dispose', [\App\Http\Controllers\Api\ProductBatchController::class, 'disposeToWaste']);

    // ABC Analysis & Cycle Count Schedules
    Route::get('cycle-counts/abc', [\App\Http\Controllers\Api\CycleCountController::class, 'abcAnalysis']);
    Route::get('cycle-counts', [\App\Http\Controllers\Api\CycleCountController::class, 'index']);
    Route::post('cycle-counts', [\App\Http\Controllers\Api\CycleCountController::class, 'store']);
    Route::put('cycle-counts/{id}', [\App\Http\Controllers\Api\CycleCountController::class, 'update']);
    Route::delete('cycle-counts/{id}', [\App\Http\Controllers\Api\CycleCountController::class, 'destroy']);
    Route::post('cycle-counts/{id}/run', [\App\Http\Controllers\Api\CycleCountController::class, 'runSchedule']);
});

// Temporary Single-Use Encrypted QR Mobile Stock Audit API (Scoped & Rate-Limited)
Route::prefix('mobile-audit')->group(function () {
    Route::get('preview', [\App\Http\Controllers\Api\MobileStockAuditController::class, 'preview'])
        ->middleware('throttle:60,1,mobile_audit');
    Route::post('claim', [\App\Http\Controllers\Api\MobileStockAuditController::class, 'claim'])
        ->middleware('throttle:15,1,mobile_audit_claim');
    Route::get('session', [\App\Http\Controllers\Api\MobileStockAuditController::class, 'getSession'])
        ->middleware('throttle:60,1,mobile_audit');
    Route::get('lookup', [\App\Http\Controllers\Api\MobileStockAuditController::class, 'lookup'])
        ->middleware('throttle:60,1,mobile_audit');
    Route::post('items', [\App\Http\Controllers\Api\MobileStockAuditController::class, 'saveItems'])
        ->middleware('throttle:60,1,mobile_audit');
    Route::post('submit', [\App\Http\Controllers\Api\MobileStockAuditController::class, 'submit'])
        ->middleware('throttle:60,1,mobile_audit');
});

// Ticket 12: Promotions, Discounts, Quotations & Customer Loyalty APIs
Route::middleware('auth:sanctum')->prefix('promotions')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\PromotionController::class, 'index']);
    Route::post('/evaluate', [\App\Http\Controllers\Api\PromotionController::class, 'evaluate']);
    Route::get('/{id}', [\App\Http\Controllers\Api\PromotionController::class, 'show']);

    Route::middleware(['store_manager', 'can_action:marketing_manage'])->group(function () {
        Route::post('/', [\App\Http\Controllers\Api\PromotionController::class, 'store']);
        Route::put('/{id}', [\App\Http\Controllers\Api\PromotionController::class, 'update']);
        Route::delete('/{id}', [\App\Http\Controllers\Api\PromotionController::class, 'destroy']);
        Route::post('/{id}/toggle', [\App\Http\Controllers\Api\PromotionController::class, 'toggle']);
    });
});

Route::middleware('auth:sanctum')->prefix('coupons')->group(function () {
    Route::post('/validate', [\App\Http\Controllers\Api\CouponController::class, 'validateCoupon']);
    Route::post('/redeem', [\App\Http\Controllers\Api\CouponController::class, 'redeem']);

    Route::middleware(['store_manager', 'can_action:marketing_manage'])->group(function () {
        Route::get('/', [\App\Http\Controllers\Api\CouponController::class, 'index']);
        Route::post('/', [\App\Http\Controllers\Api\CouponController::class, 'store']);
        Route::get('/{id}', [\App\Http\Controllers\Api\CouponController::class, 'show']);
        Route::put('/{id}', [\App\Http\Controllers\Api\CouponController::class, 'update']);
        Route::delete('/{id}', [\App\Http\Controllers\Api\CouponController::class, 'destroy']);
    });
});

Route::middleware('auth:sanctum')->prefix('loyalty')->group(function () {
    Route::get('/balance/{customerId}', [\App\Http\Controllers\Api\LoyaltyPointController::class, 'balance']);
    Route::get('/history/{customerId}', [\App\Http\Controllers\Api\LoyaltyPointController::class, 'history']);
    Route::post('/earn', [\App\Http\Controllers\Api\LoyaltyPointController::class, 'earn']);
    Route::post('/redeem', [\App\Http\Controllers\Api\LoyaltyPointController::class, 'redeem']);
    Route::post('/adjust', [\App\Http\Controllers\Api\LoyaltyPointController::class, 'adjust'])
        ->middleware(['store_manager', 'can_action:marketing_manage']);
});

Route::middleware(['auth:sanctum', 'store_manager', 'can_action:marketing_manage'])->prefix('quotations')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\PriceQuotationController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\PriceQuotationController::class, 'store']);
    Route::get('/{id}', [\App\Http\Controllers\Api\PriceQuotationController::class, 'show']);
    Route::put('/{id}', [\App\Http\Controllers\Api\PriceQuotationController::class, 'update']);
    Route::delete('/{id}', [\App\Http\Controllers\Api\PriceQuotationController::class, 'destroy']);
    Route::post('/{id}/convert', [\App\Http\Controllers\Api\PriceQuotationController::class, 'convert']);
    Route::post('/{id}/status', [\App\Http\Controllers\Api\PriceQuotationController::class, 'updateStatus']);
});

// Module 10 - HR: Employees, Attendance & Payroll APIs
// POS quick PIN switch remains accessible to any authenticated terminal user.
Route::middleware(['auth:sanctum', 'throttle:10,1,employees_verify_pin'])->post('employees/verify-pin', [\App\Http\Controllers\Api\EmployeeController::class, 'verifyPin']);

Route::middleware(['auth:sanctum', 'can_action:hr_manage_employees'])->prefix('employees')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\EmployeeController::class, 'index']);
    Route::get('user-options', [\App\Http\Controllers\Api\EmployeeController::class, 'userOptions']);
    Route::post('/', [\App\Http\Controllers\Api\EmployeeController::class, 'store']);
    Route::get('{id}', [\App\Http\Controllers\Api\EmployeeController::class, 'show']);
    Route::put('{id}', [\App\Http\Controllers\Api\EmployeeController::class, 'update']);
    Route::delete('{id}', [\App\Http\Controllers\Api\EmployeeController::class, 'destroy']);
    Route::get('{id}/statement', [\App\Http\Controllers\Api\EmployeeController::class, 'statement']);
});

Route::middleware(['auth:sanctum', 'can_action:hr_manage_attendance'])->prefix('attendance')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\AttendanceController::class, 'index']);
    Route::post('clock-in', [\App\Http\Controllers\Api\AttendanceController::class, 'clockIn']);
    Route::post('clock-out', [\App\Http\Controllers\Api\AttendanceController::class, 'clockOut']);
    Route::post('manual', [\App\Http\Controllers\Api\AttendanceController::class, 'storeManual']);
    Route::get('summary', [\App\Http\Controllers\Api\AttendanceController::class, 'summary']);
});

Route::middleware(['auth:sanctum', 'can_action:hr_manage_attendance'])->prefix('work-shifts')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\WorkShiftController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\WorkShiftController::class, 'store']);
    Route::put('{id}', [\App\Http\Controllers\Api\WorkShiftController::class, 'update']);
    Route::delete('{id}', [\App\Http\Controllers\Api\WorkShiftController::class, 'destroy']);
});

Route::middleware(['auth:sanctum', 'can_action:hr_manage_attendance'])->prefix('employee-leaves')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\EmployeeLeaveController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\EmployeeLeaveController::class, 'store']);
    Route::post('{id}/approve', [\App\Http\Controllers\Api\EmployeeLeaveController::class, 'approve']);
    Route::post('{id}/reject', [\App\Http\Controllers\Api\EmployeeLeaveController::class, 'reject']);
    Route::delete('{id}', [\App\Http\Controllers\Api\EmployeeLeaveController::class, 'destroy']);
});

Route::middleware(['auth:sanctum', 'can_action:hr_manage_advances'])->prefix('employee-advances')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\EmployeeAdvanceController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\EmployeeAdvanceController::class, 'store']);
    Route::post('{id}/approve', [\App\Http\Controllers\Api\EmployeeAdvanceController::class, 'approve']);
    Route::post('{id}/disburse', [\App\Http\Controllers\Api\EmployeeAdvanceController::class, 'disburse']);
    Route::post('{id}/reject', [\App\Http\Controllers\Api\EmployeeAdvanceController::class, 'reject']);
});

Route::middleware(['auth:sanctum', 'can_action:hr_manage_payroll'])->prefix('payroll')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\PayrollController::class, 'index']);
    Route::post('generate', [\App\Http\Controllers\Api\PayrollController::class, 'generate']);
    Route::post('approve-bulk', [\App\Http\Controllers\Api\PayrollController::class, 'approveBulk']);
    Route::post('pay-bulk', [\App\Http\Controllers\Api\PayrollController::class, 'payBulk']);
    Route::get('{id}', [\App\Http\Controllers\Api\PayrollController::class, 'show']);
    Route::put('{id}', [\App\Http\Controllers\Api\PayrollController::class, 'update']);
    Route::delete('{id}', [\App\Http\Controllers\Api\PayrollController::class, 'destroy']);
    Route::post('{id}/approve', [\App\Http\Controllers\Api\PayrollController::class, 'approve']);
    Route::post('{id}/pay', [\App\Http\Controllers\Api\PayrollController::class, 'pay']);
});

// Ticket 17: Granular Action-Level Permissions & Supervisor Overrides (RBAC)
Route::middleware('auth:sanctum')->prefix('rbac')->group(function () {
    Route::get('my-permissions', [\App\Http\Controllers\Api\RbacController::class, 'myPermissions']);
    Route::post('check', [\App\Http\Controllers\Api\RbacController::class, 'checkPermission']);
    Route::post('supervisor-overrides/authorize', [\App\Http\Controllers\Api\RbacController::class, 'authorizeSupervisorOverride'])->middleware('throttle:10,1,supervisor_override_rbac');
});

Route::middleware(['auth:sanctum', 'can_action:settings_manage_roles'])->prefix('rbac')->group(function () {
    Route::get('actions', [\App\Http\Controllers\Api\RbacController::class, 'actions']);
    Route::get('raci', [\App\Http\Controllers\Api\RbacController::class, 'raci']);
    Route::put('raci', [\App\Http\Controllers\Api\RbacController::class, 'updateRaci']);
    Route::post('raci/reset', [\App\Http\Controllers\Api\RbacController::class, 'resetRaci']);
    Route::get('roles', [\App\Http\Controllers\Api\RbacController::class, 'roles']);
    Route::post('roles', [\App\Http\Controllers\Api\RbacController::class, 'storeRole']);
    Route::put('roles/{id}', [\App\Http\Controllers\Api\RbacController::class, 'updateRole']);
    Route::delete('roles/{id}', [\App\Http\Controllers\Api\RbacController::class, 'destroyRole']);
    Route::get('roles/{id}/permissions', [\App\Http\Controllers\Api\RbacController::class, 'getRolePermissions']);
    Route::post('matrix', [\App\Http\Controllers\Api\RbacController::class, 'updateMatrix']);
    Route::post('toggle', [\App\Http\Controllers\Api\RbacController::class, 'togglePermission']);
    Route::get('supervisor-overrides', [\App\Http\Controllers\Api\RbacController::class, 'supervisorOverrides']);
    Route::get('fraud-alerts', [\App\Http\Controllers\Api\RbacController::class, 'fraudAlerts']);
    Route::post('fraud-alerts/{id}/resolve', [\App\Http\Controllers\Api\RbacController::class, 'resolveFraudAlert']);
    Route::post('shift-lockout/unlock', [\App\Http\Controllers\Api\RbacController::class, 'unlockShift']);
});

Route::middleware('auth:sanctum')->prefix('permissions')->group(function () {
    Route::get('my-permissions', [\App\Http\Controllers\Api\PermissionController::class, 'myPermissions']);
    Route::post('check', [\App\Http\Controllers\Api\PermissionController::class, 'checkPermission']);
    Route::post('supervisor-override', [\App\Http\Controllers\Api\PermissionController::class, 'authorizeSupervisorOverride'])->middleware('throttle:10,1,supervisor_override');
});

Route::middleware(['auth:sanctum', 'can_action:settings_manage_roles'])->prefix('permissions')->group(function () {
    Route::get('actions', [\App\Http\Controllers\Api\PermissionController::class, 'actions']);
    Route::get('raci', [\App\Http\Controllers\Api\PermissionController::class, 'raci']);
    Route::put('raci', [\App\Http\Controllers\Api\PermissionController::class, 'updateRaci']);
    Route::post('raci/reset', [\App\Http\Controllers\Api\PermissionController::class, 'resetRaci']);
    Route::get('roles', [\App\Http\Controllers\Api\PermissionController::class, 'roles']);
    Route::post('roles', [\App\Http\Controllers\Api\PermissionController::class, 'storeRole']);
    Route::put('roles/{id}', [\App\Http\Controllers\Api\PermissionController::class, 'updateRole']);
    Route::delete('roles/{id}', [\App\Http\Controllers\Api\PermissionController::class, 'destroyRole']);
    Route::get('roles/{id}/permissions', [\App\Http\Controllers\Api\PermissionController::class, 'getRolePermissions']);
    Route::post('matrix', [\App\Http\Controllers\Api\PermissionController::class, 'updateMatrix']);
    Route::post('toggle', [\App\Http\Controllers\Api\PermissionController::class, 'togglePermission']);
    Route::get('supervisor-overrides', [\App\Http\Controllers\Api\PermissionController::class, 'supervisorOverrides']);
    Route::get('fraud-alerts', [\App\Http\Controllers\Api\PermissionController::class, 'fraudAlerts']);
    Route::post('fraud-alerts/{id}/resolve', [\App\Http\Controllers\Api\PermissionController::class, 'resolveFraudAlert']);
    Route::post('shift-lockout/unlock', [\App\Http\Controllers\Api\PermissionController::class, 'unlockShift']);
});

// Protected action testing routes guarded by can_action middleware (local/testing only)
if (app()->environment(['local', 'testing'])) {
    Route::middleware('auth:sanctum')->prefix('rbac-test')->group(function () {
        Route::middleware('can_action:void_item_after_print')->post('void-item', function () {
            return response()->json(['success' => true, 'message' => 'تم إلغاء الصنف بنجاح']);
        });
        Route::middleware('can_action:reprint_receipt')->post('reprint-receipt', function () {
            return response()->json(['success' => true, 'message' => 'تم إعادة طباعة الإيصال بنجاح']);
        });
        Route::middleware('can_action:open_cash_drawer_manual')->post('open-drawer', function () {
            return response()->json(['success' => true, 'message' => 'تم فتح درج النقدية بنجاح']);
        });
        Route::middleware('can_action:apply_custom_discount')->post('custom-discount', function () {
            return response()->json(['success' => true, 'message' => 'تم تطبيق الخصم بنجاح']);
        });
        Route::middleware('can_action:view_cost_price')->get('cost-price', function () {
            return response()->json(['success' => true, 'cost_price' => 150.00]);
        });
        Route::middleware('can_action:edit_completed_invoice')->post('edit-invoice', function () {
            return response()->json(['success' => true, 'message' => 'تم تعديل الفاتورة بنجاح']);
        });
        Route::middleware('can_action:override_credit_limit')->post('override-credit', function () {
            return response()->json(['success' => true, 'message' => 'تم تجاوز الحد الائتماني بنجاح']);
        });
        Route::middleware('can_action:delete_transaction')->delete('delete-transaction', function () {
            return response()->json(['success' => true, 'message' => 'تم حذف المعاملة بنجاح']);
        });
    });
}

// Module 11 - Delivery Agents & Courier Logistics APIs
Route::middleware('auth:sanctum')->prefix('delivery')->group(function () {
    // Mobile Driver View
    Route::get('driver/orders', [\App\Http\Controllers\Api\DeliveryController::class, 'driverOrders']);
    Route::post('driver/orders/{id}/status', [\App\Http\Controllers\Api\DeliveryController::class, 'driverUpdateStatus']);

    // Dispatch & Administration
    Route::middleware(['store_manager', 'can_action:delivery_manage'])->group(function () {
        Route::get('stats', [\App\Http\Controllers\Api\DeliveryController::class, 'stats']);

        // Agents Directory
        Route::get('agents', [\App\Http\Controllers\Api\DeliveryController::class, 'agents']);
        Route::post('agents', [\App\Http\Controllers\Api\DeliveryController::class, 'storeAgent']);
        Route::get('agents/{id}', [\App\Http\Controllers\Api\DeliveryController::class, 'showAgent']);
        Route::put('agents/{id}', [\App\Http\Controllers\Api\DeliveryController::class, 'updateAgent']);
        Route::delete('agents/{id}', [\App\Http\Controllers\Api\DeliveryController::class, 'destroyAgent']);

        // Orders & Dispatch
        Route::get('orders', [\App\Http\Controllers\Api\DeliveryController::class, 'orders']);
        Route::post('orders', [\App\Http\Controllers\Api\DeliveryController::class, 'storeOrder']);
        Route::get('orders/available-invoices', [\App\Http\Controllers\Api\DeliveryController::class, 'availableInvoices']);
        Route::get('orders/{id}', [\App\Http\Controllers\Api\DeliveryController::class, 'showOrder']);
        Route::put('orders/{id}', [\App\Http\Controllers\Api\DeliveryController::class, 'updateOrder']);
        Route::post('orders/{id}/assign', [\App\Http\Controllers\Api\DeliveryController::class, 'assignOrder']);
        Route::post('orders/{id}/status', [\App\Http\Controllers\Api\DeliveryController::class, 'updateOrderStatus']);

        // Cash Collection & Safe Reconciliation
        Route::get('settlements', [\App\Http\Controllers\Api\DeliveryController::class, 'settlements']);
        Route::post('settlements', [\App\Http\Controllers\Api\DeliveryController::class, 'settleCash']);
    });
});

// Module 09 - Suppliers Directory & Purchasing Management APIs
Route::middleware(['auth:sanctum', 'store_manager', 'can_action:purchases_manage'])->prefix('suppliers')->group(function () {
    Route::get('summary/kpis', [\App\Http\Controllers\Api\SupplierController::class, 'summaryKPIs']);
    Route::get('/', [\App\Http\Controllers\Api\SupplierController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\SupplierController::class, 'store']);
    Route::get('{id}', [\App\Http\Controllers\Api\SupplierController::class, 'show']);
    Route::put('{id}', [\App\Http\Controllers\Api\SupplierController::class, 'update']);
    Route::delete('{id}', [\App\Http\Controllers\Api\SupplierController::class, 'destroy']);
    Route::get('{id}/statement', [\App\Http\Controllers\Api\SupplierController::class, 'statement']);
});

Route::middleware(['auth:sanctum', 'store_manager', 'can_action:purchases_manage'])->prefix('purchases')->group(function () {
    // Invoices
    Route::get('invoices', [\App\Http\Controllers\Api\PurchaseInvoiceController::class, 'index']);
    Route::post('invoices', [\App\Http\Controllers\Api\PurchaseInvoiceController::class, 'store']);
    Route::post('invoices/margin-alerts', [\App\Http\Controllers\Api\PurchaseInvoiceController::class, 'checkMarginAlerts']);
    Route::get('invoices/{id}', [\App\Http\Controllers\Api\PurchaseInvoiceController::class, 'show']);

    // Returns
    Route::get('returns', [\App\Http\Controllers\Api\PurchaseReturnController::class, 'index']);
    Route::post('returns', [\App\Http\Controllers\Api\PurchaseReturnController::class, 'store']);
    Route::get('returns/{id}', [\App\Http\Controllers\Api\PurchaseReturnController::class, 'show']);

    // Payments
    Route::get('payments', [\App\Http\Controllers\Api\SupplierPaymentController::class, 'index']);
    Route::post('payments', [\App\Http\Controllers\Api\SupplierPaymentController::class, 'store']);
    Route::get('payments/{id}', [\App\Http\Controllers\Api\SupplierPaymentController::class, 'show']);
});

// Ticket 13: Maintenance, Repair Operations & Warranty Tracking APIs
Route::get('maintenance-tickets/track/{ticketNumber}', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'track'])
    ->middleware('throttle:10,1,public_ticket_track');
Route::get('warranties/check', [\App\Http\Controllers\Api\WarrantyController::class, 'check'])
    ->middleware('throttle:10,1,public_warranty_check');

Route::middleware(['auth:sanctum', 'can_action:maintenance_manage'])->prefix('maintenance-tickets')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'index']);
    Route::get('/stats', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'stats']);
    Route::post('/', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'store']);
    Route::get('/{id}', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'show']);
    Route::put('/{id}', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'update']);
    Route::delete('/{id}', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'destroy']);
    Route::post('/{id}/status', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'updateStatus']);
    Route::post('/{id}/parts', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'addPart']);
    Route::delete('/{id}/parts/{partId}', [\App\Http\Controllers\Api\MaintenanceTicketController::class, 'removePart']);
});

Route::middleware(['auth:sanctum', 'can_action:maintenance_manage'])->prefix('warranties')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\WarrantyController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\WarrantyController::class, 'store']);
    Route::get('/policies', [\App\Http\Controllers\Api\WarrantyController::class, 'listPolicies']);
    Route::post('/policies', [\App\Http\Controllers\Api\WarrantyController::class, 'storePolicy']);
    Route::put('/policies/{id}', [\App\Http\Controllers\Api\WarrantyController::class, 'updatePolicy']);
    Route::delete('/policies/{id}', [\App\Http\Controllers\Api\WarrantyController::class, 'deletePolicy']);
    Route::get('/{id}', [\App\Http\Controllers\Api\WarrantyController::class, 'show']);
    Route::put('/{id}', [\App\Http\Controllers\Api\WarrantyController::class, 'update']);
    Route::post('/{id}/claim', [\App\Http\Controllers\Api\WarrantyController::class, 'claim']);
});

// Ticket 14: Kitchen Display System (KDS) APIs
Route::middleware(['auth:sanctum', 'can_action:kds_manage'])->prefix('kds')->group(function () {
    Route::get('orders', [\App\Http\Controllers\Api\KdsController::class, 'index']);
    Route::get('stream', [\App\Http\Controllers\Api\KdsController::class, 'stream']);
    Route::get('stats', [\App\Http\Controllers\Api\KdsController::class, 'stats']);
    Route::post('orders', [\App\Http\Controllers\Api\KdsController::class, 'store']);
    Route::get('orders/{id}', [\App\Http\Controllers\Api\KdsController::class, 'show']);
    Route::put('orders/{id}/status', [\App\Http\Controllers\Api\KdsController::class, 'updateStatus']);
    Route::post('orders/{id}/bump', [\App\Http\Controllers\Api\KdsController::class, 'bump']);
    Route::post('orders/{id}/recall', [\App\Http\Controllers\Api\KdsController::class, 'recall']);
    Route::put('items/{itemId}/status', [\App\Http\Controllers\Api\KdsController::class, 'updateItemStatus']);
});

// Ticket 15: Digital Services, Airtime & Utility Bills APIs
Route::middleware(['auth:sanctum', 'can_action:digital_services_manage'])->prefix('digital-wallets')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\DigitalWalletController::class, 'index']);
    Route::get('/stats', [\App\Http\Controllers\Api\DigitalWalletController::class, 'stats']);
    Route::get('/topups', [\App\Http\Controllers\Api\DigitalWalletController::class, 'listTopups']);
    Route::post('/', [\App\Http\Controllers\Api\DigitalWalletController::class, 'store']);
    Route::get('/{id}', [\App\Http\Controllers\Api\DigitalWalletController::class, 'show']);
    Route::put('/{id}', [\App\Http\Controllers\Api\DigitalWalletController::class, 'update']);
    Route::delete('/{id}', [\App\Http\Controllers\Api\DigitalWalletController::class, 'destroy']);
    Route::post('/{id}/topup', [\App\Http\Controllers\Api\DigitalWalletController::class, 'topUp']);
    Route::post('/{id}/transfer', [\App\Http\Controllers\Api\DigitalWalletController::class, 'transfer']);
    Route::get('/{id}/deductions', [\App\Http\Controllers\Api\DigitalWalletController::class, 'listDeductions']);
    Route::post('/{id}/deductions', [\App\Http\Controllers\Api\DigitalWalletController::class, 'recordDeduction']);
});

Route::middleware('auth:sanctum')->prefix('digital-services')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\DigitalServiceController::class, 'index']);
    Route::post('/transactions/execute', [\App\Http\Controllers\Api\DigitalServiceController::class, 'executeTransaction']);

    Route::middleware('can_action:digital_services_manage')->group(function () {
        Route::post('/', [\App\Http\Controllers\Api\DigitalServiceController::class, 'store']);
        Route::get('/transactions', [\App\Http\Controllers\Api\DigitalServiceController::class, 'listTransactions']);
        Route::get('/{id}', [\App\Http\Controllers\Api\DigitalServiceController::class, 'show']);
        Route::put('/{id}', [\App\Http\Controllers\Api\DigitalServiceController::class, 'update']);
        Route::delete('/{id}', [\App\Http\Controllers\Api\DigitalServiceController::class, 'destroy']);
    });
});

// Ticket 16: WhatsApp Automation & Customer Engagement APIs
Route::middleware(['auth:sanctum'])->prefix('whatsapp')->group(function () {
    Route::post('send-invoice', [\App\Http\Controllers\Api\WhatsAppController::class, 'sendInvoiceReceipt']);
});

Route::middleware(['auth:sanctum', 'store_manager'])->prefix('whatsapp')->group(function () {
    // Config diagnostics (no secrets returned)
    Route::get('config-status', [\App\Http\Controllers\Api\WhatsAppController::class, 'configStatus']);

    // Sessions & QR Pairing
    Route::get('sessions', [\App\Http\Controllers\Api\WhatsAppController::class, 'listSessions']);
    Route::post('sessions', [\App\Http\Controllers\Api\WhatsAppController::class, 'storeSession']);
    Route::post('sessions/{id}/qr', [\App\Http\Controllers\Api\WhatsAppController::class, 'generateQr']);
    Route::post('sessions/{id}/sync-status', [\App\Http\Controllers\Api\WhatsAppController::class, 'syncSessionStatus']);
    Route::post('sessions/{id}/connect', [\App\Http\Controllers\Api\WhatsAppController::class, 'connectSession']);
    Route::post('sessions/{id}/disconnect', [\App\Http\Controllers\Api\WhatsAppController::class, 'disconnectSession']);
    Route::get('sessions/{id}/webhook-info', [\App\Http\Controllers\Api\WhatsAppController::class, 'sessionWebhookInfo'])->whereNumber('id');
    Route::post('sessions/{id}/webhook-secret', [\App\Http\Controllers\Api\WhatsAppController::class, 'updateSessionWebhookSecret'])->whereNumber('id');
    Route::patch('sessions/{id}/role', [\App\Http\Controllers\Api\WhatsAppController::class, 'updateSessionRole'])->whereNumber('id');
    Route::delete('sessions/{id}', [\App\Http\Controllers\Api\WhatsAppController::class, 'destroySession']);

    // Templates
    Route::get('templates', [\App\Http\Controllers\Api\WhatsAppController::class, 'listTemplates']);
    Route::post('templates', [\App\Http\Controllers\Api\WhatsAppController::class, 'storeTemplate']);
    Route::post('templates/seed-defaults', [\App\Http\Controllers\Api\WhatsAppController::class, 'seedDefaultTemplates']);
    Route::put('templates/{id}', [\App\Http\Controllers\Api\WhatsAppController::class, 'updateTemplate']);
    Route::delete('templates/{id}', [\App\Http\Controllers\Api\WhatsAppController::class, 'destroyTemplate']);

    // Opt-out / DND List
    Route::get('opt-outs', [\App\Http\Controllers\Api\WhatsAppController::class, 'listOptOuts']);
    Route::post('opt-outs', [\App\Http\Controllers\Api\WhatsAppController::class, 'storeOptOut']);
    Route::delete('opt-outs/{id}', [\App\Http\Controllers\Api\WhatsAppController::class, 'destroyOptOut']);

    // Two-Way Inbox & AI Auto-Reply
    Route::get('inbox/conversations', [\App\Http\Controllers\Api\WhatsAppInboxController::class, 'listConversations']);
    Route::get('inbox/conversations/{id}', [\App\Http\Controllers\Api\WhatsAppInboxController::class, 'showConversation'])->whereNumber('id');
    Route::post('inbox/conversations/{id}/reply', [\App\Http\Controllers\Api\WhatsAppInboxController::class, 'replyToConversation'])->whereNumber('id');
    Route::patch('inbox/conversations/{id}', [\App\Http\Controllers\Api\WhatsAppInboxController::class, 'updateConversation'])->whereNumber('id');

    // Tenant Automation Settings
    Route::get('automation-settings', [\App\Http\Controllers\Api\WhatsAppInboxController::class, 'getAutomationSettings']);
    Route::post('automation-settings', [\App\Http\Controllers\Api\WhatsAppInboxController::class, 'updateAutomationSettings']);

    // Direct Messages & Triggers
    Route::post('send', [\App\Http\Controllers\Api\WhatsAppController::class, 'sendMessage']);
    Route::post('send-debt-reminder', [\App\Http\Controllers\Api\WhatsAppController::class, 'sendDebtReminder']);

    // Campaigns & Broadcasts
    Route::get('campaigns', [\App\Http\Controllers\Api\WhatsAppController::class, 'listCampaigns']);
    Route::post('campaigns', [\App\Http\Controllers\Api\WhatsAppController::class, 'storeCampaign']);
    Route::post('campaigns/{id}/launch', [\App\Http\Controllers\Api\WhatsAppController::class, 'launchCampaign']);
    Route::post('campaigns/{id}/cancel', [\App\Http\Controllers\Api\WhatsAppController::class, 'cancelCampaign']);

    // Delivery Logs & Stats
    Route::get('logs', [\App\Http\Controllers\Api\WhatsAppController::class, 'listLogs']);
    Route::post('logs/resend', [\App\Http\Controllers\Api\WhatsAppController::class, 'resendLogs']);
    Route::get('stats', [\App\Http\Controllers\Api\WhatsAppController::class, 'stats']);
});

// Ticket 18: Comprehensive Reports & Analytics Engine
Route::middleware(['auth:sanctum', 'can_action:reports_view_financial'])->prefix('reports')->group(function () {
    Route::get('dashboard-summary', [\App\Http\Controllers\Api\ReportEngineController::class, 'dashboardSummary']);
    Route::get('sales', [\App\Http\Controllers\Api\ReportEngineController::class, 'sales']);
    Route::get('purchases', [\App\Http\Controllers\Api\ReportEngineController::class, 'purchases']);
    Route::get('inventory', [\App\Http\Controllers\Api\ReportEngineController::class, 'inventory']);
    Route::get('treasury', [\App\Http\Controllers\Api\ReportEngineController::class, 'treasury']);
    Route::get('customers', [\App\Http\Controllers\Api\ReportEngineController::class, 'customers']);
    Route::get('suppliers', [\App\Http\Controllers\Api\ReportEngineController::class, 'suppliers']);
    Route::get('employees', [\App\Http\Controllers\Api\ReportEngineController::class, 'employees']);
    Route::get('couriers', [\App\Http\Controllers\Api\ReportEngineController::class, 'couriers']);
    Route::get('promotions', [\App\Http\Controllers\Api\ReportEngineController::class, 'promotions']);
    Route::get('pnl', [\App\Http\Controllers\Api\ReportEngineController::class, 'pnl']);
    Route::get('export', [\App\Http\Controllers\Api\ReportEngineController::class, 'export']);
});

// Ticket 19: Nova AI Assistant & Operational Automation
Route::middleware(['auth:sanctum', 'store_manager', 'throttle:30,1'])->prefix('nova')->group(function () {
    Route::post('voice-command', [\App\Http\Controllers\Api\NovaAiController::class, 'voiceCommand']);
    Route::middleware('throttle:15,1')->group(function () {
        Route::post('chat', [\App\Http\Controllers\Api\NovaAiController::class, 'chat']);
        Route::post('query', [\App\Http\Controllers\Api\NovaAiController::class, 'chat']);
        Route::post('generate-po', [\App\Http\Controllers\Api\NovaAiController::class, 'generatePurchaseOrder']);
        Route::post('ocr-document', [\App\Http\Controllers\Api\NovaAiController::class, 'ocrDocument']);
        Route::post('ocr-document/{id}/convert', [\App\Http\Controllers\Api\NovaAiController::class, 'convertOcrToPurchaseInvoice']);
    });
    Route::get('replenishment-suggestions', [\App\Http\Controllers\Api\NovaAiController::class, 'replenishmentSuggestions']);
    Route::get('anomalies', [\App\Http\Controllers\Api\NovaAiController::class, 'anomalies']);
    Route::get('logs', [\App\Http\Controllers\Api\NovaAiController::class, 'listLogs']);
    Route::post('logs/{id}/feedback', [\App\Http\Controllers\Api\NovaAiController::class, 'giveFeedback']);
});

// Saqr 3D Companion Live Voice AI (OpenAI Realtime / ElevenLabs Realtime / Gemini Live)
Route::middleware(['auth:sanctum'])->prefix('saqr/voice')->group(function () {
    Route::get('status', [\App\Http\Controllers\Api\SaqrVoiceController::class, 'status']);
    Route::post('session', [\App\Http\Controllers\Api\SaqrVoiceController::class, 'startSession']);
    Route::post('session/{id}/finish', [\App\Http\Controllers\Api\SaqrVoiceController::class, 'finishSession']);
    Route::post('tool', [\App\Http\Controllers\Api\SaqrVoiceController::class, 'executeTool']);
});

// Operational Notifications & Unified Multi-Channel Hub (In-App + Web Push + WhatsApp)
Route::middleware(['auth:sanctum'])->prefix('notifications')->group(function () {
    Route::get('overview', [\App\Http\Controllers\Api\NotificationController::class, 'overview']);
    Route::get('stream', [\App\Http\Controllers\Api\NotificationController::class, 'stream'])->middleware('throttle:12,1,notif_stream');
    Route::get('/', [\App\Http\Controllers\Api\NotificationController::class, 'index']);
    Route::post('read-all', [\App\Http\Controllers\Api\NotificationController::class, 'markAllRead']);
    Route::delete('clear-read', [\App\Http\Controllers\Api\NotificationController::class, 'clearRead']);
    Route::post('{id}/read', [\App\Http\Controllers\Api\NotificationController::class, 'markRead'])->whereNumber('id');
    Route::delete('{id}', [\App\Http\Controllers\Api\NotificationController::class, 'destroy'])->whereNumber('id');
    Route::get('events', [\App\Http\Controllers\Api\NotificationController::class, 'events']);
    Route::middleware(['store_manager'])->group(function () {
        Route::put('events/{code}', [\App\Http\Controllers\Api\NotificationController::class, 'updateEvent']);
        Route::delete('events/{code}', [\App\Http\Controllers\Api\NotificationController::class, 'resetEvent']);
        Route::post('events/{code}/test', [\App\Http\Controllers\Api\NotificationController::class, 'testEvent']);
    });
    Route::get('vapid-public-key', [\App\Http\Controllers\Api\NotificationController::class, 'vapidPublicKey']);
    Route::get('preferences', [\App\Http\Controllers\Api\NotificationController::class, 'preferences']);
    Route::put('preferences', [\App\Http\Controllers\Api\NotificationController::class, 'updatePreferences']);
    Route::post('push-subscriptions', [\App\Http\Controllers\Api\NotificationController::class, 'storePushSubscription']);
    Route::delete('push-subscriptions', [\App\Http\Controllers\Api\NotificationController::class, 'destroyPushSubscription']);
    Route::post('test', [\App\Http\Controllers\Api\NotificationController::class, 'sendTest'])->middleware('throttle:5,1,notif_test');
});

// Unified Templates Center APIs (variables catalog, real-data preview, revisions & rollback)
Route::middleware(['auth:sanctum'])->prefix('templates')->group(function () {
    Route::get('meta', [\App\Http\Controllers\Api\TemplateCenterController::class, 'meta']);
    Route::get('preview-sample', [\App\Http\Controllers\Api\TemplateCenterController::class, 'previewSample']);
    Route::get('revisions', [\App\Http\Controllers\Api\TemplateCenterController::class, 'revisions']);
    Route::middleware(['store_manager'])->group(function () {
        Route::post('revisions/{id}/restore', [\App\Http\Controllers\Api\TemplateCenterController::class, 'restoreRevision'])->whereNumber('id');
    });
});

// Multi-Branch Management APIs
Route::middleware(['auth:sanctum'])->prefix('branches')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\BranchController::class, 'index']);

    Route::middleware(['store_manager', 'can_action:settings_general'])->group(function () {
        Route::post('/', [\App\Http\Controllers\Api\BranchController::class, 'store']);
        Route::put('/{id}', [\App\Http\Controllers\Api\BranchController::class, 'update'])->whereNumber('id');
        Route::delete('/{id}', [\App\Http\Controllers\Api\BranchController::class, 'destroy'])->whereNumber('id');
    });
});
