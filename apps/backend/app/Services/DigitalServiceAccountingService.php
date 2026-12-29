<?php

namespace App\Services;

use App\Models\ChartOfAccount;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Models\DigitalWalletDeduction;
use App\Models\Safe;
use Illuminate\Support\Facades\Log;

class DigitalServiceAccountingService
{
    public function __construct(
        protected AccountingService $accountingService,
    ) {
    }

    /**
     * Post a balanced double-entry journal entry for a direct digital service execution
     * or an e-wallet receive/send transfer.
     *
     * Direction 'out' (bill payment, recharge card, e-wallet transfer out):
     *   Dr Safe (amount + fee) / Cr 1125 Digital Wallets (amount) / Cr 4105 Commission Revenue (fee)
     *
     * Direction 'in' (e-wallet receive / cash-out for customer):
     *   Dr 1125 Digital Wallets (amount)
     *   Cr Safe (cashAmount, if > 0)
     *   Cr 1130 Accounts Receivable (customerCreditAmount, if > 0)
     *   Cr 4105 Commission Revenue (fee, if > 0)
     */
    public function postTransactionEntry(
        DigitalServiceTransaction $transaction,
        DigitalWallet $wallet,
        ?Safe $safe,
        ?int $tenantId,
        string $direction,
        float $serviceAmount,
        float $customerFee,
        float $cashAmount,
        ?int $userId = null,
        float $customerCreditAmount = 0.0,
    ): void {
        try {
            if (!$tenantId || $serviceAmount <= 0) {
                return;
            }

            $serviceAmount = round($serviceAmount, 2);
            $customerFee = round(max(0.0, $customerFee), 2);
            $cashAmount = round(max(0.0, $cashAmount), 2);
            $customerCreditAmount = round(max(0.0, $customerCreditAmount), 2);

            $walletAccount = $this->resolveWalletAssetAccount($tenantId);
            $safeAccount = $safe ? $this->resolveSafeAccount($safe) : null;
            if ($cashAmount > 0 && !$safeAccount) {
                return;
            }

            $lines = [];

            if ($direction === 'in') {
                // Customer sent money into wallet; shop settles via cash-out and/or customer account credit
                $lines[] = [
                    'account_id' => $walletAccount->id,
                    'debit' => $serviceAmount,
                    'credit' => 0,
                    'description' => "استقبال رصيد داخل محفظة [{$wallet->name}] مرجع [{$transaction->transaction_ref}]",
                ];

                if ($cashAmount > 0 && $safeAccount) {
                    $lines[] = [
                        'account_id' => $safeAccount->id,
                        'debit' => 0,
                        'credit' => $cashAmount,
                        'description' => "صرف نقدي لعميل مقابل استقبال محفظة [{$wallet->name}] من {$safe->name_ar}",
                    ];
                }

                if ($customerCreditAmount > 0) {
                    $arAccount = $this->resolveAccountsReceivableAccount($tenantId);
                    $lines[] = [
                        'account_id' => $arAccount->id,
                        'debit' => 0,
                        'credit' => $customerCreditAmount,
                        'description' => "إيداع في حساب عميل مقابل استقبال محفظة [{$wallet->name}] مرجع [{$transaction->transaction_ref}]",
                    ];
                }
            } else {
                // Shop sent/paid from wallet; customer pays cash (amount + fee)
                if ($cashAmount > 0 && $safeAccount) {
                    $lines[] = [
                        'account_id' => $safeAccount->id,
                        'debit' => $cashAmount,
                        'credit' => 0,
                        'description' => "تحصيل نقدي لعملية رقمية [{$wallet->name}] إلى {$safe->name_ar}",
                    ];
                }

                $lines[] = [
                    'account_id' => $walletAccount->id,
                    'debit' => 0,
                    'credit' => $serviceAmount,
                    'description' => "صرف رصيد من محفظة [{$wallet->name}] مرجع [{$transaction->transaction_ref}]",
                ];
            }

            if ($customerFee > 0) {
                $revAccount = $this->resolveCommissionRevenueAccount($tenantId);
                $lines[] = [
                    'account_id' => $revAccount->id,
                    'debit' => 0,
                    'credit' => $customerFee,
                    'description' => "رسوم / عمولة عملية رقمية مرجع [{$transaction->transaction_ref}]",
                ];
            }

            if (count($lines) >= 2) {
                $this->accountingService->postEntry([
                    'entry_date' => date('Y-m-d'),
                    'type' => 'automated',
                    'source_document_type' => 'DigitalServiceTransaction',
                    'source_document_id' => $transaction->id,
                    'source_document_number' => $transaction->transaction_ref,
                    'notes' => $direction === 'in'
                        ? "قيد استقبال محفظة [{$transaction->transaction_ref}]"
                        : "قيد عملية خدمات رقمية [{$transaction->transaction_ref}]",
                    'lines' => $lines,
                ], $userId);
            }
        } catch (\Throwable $e) {
            Log::warning("Digital transaction accounting skipped for {$transaction->transaction_ref}: " . $e->getMessage());
        }
    }

    public function resolveDefaultSafe(?int $safeId = null): ?Safe
    {
        if ($safeId) {
            return Safe::whereKey($safeId)->lockForUpdate()->first();
        }

        return Safe::where('type', 'pos_drawer')->where('status', 'active')->lockForUpdate()->first()
            ?? Safe::where('type', 'main_safe')->where('status', 'active')->lockForUpdate()->first()
            ?? Safe::where('status', 'active')->lockForUpdate()->first();
    }

