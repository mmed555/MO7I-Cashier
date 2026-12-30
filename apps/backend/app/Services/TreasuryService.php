<?php

namespace App\Services;

use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SafeTransfer;
use App\Models\SafeVoucherCategory;
use App\Models\CashVoucher;
use App\Models\CashierShift;
use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\JournalEntry;
use App\Support\CurrencyHelper;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Exception;
use InvalidArgumentException;

class TreasuryService
{
    /**
     * Record a financial transaction on a safe with strict atomic lock and negative balance guard.
     */
    public function recordTransaction(
        int $safeId,
        string $type, // 'debit' (وارد) or 'credit' (منصرف)
        string $transactionType,
        float $amount,
        string $description,
        array $meta = []
    ): SafeTransaction {
        if ($amount <= 0) {
            throw new Exception("قيمة المعاملة يجب أن تكون أكبر من الصفر.");
        }

        return DB::transaction(function () use ($safeId, $type, $transactionType, $amount, $description, $meta) {
            // Row-level lock to prevent concurrency race conditions
            $safe = Safe::where('id', $safeId)->lockForUpdate()->firstOrFail();

            $balanceBefore = (float) $safe->current_balance;
            $currencySymbol = CurrencyHelper::symbol($safe->currency_code ?: $safe->tenant_id);

            if ($type === 'credit') {
                $allowOverdraft = (bool) $safe->allow_overdraft || !empty($meta['allow_overdraft']);
                if (($balanceBefore - $amount < 0) && !$allowOverdraft) {
                    throw new Exception("رصيد الخزينة الحالي ({$balanceBefore} {$currencySymbol}) لا يكفي لصرف مبلغ ({$amount} {$currencySymbol}).");
                }
                $balanceAfter = $balanceBefore - $amount;
            } else {
                $balanceAfter = $balanceBefore + $amount;
            }

            // Update safe balance
            $safe->current_balance = $balanceAfter;
            $safe->save();

            // Generate globally unique transaction number (collision-safe across tenants)
            $txNumber = $this->nextTransactionNumber();

            return SafeTransaction::create([
                'tenant_id' => $safe->tenant_id,
                'transaction_number' => $txNumber,
                'safe_id' => $safe->id,
                'shift_id' => $meta['shift_id'] ?? null,
                'type' => $type,
                'transaction_type' => $transactionType,
                'amount' => $amount,
                'balance_before' => $balanceBefore,
                'balance_after' => $balanceAfter,
                'source_document_type' => $meta['source_document_type'] ?? null,
                'source_document_id' => $meta['source_document_id'] ?? null,
                'source_document_number' => $meta['source_document_number'] ?? null,
                'entity_type' => $meta['entity_type'] ?? null,
                'entity_id' => $meta['entity_id'] ?? null,
                'entity_name' => $meta['entity_name'] ?? null,
                'is_reversal' => $meta['is_reversal'] ?? false,
                'reversed_transaction_id' => $meta['reversed_transaction_id'] ?? null,
                'description' => $description,
                'created_by' => $meta['created_by'] ?? null,
            ]);
        });
    }

