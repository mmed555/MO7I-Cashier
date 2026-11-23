<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

Route::get('/products', [\App\Http\Controllers\ProductController::class, 'index']);

// Theme & Settings APIs
Route::get('theme/active', [\App\Http\Controllers\ThemeController::class, 'active']);
Route::apiResource('themes', \App\Http\Controllers\ThemeController::class);

Route::get('settings', [\App\Http\Controllers\SystemSettingController::class, 'index']);
Route::post('settings', [\App\Http\Controllers\SystemSettingController::class, 'update']);

// Auth APIs
Route::post('auth/login', [\App\Http\Controllers\AuthController::class, 'login']);
Route::post('auth/verify-otp', [\App\Http\Controllers\AuthController::class, 'verifyOtp']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('auth/me', [\App\Http\Controllers\AuthController::class, 'me']);
    Route::post('auth/logout', [\App\Http\Controllers\AuthController::class, 'logout']);
});

// Offline Sync APIs
Route::post('sync/batch', [\App\Http\Controllers\Api\SyncController::class, 'batch']);

// Billing & Subscription Webhooks
Route::post('webhooks/stripe', [\App\Http\Controllers\Api\BillingWebhookController::class, 'handleStripe']);
Route::post('webhooks/paymob', [\App\Http\Controllers\Api\BillingWebhookController::class, 'handlePaymob']);

// Tenant Management APIs
Route::apiResource('tenants', \App\Http\Controllers\TenantController::class);

// Phase 2 Super Admin APIs
Route::apiResource('plans', \App\Http\Controllers\PlanController::class);
Route::apiResource('feedbacks', \App\Http\Controllers\FeedbackController::class);
Route::apiResource('system-pages', \App\Http\Controllers\SystemPageController::class);
Route::apiResource('page-sections', \App\Http\Controllers\PageSectionController::class);
Route::get('analytics', [\App\Http\Controllers\AnalyticsController::class, 'index']);
Route::get('system-health', [\App\Http\Controllers\SystemHealthController::class, 'index']);

// Module 02 - Sales Management APIs
Route::prefix('sales')->group(function () {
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
    Route::post('returns', [\App\Http\Controllers\Api\SalesController::class, 'storeReturn']);
    
    // Price Checker
    Route::get('price-check/{barcode?}', [\App\Http\Controllers\Api\SalesController::class, 'priceCheck']);
});

// Module 03 - Customer Management APIs
Route::prefix('customers')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\CustomerController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\CustomerController::class, 'store']);
    Route::get('/payments/monthly', [\App\Http\Controllers\Api\CustomerController::class, 'monthlyPayments']);
    Route::get('/analytics/dormant', [\App\Http\Controllers\Api\CustomerController::class, 'dormantAnalytics']);
    Route::get('/{id}', [\App\Http\Controllers\Api\CustomerController::class, 'show']);
    Route::put('/{id}', [\App\Http\Controllers\Api\CustomerController::class, 'update']);
    Route::delete('/{id}', [\App\Http\Controllers\Api\CustomerController::class, 'destroy']);
    Route::post('/{id}/collect', [\App\Http\Controllers\Api\CustomerController::class, 'collect']);
    Route::get('/{id}/statement', [\App\Http\Controllers\Api\CustomerController::class, 'statement']);
    Route::post('/{id}/postpone', [\App\Http\Controllers\Api\CustomerController::class, 'postponePayment']);
});

// Module 11 - Treasury & Safes Management APIs
Route::prefix('treasury')->group(function () {
    Route::get('dashboard', [\App\Http\Controllers\Api\TreasuryController::class, 'dashboard']);
    Route::get('safes', [\App\Http\Controllers\Api\TreasuryController::class, 'listSafes']);
    Route::post('safes', [\App\Http\Controllers\Api\TreasuryController::class, 'storeSafe']);
    Route::put('safes/{id}', [\App\Http\Controllers\Api\TreasuryController::class, 'updateSafe']);
    Route::get('transactions', [\App\Http\Controllers\Api\TreasuryController::class, 'listTransactions']);
    Route::get('vouchers', [\App\Http\Controllers\Api\TreasuryController::class, 'listVouchers']);
    Route::post('vouchers', [\App\Http\Controllers\Api\TreasuryController::class, 'storeVoucher']);
    Route::get('transfers', [\App\Http\Controllers\Api\TreasuryController::class, 'listTransfers']);
    Route::post('transfers', [\App\Http\Controllers\Api\TreasuryController::class, 'storeTransfer']);
    Route::post('transfers/{id}/confirm', [\App\Http\Controllers\Api\TreasuryController::class, 'confirmTransfer']);
    Route::post('transfers/{id}/reject', [\App\Http\Controllers\Api\TreasuryController::class, 'rejectTransfer']);
    Route::get('categories', [\App\Http\Controllers\Api\TreasuryController::class, 'categories']);
    Route::post('expense-categories', [\App\Http\Controllers\Api\TreasuryController::class, 'storeExpenseCategory']);
    Route::get('expenses', [\App\Http\Controllers\Api\TreasuryController::class, 'listExpenses']);
    Route::post('expenses', [\App\Http\Controllers\Api\TreasuryController::class, 'storeExpense']);
    Route::post('drawer/open-log', [\App\Http\Controllers\Api\TreasuryController::class, 'logDrawerOpen']);
    Route::get('drawer/logs', [\App\Http\Controllers\Api\TreasuryController::class, 'listDrawerOpenLogs']);
    Route::get('drawer/status', [\App\Http\Controllers\Api\TreasuryController::class, 'getPosDrawerStatus']);
    Route::post('drawer/safe-drop', [\App\Http\Controllers\Api\TreasuryController::class, 'executeSafeDrop']);
    Route::get('change-requests', [\App\Http\Controllers\Api\TreasuryController::class, 'listChangeRequests']);
    Route::post('change-requests', [\App\Http\Controllers\Api\TreasuryController::class, 'storeChangeRequest']);
    Route::post('change-requests/{id}/fulfill', [\App\Http\Controllers\Api\TreasuryController::class, 'fulfillChangeRequest']);
    Route::post('change-requests/{id}/reject', [\App\Http\Controllers\Api\TreasuryController::class, 'rejectChangeRequest']);
    Route::post('shifts/close-reconciliation', [\App\Http\Controllers\Api\TreasuryController::class, 'closeShiftReconciliation']);
});

