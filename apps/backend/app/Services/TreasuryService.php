<?php

namespace App\Services;

use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SafeTransfer;
use App\Models\CashVoucher;
use App\Models\Expense;
use App\Support\CurrencyHelper;
use Illuminate\Support\Facades\DB;
use Exception;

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

            // Generate unique transaction number
            $count = SafeTransaction::count() + 1;
            $txNumber = 'TX-' . date('Ymd') . '-' . str_pad($count, 5, '0', STR_PAD_LEFT);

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
     * Create an official cash voucher (Receipt or Payment)
     */
    public function createVoucher(array $data, ?int $userId = null): CashVoucher
    {
        return DB::transaction(function () use ($data, $userId) {
            $type = $data['type']; // 'receipt' or 'payment'
            $amount = (float) $data['amount'];
            $safeId = (int) $data['safe_id'];
            $safe = Safe::findOrFail($safeId);

            // Generate voucher number
            $prefix = $type === 'receipt' ? 'CRV-' : 'CPV-';
            $count = CashVoucher::where('type', $type)->count() + 1;
            $voucherNo = $prefix . date('Ymd') . '-' . str_pad($count, 4, '0', STR_PAD_LEFT);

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
                'person_name' => $data['person_name'] ?? 'عميل / مورد',
                'person_national_id' => $data['person_national_id'] ?? null,
                'category_id' => $data['category_id'] ?? null,
                'customer_id' => $data['customer_id'] ?? null,
                'employee_id' => $data['employee_id'] ?? null,
                'status' => 'approved',
                'approved_by' => $userId,
                'approved_at' => now(),
                'attachment_path' => $data['attachment_path'] ?? null,
                'notes' => $data['notes'] ?? ($type === 'receipt' ? 'سند توريد نقدية' : 'سند صرف نقدية'),
                'shift_id' => $data['shift_id'] ?? null,
                'created_by' => $userId,
            ]);

            // Execute the financial transaction on the safe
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

            return $voucher;
        });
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