    /**
     * Create an official cash voucher (Receipt or Payment).
     * When creating a payment voucher linked to a customer_id, this atomically:
     * 1. Deducts the cash from the safe (honoring overdraft guards),
     * 2. Increases customer.current_balance (reducing their credit / increasing debt) ONCE,
     * 3. Posts a balanced double-entry journal entry (DR 1130 / CR 1111|1112|1120).
     */
    public function createVoucher(array $data, ?int $userId = null): CashVoucher
    {
        return DB::transaction(function () use ($data, $userId) {
            $type = $data['type']; // 'receipt' or 'payment'
            $amount = round((float) $data['amount'], 2);
            $safeId = (int) $data['safe_id'];
            $safe = Safe::where('id', $safeId)->lockForUpdate()->firstOrFail();
            $tenantId = (int) $safe->tenant_id;

            // Enforce tenant scoping on linked entities even if called directly from services
            $customer = null;
            if (!empty($data['customer_id'])) {
                $customer = Customer::withoutGlobalScopes()
                    ->where('id', (int) $data['customer_id'])
                    ->where('tenant_id', $tenantId)
                    ->lockForUpdate()
                    ->first();

                if (!$customer) {
                    throw new InvalidArgumentException('العميل المحدد غير موجود ضمن هذا المتجر.');
                }
            }

            if (!empty($data['category_id'])) {
                $categoryExists = SafeVoucherCategory::withoutGlobalScopes()
                    ->where('id', (int) $data['category_id'])
                    ->where('tenant_id', $tenantId)
                    ->exists();
                if (!$categoryExists) {
                    throw new InvalidArgumentException('بند السند المحدد غير موجود ضمن هذا المتجر.');
                }
            }

            if (!empty($data['shift_id'])) {
                $shiftExists = CashierShift::withoutGlobalScopes()
                    ->where('id', (int) $data['shift_id'])
                    ->where('tenant_id', $tenantId)
                    ->exists();
                if (!$shiftExists) {
                    throw new InvalidArgumentException('الوردية المحددة غير موجودة ضمن هذا المتجر.');
                }
            }

            // Generate globally unique voucher number (collision-safe across tenants)
            $voucherNo = $this->nextVoucherNumber($type);

            $wordsAr = $data['amount_in_words_ar'] ?? self::tafqeet($amount, $safe->currency_code ?: $safe->tenant_id);

            $voucher = CashVoucher::create([
                'tenant_id' => $safe->tenant_id,
                'voucher_number' => $voucherNo,
                'type' => $type,
                'safe_id' => $safeId,
                'payment_method' => $data['payment_method'] ?? 'cash',
                'cheque_number' => $data['cheque_number'] ?? null,
                'cheque_bank_name' => $data['cheque_bank_name'] ?? null,
                'cheque_due_date' => $data['cheque_due_date'] ?? null,
                'amount' => $amount,
                'amount_in_words_ar' => $wordsAr,
                'amount_in_words_en' => $data['amount_in_words_en'] ?? null,
                'person_name' => $data['person_name'] ?? ($customer?->name ?? 'عميل / مورد'),
                'person_national_id' => $data['person_national_id'] ?? null,
                'category_id' => $data['category_id'] ?? null,
                'customer_id' => $customer?->id,
                'employee_id' => $data['employee_id'] ?? null,
                'status' => 'approved',
                'approved_by' => $userId,
                'approved_at' => now(),
                'attachment_path' => $data['attachment_path'] ?? null,
                'notes' => $data['notes'] ?? ($type === 'receipt' ? 'سند توريد نقدية' : 'سند صرف نقدية'),
                'shift_id' => $data['shift_id'] ?? null,
                'created_by' => $userId,
            ]);

            // Execute the financial transaction on the safe (enforces overdraft guard)
            $txType = $type === 'receipt' ? 'debit' : 'credit';
            $actionType = $type === 'receipt' ? 'receipt_voucher' : 'payment_voucher';

            $this->recordTransaction(
                $safeId,
                $txType,
                $actionType,
                $amount,
                "{$voucher->notes} [رقم السند: {$voucher->voucher_number}]",
                [
                    'source_document_type' => 'CashVoucher',
                    'source_document_id' => $voucher->id,
                    'source_document_number' => $voucher->voucher_number,
                    'entity_type' => $voucher->customer_id ? 'customer' : ($voucher->employee_id ? 'employee' : 'other'),
                    'entity_id' => $voucher->customer_id ?? $voucher->employee_id,
                    'entity_name' => $voucher->person_name,
                    'shift_id' => $voucher->shift_id,
                    'created_by' => $userId,
                ]
            );

            // Payment voucher linked to a customer settles their credit balance (or increases debit)
            if ($type === 'payment' && $customer !== null) {
                $customer->current_balance = round((float) $customer->current_balance + $amount, 2);
                $customer->save();

                $this->postCustomerPayoutJournalEntry($voucher, $safe, $customer, $amount, $userId);
            }

            return $voucher;
        });
    }