// Module 11-F - Double-Entry Accounting & General Ledger APIs
Route::prefix('accounting')->group(function () {
    Route::get('chart-of-accounts', [\App\Http\Controllers\Api\AccountingController::class, 'chartOfAccounts']);
    Route::post('chart-of-accounts', [\App\Http\Controllers\Api\AccountingController::class, 'storeAccount']);
    Route::put('chart-of-accounts/{id}', [\App\Http\Controllers\Api\AccountingController::class, 'updateAccount']);
    Route::delete('chart-of-accounts/{id}', [\App\Http\Controllers\Api\AccountingController::class, 'destroyAccount']);

    Route::get('journal-entries', [\App\Http\Controllers\Api\AccountingController::class, 'listJournalEntries']);
    Route::post('journal-entries', [\App\Http\Controllers\Api\AccountingController::class, 'storeJournalEntry']);
    Route::get('journal-entries/{id}', [\App\Http\Controllers\Api\AccountingController::class, 'showJournalEntry']);

    Route::get('trial-balance', [\App\Http\Controllers\Api\AccountingController::class, 'trialBalance']);
    Route::get('income-statement', [\App\Http\Controllers\Api\AccountingController::class, 'incomeStatement']);
    Route::get('balance-sheet', [\App\Http\Controllers\Api\AccountingController::class, 'balanceSheet']);
    Route::get('general-ledger/{accountId}', [\App\Http\Controllers\Api\AccountingController::class, 'generalLedger']);
    Route::get('zakat-and-tax', [\App\Http\Controllers\Api\AccountingController::class, 'zakatAndTax']);
    Route::post('zakat/post-entry', [\App\Http\Controllers\Api\AccountingController::class, 'postZakatEntry']);
    Route::post('fiscal-years/lock', [\App\Http\Controllers\Api\AccountingController::class, 'lockFiscalPeriod']);
});

// Module 10 - HR: Employees, Attendance & Payroll APIs
Route::prefix('employees')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\EmployeeController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\EmployeeController::class, 'store']);
    Route::post('verify-pin', [\App\Http\Controllers\Api\EmployeeController::class, 'verifyPin']);
    Route::get('{id}', [\App\Http\Controllers\Api\EmployeeController::class, 'show']);
    Route::put('{id}', [\App\Http\Controllers\Api\EmployeeController::class, 'update']);
    Route::delete('{id}', [\App\Http\Controllers\Api\EmployeeController::class, 'destroy']);
    Route::get('{id}/statement', [\App\Http\Controllers\Api\EmployeeController::class, 'statement']);
});

Route::prefix('attendance')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\AttendanceController::class, 'index']);
    Route::post('clock-in', [\App\Http\Controllers\Api\AttendanceController::class, 'clockIn']);
    Route::post('clock-out', [\App\Http\Controllers\Api\AttendanceController::class, 'clockOut']);
    Route::post('manual', [\App\Http\Controllers\Api\AttendanceController::class, 'storeManual']);
    Route::get('summary', [\App\Http\Controllers\Api\AttendanceController::class, 'summary']);
});

Route::prefix('employee-advances')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\EmployeeAdvanceController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\Api\EmployeeAdvanceController::class, 'store']);
    Route::post('{id}/disburse', [\App\Http\Controllers\Api\EmployeeAdvanceController::class, 'disburse']);
    Route::post('{id}/reject', [\App\Http\Controllers\Api\EmployeeAdvanceController::class, 'reject']);
});

Route::prefix('payroll')->group(function () {
    Route::get('/', [\App\Http\Controllers\Api\PayrollController::class, 'index']);
    Route::post('generate', [\App\Http\Controllers\Api\PayrollController::class, 'generate']);
    Route::get('{id}', [\App\Http\Controllers\Api\PayrollController::class, 'show']);
    Route::post('{id}/approve', [\App\Http\Controllers\Api\PayrollController::class, 'approve']);
    Route::post('{id}/pay', [\App\Http\Controllers\Api\PayrollController::class, 'pay']);
});