    protected function resolveWalletAssetAccount(int $tenantId): ChartOfAccount
    {
        return ChartOfAccount::firstOrCreate(
            ['tenant_id' => $tenantId, 'code' => '1125'],
            [
                'name_ar' => 'أرصدة محافظ الخدمات الرقمية',
                'name_en' => 'Digital Service Wallets',
                'type' => 'asset',
                'nature' => 'debit',
                'parent_id' => ChartOfAccount::where('code', '1000')->value('id'),
                'level' => 2,
                'is_leaf' => true,
                'is_system' => true,
                'current_balance' => 0,
                'is_active' => true,
            ]
        );
    }

    protected function resolveCommissionRevenueAccount(int $tenantId): ChartOfAccount
    {
        return ChartOfAccount::firstOrCreate(
            ['tenant_id' => $tenantId, 'code' => '4105'],
            [
                'name_ar' => 'إيراد عمولات الخدمات الرقمية',
                'name_en' => 'Digital Services Commission Revenue',
                'type' => 'revenue',
                'nature' => 'credit',
                'parent_id' => ChartOfAccount::where('code', '4000')->value('id'),
                'level' => 2,
                'is_leaf' => true,
                'is_system' => true,
                'current_balance' => 0,
                'is_active' => true,
            ]
        );
    }

    /**
     * Reuse existing Accounts Receivable code '1130' (matching SalesController)
     * so it does not collide with '1120' (Banks & Wallets) from EnsureTenantDefaultsService.
     */
    protected function resolveAccountsReceivableAccount(int $tenantId): ChartOfAccount
    {
        return ChartOfAccount::firstOrCreate(
            ['tenant_id' => $tenantId, 'code' => '1130'],
            [
                'name_ar' => 'ذمم العملاء',
                'name_en' => 'Accounts Receivable',
                'type' => 'asset',
                'nature' => 'debit',
                'parent_id' => ChartOfAccount::where('code', '1000')->value('id'),
                'level' => 2,
                'is_leaf' => true,
                'is_system' => true,
                'current_balance' => 0,
                'is_active' => true,
            ]
        );
    }

    /**
     * Post a balanced double-entry journal entry when a machine installment or
     * monthly target shortfall penalty is deducted from a wallet balance.
     *
     * Dr 5199 Machine Fees & Installments Expense (amount)
     * Cr 1125 Digital Service Wallets Asset (amount)
     */
    public function postDeductionEntry(
        DigitalWalletDeduction $deduction,
        DigitalWallet $wallet,
        ?int $tenantId,
        ?int $userId = null,
    ): void {
        try {
            $amount = round((float) $deduction->amount, 2);
            if (!$tenantId || $amount <= 0) {
                return;
            }

            $walletAccount = $this->resolveWalletAssetAccount($tenantId);
            $expenseAccount = $this->resolveMachineFeesExpenseAccount($tenantId);
            $isPenalty = $deduction->deduction_type === 'target_penalty';
            $label = $isPenalty
                ? "غرامة عدم تحقيق تارجت ماكينة [{$wallet->name}] فترة [{$deduction->period_key}]"
                : "قسط ماكينة دفع [{$wallet->name}] فترة [{$deduction->period_key}]";

            $this->accountingService->postEntry([
                'entry_date' => $deduction->deducted_at?->format('Y-m-d') ?? date('Y-m-d'),
                'type' => 'automated',
                'source_document_type' => 'DigitalWalletDeduction',
                'source_document_id' => $deduction->id,
                'source_document_number' => ($isPenalty ? 'TRG-' : 'INS-') . $deduction->id,
                'notes' => $label,
                'lines' => [
                    [
                        'account_id' => $expenseAccount->id,
                        'debit' => $amount,
                        'credit' => 0,
                        'description' => $label,
                    ],
                    [
                        'account_id' => $walletAccount->id,
                        'debit' => 0,
                        'credit' => $amount,
                        'description' => "خصم من رصيد ماكينة [{$wallet->name}] فترة [{$deduction->period_key}]",
                    ],
                ],
            ], $userId);
        } catch (\Throwable $e) {
            Log::warning("Digital wallet deduction accounting skipped for deduction #{$deduction->id}: " . $e->getMessage());
        }
    }

    protected function resolveMachineFeesExpenseAccount(int $tenantId): ChartOfAccount
    {
        return ChartOfAccount::firstOrCreate(
            ['tenant_id' => $tenantId, 'code' => '5199'],
            [
                'name_ar' => 'مصروف أقساط ورسوم ماكينات الدفع',
                'name_en' => 'Payment Machine Fees & Installments',
                'type' => 'expense',
                'nature' => 'debit',
                'parent_id' => ChartOfAccount::where('code', '5000')->value('id'),
                'level' => 2,
                'is_leaf' => true,
                'is_system' => true,
                'current_balance' => 0,
                'is_active' => true,
            ]
        );
    }

    protected function resolveSafeAccount(Safe $safe): ?ChartOfAccount
    {
        $safeCode = match ($safe->type) {
            'pos_drawer' => '1112',
            'bank_account', 'digital_wallet' => '1120',
            default => '1111',
        };

        return ChartOfAccount::where('code', $safeCode)->first()
            ?? ChartOfAccount::where('code', '1111')->first();
    }
}