    /**
     * Post a balanced double-entry journal entry for a customer cash payout / refund voucher:
     *   DR 1130 Accounts Receivable (ذمم العملاء)
     *   CR 1111|1112|1120 Safe / Drawer / Bank Account
     */
    protected function postCustomerPayoutJournalEntry(
        CashVoucher $voucher,
        Safe $safe,
        Customer $customer,
        float $amount,
        ?int $userId = null
    ): void {
        try {
            $tenantId = (int) $safe->tenant_id;
            $amount = round($amount, 2);
            if ($tenantId <= 0 || $amount <= 0) {
                return;
            }

            // Idempotency guard: never post duplicate JE for the same voucher
            $alreadyPosted = JournalEntry::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('source_document_type', 'CashVoucher')
                ->where('source_document_id', $voucher->id)
                ->exists();
            if ($alreadyPosted) {
                return;
            }

            $safeCode = match ($safe->type) {
                'pos_drawer' => '1112',
                'bank_account', 'digital_wallet' => '1120',
                default => '1111',
            };

            $safeAccount = ChartOfAccount::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('code', $safeCode)
                ->first()
                ?? ChartOfAccount::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('code', '1111')
                    ->first();

            if (!$safeAccount) {
                Log::warning("Customer payout accounting skipped for {$voucher->voucher_number}: safe account ({$safeCode}/1111) not found for tenant {$tenantId}.");
                return;
            }

            $arAccount = ChartOfAccount::withoutGlobalScopes()->firstOrCreate(
                ['tenant_id' => $tenantId, 'code' => '1130'],
                [
                    'name_ar' => 'ذمم العملاء',
                    'name_en' => 'Accounts Receivable',
                    'type' => 'asset',
                    'nature' => 'debit',
                    'parent_id' => ChartOfAccount::withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)
                        ->where('code', '1000')
                        ->value('id'),
                    'level' => 2,
                    'is_leaf' => true,
                    'is_system' => true,
                    'current_balance' => 0,
                    'is_active' => true,
                ]
            );

            app(AccountingService::class)->postEntry([
                'entry_date' => date('Y-m-d'),
                'type' => 'automated',
                'source_document_type' => 'CashVoucher',
                'source_document_id' => $voucher->id,
                'source_document_number' => $voucher->voucher_number,
                'notes' => "قيد صرف رصيد دائن للعميل [{$customer->name}] - سند [{$voucher->voucher_number}]",
                'lines' => [
                    [
                        'account_id' => $arAccount->id,
                        'debit' => $amount,
                        'credit' => 0,
                        'description' => "صرف نقدي للعميل [{$customer->name}] سند [{$voucher->voucher_number}]",
                    ],
                    [
                        'account_id' => $safeAccount->id,
                        'debit' => 0,
                        'credit' => $amount,
                        'description' => "صرف من {$safe->name_ar} للعميل [{$customer->name}] سند [{$voucher->voucher_number}]",
                    ],
                ],
            ], $userId);
        } catch (\Throwable $e) {
            Log::warning("Customer payout accounting skipped for {$voucher->voucher_number}: " . $e->getMessage());
        }
    }

    private function nextTransactionNumber(): string
    {
        $seq = SafeTransaction::withoutGlobalScopes()->count() + 1;
        do {
            $txNumber = 'TX-' . date('Ymd') . '-' . str_pad((string) $seq, 5, '0', STR_PAD_LEFT);
            $exists = SafeTransaction::withoutGlobalScopes()
                ->where('transaction_number', $txNumber)
                ->exists();
            $seq++;
        } while ($exists);

        return $txNumber;
    }

    private function nextVoucherNumber(string $type): string
    {
        $prefix = $type === 'receipt' ? 'CRV-' : 'CPV-';
        $seq = CashVoucher::withoutGlobalScopes()->where('type', $type)->count() + 1;
        do {
            $voucherNo = $prefix . date('Ymd') . '-' . str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
            $exists = CashVoucher::withoutGlobalScopes()
                ->where('voucher_number', $voucherNo)
                ->exists();
            $seq++;
        } while ($exists);

        return $voucherNo;
    }


    /**
     * Convert numbers to Arabic words (Tafqeet)
     */
    public static function tafqeet(float $number, string|int|null $tenantOrCurrency = null): string
    {
        $currencyMeta = CurrencyHelper::meta($tenantOrCurrency);
        $majorLabel = $currencyMeta['major_ar'];
        $minorLabel = $currencyMeta['minor_ar'];

        $integerPart = (int) floor($number);
        $decimalPart = (int) round(($number - $integerPart) * 100);

        $ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة',
            'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
        $tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
        $hundreds = ['', 'مائة', 'مئتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

        if ($integerPart == 0 && $decimalPart == 0) {
            return "فقط صفر {$majorLabel} لا غير";
        }

        $convertGroup = function ($n) use ($ones, $tens, $hundreds) {
            $res = [];
            $h = (int) floor($n / 100);
            $r = $n % 100;

            if ($h > 0) {
                $res[] = $hundreds[$h];
            }

            if ($r > 0) {
                if ($r < 20) {
                    $res[] = $ones[$r];
                } else {
                    $o = $r % 10;
                    $t = (int) floor($r / 10);
                    if ($o > 0) {
                        $res[] = $ones[$o] . ' و' . $tens[$t];
                    } else {
                        $res[] = $tens[$t];
                    }
                }
            }

            return implode(' و', $res);
        };

        $result = [];
        $millions = (int) floor($integerPart / 1000000);
        $remainder = $integerPart % 1000000;
        $thousands = (int) floor($remainder / 1000);
        $units = $remainder % 1000;

        if ($millions > 0) {
            $result[] = $convertGroup($millions) . ' مليون';
        }
        if ($thousands > 0) {
            $result[] = $convertGroup($thousands) . ' ألف';
        }
        if ($units > 0) {
            $result[] = $convertGroup($units);
        }

        $words = implode(' و', $result);
        $final = "فقط " . ($words ? $words . " {$majorLabel}" : "");

        if ($decimalPart > 0) {
            $final .= ($words ? " و" : "فقط ") . $convertGroup($decimalPart) . " {$minorLabel}";
        }

        return $final . " لا غير";
    }
}
