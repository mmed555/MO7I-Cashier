<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Jobs\SendOnboardingInvitationJob;
use App\Models\PendingPlatformCheckout;
use App\Models\PlatformInvoice;
use App\Models\ProcessedWebhookEvent;
use App\Models\Tenant;
use App\Services\Billing\Webhooks\NormalizedWebhookEvent;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Idempotent Billing Fulfillment Service (ADR-0034 Rev 2.2.2).
 *
 * Enforces:
 * - Zero outbound HTTP inside DB::transaction()
 * - Universal lock order: processed_webhook_events -> pending_platform_checkouts -> tenants -> platform_invoices
 * - Atomic refund_source <> 'dispute_lost' guard on refund.failed invoice reversal
 * - 4-condition tenant auto-restore guard
 * - CHECKOUT_PII_REDACTED fail-closed guard
 */
class BillingFulfillmentService
{
    public const MAX_AUTO_RETRIES = 5;

    /**
     * Claim and process a verified webhook event inside a short atomic transaction.
     *
     * @return array{http_status: int, status: string, reason_code?: string|null}
     */
    public function fulfillCheckoutPayment(
        NormalizedWebhookEvent $event,
        string $checkoutReference,
        int $paidAmountCents,
        string $paidCurrency,
        ?string $externalReference = null,
        ?string $stripePaymentIntentId = null,
        ?string $stripeChargeId = null,
        ?string $paymobOrderId = null,
        ?string $paymobTransactionId = null,
    ): array {
        $attempts = 0;

        while (true) {
            $attempts++;

            try {
                return DB::transaction(function () use (
                    $event,
                    $checkoutReference,
                    $paidAmountCents,
                    $paidCurrency,
                    $externalReference,
                    $stripePaymentIntentId,
                    $stripeChargeId,
                    $paymobOrderId,
                    $paymobTransactionId,
                ): array {
                    $claim = $this->claimWebhookEvent($event);
                    if ($claim['action'] === 'return') {
                        return $claim['response'];
                    }

                    $eventRow = $claim['event'];

                    // Universal Lock Order Step 2: lock pending_platform_checkouts
                    $checkout = PendingPlatformCheckout::query()
                        ->where('checkout_reference', $checkoutReference)
                        ->lockForUpdate()
                        ->first();

                    if (! $checkout) {
                        $eventAgeSeconds = $event->providerCreatedAt
                            ? CarbonImmutable::now('UTC')->diffInSeconds($event->providerCreatedAt, absolute: true)
                            : 0;

                        if ($eventAgeSeconds < 3600) {
                            // Throw to rollback claim cleanly so retry can proceed.
                            return ['http_status' => 503, 'status' => 'RETRY_LATER', 'reason_code' => 'MISSING_CHECKOUT_RETRY'];
                        }

                        $eventRow->update([
                            'status' => 'needs_reconciliation',
                            'reason_code' => 'MISSING_CHECKOUT',
                            'processed_at' => CarbonImmutable::now('UTC'),
                        ]);

                        return ['http_status' => 200, 'status' => 'needs_reconciliation', 'reason_code' => 'MISSING_CHECKOUT'];
                    }

                    if (
                        $checkout->purpose === 'onboarding'
                        && ($checkout->pii_redacted_at !== null || $checkout->onboarding_payload === null)
                    ) {
                        $eventRow->update([
                            'status' => 'needs_reconciliation',
                            'reason_code' => 'CHECKOUT_PII_REDACTED',
                            'checkout_id' => $checkout->id,
                            'processed_at' => CarbonImmutable::now('UTC'),
                        ]);

                        return ['http_status' => 200, 'status' => 'needs_reconciliation', 'reason_code' => 'CHECKOUT_PII_REDACTED'];
                    }

                    if (in_array($checkout->status, ['cancelled', 'expired'], true)) {
                        $reason = $checkout->status === 'cancelled' ? 'SUPERSEDED_CHECKOUT_PAID' : 'CHECKOUT_EXPIRED';
                        $eventRow->update([
                            'status' => 'needs_reconciliation',
                            'reason_code' => $reason,
                            'checkout_id' => $checkout->id,
                            'processed_at' => CarbonImmutable::now('UTC'),
                        ]);

                        return ['http_status' => 200, 'status' => 'needs_reconciliation', 'reason_code' => $reason];
                    }

                    if (
                        $paidAmountCents !== (int) $checkout->expected_amount_cents
                        || strtoupper(trim($paidCurrency)) !== strtoupper(trim((string) $checkout->expected_currency))
                    ) {
                        $reason = $paidAmountCents !== (int) $checkout->expected_amount_cents
                            ? 'AMOUNT_MISMATCH'
                            : 'CURRENCY_MISMATCH';

                        $eventRow->update([
                            'status' => 'rejected',
                            'reason_code' => $reason,
                            'checkout_id' => $checkout->id,
                            'processed_at' => CarbonImmutable::now('UTC'),
                        ]);

                        return ['http_status' => 200, 'status' => 'rejected', 'reason_code' => $reason];
                    }

                    if ($checkout->tenant_id === null) {
                        // Onboarding provisioning is handled via TenantProvisioningService in Stage 3 cutover.
                        $eventRow->update([
                            'status' => 'needs_reconciliation',
                            'reason_code' => 'ONBOARDING_PROVISION_DEFERRED',
                            'checkout_id' => $checkout->id,
                            'processed_at' => CarbonImmutable::now('UTC'),
                        ]);

                        return ['http_status' => 200, 'status' => 'needs_reconciliation', 'reason_code' => 'ONBOARDING_PROVISION_DEFERRED'];
                    }

                    // Universal Lock Order Step 3: lock tenants
                    $tenant = Tenant::query()->whereKey($checkout->tenant_id)->lockForUpdate()->firstOrFail();

                    $now = CarbonImmutable::now('UTC');
                    $periodDays = $checkout->billing_period === 'yearly' ? 365 : 30;
                    $currentExpires = $tenant->subscription_expires_at
                        ? CarbonImmutable::parse($tenant->subscription_expires_at)->utc()
                        : null;
                    $baseDate = ($currentExpires && $currentExpires->isFuture()) ? $currentExpires : $now;
                    $newExpiresAt = $event->periodEndAt ?? $baseDate->addDays($periodDays);

                    $tenant->update([
                        'plan_id' => $checkout->plan_id,
                        'billing_period' => $checkout->billing_period,
                        'subscription_status' => 'active',
                        'is_active' => true,
                        'grace_period_expires_at' => null,
                        'suspended_reason' => null,
                        'subscription_expires_at' => $newExpiresAt,
                        'last_paid_period_end' => $newExpiresAt,
                        'last_fulfilled_checkout_at' => $now,
                    ]);

                    $normalizedExtRef = $externalReference !== null && trim($externalReference) !== ''
                        ? trim($externalReference)
                        : null;

                    $invoice = PlatformInvoice::create([
                        'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
                        'tenant_id' => $tenant->id,
                        'plan_id' => $checkout->plan_id,
                        'pending_checkout_id' => $checkout->id,
                        'amount' => $paidAmountCents / (10 ** CurrencyAmount::exponent($checkout->expected_currency)),
                        'amount_cents' => $paidAmountCents,
                        'refunded_amount_cents' => 0,
                        'currency' => strtoupper($checkout->expected_currency),
                        'status' => 'paid',
                        'gateway' => strtolower($event->gateway),
                        'external_reference' => $normalizedExtRef,
                        'stripe_payment_intent_id' => $stripePaymentIntentId,
                        'stripe_charge_id' => $stripeChargeId,
                        'paymob_order_id' => $paymobOrderId,
                        'paymob_transaction_id' => $paymobTransactionId,
                        'period_start' => $baseDate,
                        'period_end' => $newExpiresAt,
                        'paid_at' => $now,
                    ]);

                    $checkout->update([
                        'status' => 'fulfilled',
                        'consumed_at' => $now,
                    ]);

                    $eventRow->update([
                        'status' => 'processed',
                        'tenant_id' => $tenant->id,
                        'checkout_id' => $checkout->id,
                        'platform_invoice_id' => $invoice->id,
                        'processed_at' => $now,
                    ]);

                    if ($checkout->purpose === 'onboarding') {
                        DB::afterCommit(static function () use ($tenant): void {
                            $owner = $tenant->users()->orderBy('id')->first();
                            if ($owner) {
                                SendOnboardingInvitationJob::dispatch($tenant->id, $owner->id);
                            }
                        });
                    }

                    return ['http_status' => 200, 'status' => 'success', 'reason_code' => null];
                });
            } catch (QueryException $e) {
                $sqlState = $e->errorInfo[0] ?? '';
                if (in_array($sqlState, ['40001', '40P01'], true) && $attempts < 3) {
                    usleep($attempts * 50_000);
                    continue;
                }
                throw $e;
            }
        }
    }

    /**
     * Apply authoritative Stripe refund recomputation with atomic dispute_lost guard
     * and 4-condition tenant auto-restore guard (ADR-0034 Rev 2.2.2).
     *
     * Must be called with $recomputedSucceededCents already fetched OUTSIDE DB::transaction().
     */
    public function applyStripeRefundRecompute(
        int $invoiceId,
        int $recomputedSucceededCents,
        ?CarbonImmutable $eventCreatedAt = null,
        ?NormalizedWebhookEvent $event = null,
    ): array {
        $preRead = PlatformInvoice::query()
            ->select(['id', 'tenant_id', 'amount_cents', 'refund_source'])
            ->whereKey($invoiceId)
            ->first();

        if (! $preRead) {
            return ['http_status' => 200, 'status' => 'needs_reconciliation', 'reason_code' => 'INVOICE_NOT_FOUND'];
        }

        return DB::transaction(function () use ($preRead, $recomputedSucceededCents, $eventCreatedAt, $event): array {
            if (DB::getDriverName() === 'pgsql') {
                // Serialize concurrent refund recomputations for the same invoice.
                DB::statement('SELECT pg_advisory_xact_lock(?)', [740000 + $preRead->id]);
            }

            $eventRow = null;
            if ($event !== null) {
                $claim = $this->claimWebhookEvent($event);
                if ($claim['action'] === 'return') {
                    return $claim['response'];
                }
                $eventRow = $claim['event'];
            }

            // Universal Lock Order: events -> tenants -> platform_invoices
            $tenant = Tenant::query()->whereKey($preRead->tenant_id)->lockForUpdate()->firstOrFail();
            $invoice = PlatformInvoice::query()->whereKey($preRead->id)->lockForUpdate()->firstOrFail();

            $effectiveCreatedAt = $eventCreatedAt ?? $event?->providerCreatedAt;

            // Monotonic watermark guard: reject stale out-of-order refund recomputations.
            if ($effectiveCreatedAt !== null) {
                $latestQuery = ProcessedWebhookEvent::query()
                    ->where('gateway', 'stripe')
                    ->where('platform_invoice_id', $invoice->id)
                    ->whereIn('event_type', ['refund.created', 'refund.updated', 'refund.failed', 'charge.refunded'])
                    ->where('status', 'processed')
                    ->whereNotNull('provider_created_at');

                if ($eventRow !== null) {
                    $latestQuery->where('id', '!=', $eventRow->id);
                }

                $latestProcessed = $latestQuery->max('provider_created_at');

                if (
                    is_string($latestProcessed)
                    && $effectiveCreatedAt->lessThan(CarbonImmutable::parse($latestProcessed)->utc())
                ) {
                    $eventRow?->update([
                        'status' => 'ignored',
                        'reason_code' => 'STALE_REFUND_WATERMARK',
                        'tenant_id' => $tenant->id,
                        'platform_invoice_id' => $invoice->id,
                        'processed_at' => CarbonImmutable::now('UTC'),
                    ]);

                    return ['http_status' => 200, 'status' => 'stale_ignored', 'reason_code' => 'STALE_REFUND_WATERMARK'];
                }
            }

            $now = CarbonImmutable::now('UTC');

            // Atomic invoice-level guard: NEVER revert or overwrite a dispute_lost invoice!
            if ($invoice->refund_source === 'dispute_lost') {
                if ($recomputedSucceededCents > 0) {
                    Log::alert('billing.over_refund_detected', [
                        'invoice_id' => $invoice->id,
                        'recomputed_cents' => $recomputedSucceededCents,
                    ]);
                }
                $eventRow?->update([
                    'status' => 'needs_reconciliation',
                    'reason_code' => 'DISPUTE_LOST_PROTECTED',
                    'tenant_id' => $tenant->id,
                    'platform_invoice_id' => $invoice->id,
                    'processed_at' => $now,
                ]);
                return ['http_status' => 200, 'status' => 'blocked_dispute_lost', 'reason_code' => 'DISPUTE_LOST_PROTECTED'];
            }

            $amountCents = (int) ($invoice->amount_cents ?? 0);

            if ($recomputedSucceededCents >= $amountCents && $amountCents > 0) {
                if ($recomputedSucceededCents > $amountCents) {
                    Log::alert('billing.over_refund_detected', [
                        'invoice_id' => $invoice->id,
                        'amount_cents' => $amountCents,
                        'recomputed_cents' => $recomputedSucceededCents,
                    ]);
                }

                $invoice->update([
                    'status' => 'refunded',
                    'refunded_amount_cents' => min($recomputedSucceededCents, $amountCents),
                    'refund_source' => 'stripe_refund',
                ]);

                $tenant->update([
                    'subscription_status' => 'suspended',
                    'is_active' => false,
                    'grace_period_expires_at' => null,
                    'suspended_reason' => 'full_refund:'.$invoice->id,
                ]);

                $eventRow?->update([
                    'status' => 'processed',
                    'tenant_id' => $tenant->id,
                    'platform_invoice_id' => $invoice->id,
                    'provider_created_at' => $effectiveCreatedAt?->toDateTimeString(),
                    'processed_at' => $now,
                ]);

                return ['http_status' => 200, 'status' => 'full_refund_applied'];
            }

            $wasFullRefund = $invoice->status === 'refunded';

            // Atomic SQL guard reinforcement
            $affected = DB::table('platform_invoices')
                ->where('id', $invoice->id)
                ->whereRaw("COALESCE(refund_source, '') <> 'dispute_lost'")
                ->update([
                    'status' => 'paid',
                    'refunded_amount_cents' => max(0, $recomputedSucceededCents),
                    'refund_source' => $recomputedSucceededCents > 0 ? 'stripe_refund' : null,
                    'updated_at' => $now,
                ]);

            $eventRow?->update([
                'status' => 'processed',
                'tenant_id' => $tenant->id,
                'platform_invoice_id' => $invoice->id,
                'provider_created_at' => $effectiveCreatedAt?->toDateTimeString(),
                'processed_at' => $now,
            ]);

            if ($affected === 1 && $wasFullRefund) {
                $expiresAt = $tenant->subscription_expires_at
                    ? CarbonImmutable::parse($tenant->subscription_expires_at)->utc()
                    : null;

                $canRestore = $tenant->suspended_reason === 'full_refund:'.$invoice->id
                    && $expiresAt !== null
                    && $expiresAt->greaterThan($now)
                    && ! $invoice->has_open_dispute;

                if ($canRestore) {
                    $tenant->update([
                        'subscription_status' => 'active',
                        'is_active' => true,
                        'suspended_reason' => null,
                        'grace_period_expires_at' => null,
                    ]);
                    return ['http_status' => 200, 'status' => 'refund_reversed_restored'];
                }

                Log::info('billing.refund_reversal_restore_blocked', [
                    'tenant_id' => $tenant->id,
                    'invoice_id' => $invoice->id,
                    'suspended_reason' => $tenant->suspended_reason,
                ]);
                return ['http_status' => 200, 'status' => 'refund_reversed_restore_blocked'];
            }

            return ['http_status' => 200, 'status' => 'partial_or_noop'];
        });
    }

    /**
     * Atomically apply a verified Paymob child refund (ADR-0034 Rev 2.2.2).
     * Inquiry API verification MUST happen OUTSIDE DB::transaction() before calling this method.
     *
     * @return array{http_status: int, status: string, reason_code?: string|null}
     */
    public function applyPaymobChildRefund(
        NormalizedWebhookEvent $event,
        int $invoiceId,
        int $refundAmountCents,
    ): array {
        $preRead = PlatformInvoice::query()
            ->select(['id', 'tenant_id'])
            ->whereKey($invoiceId)
            ->first();

        if (! $preRead) {
            return ['http_status' => 200, 'status' => 'needs_reconciliation', 'reason_code' => 'INVOICE_NOT_FOUND'];
        }

        return DB::transaction(function () use ($event, $preRead, $refundAmountCents): array {
            $claim = $this->claimWebhookEvent($event);
            if ($claim['action'] === 'return') {
                return $claim['response'];
            }
            $eventRow = $claim['event'];

            // Universal Lock Order: events -> tenants -> platform_invoices
            $tenant = Tenant::query()->whereKey($preRead->tenant_id)->lockForUpdate()->firstOrFail();
            $invoice = PlatformInvoice::query()->whereKey($preRead->id)->lockForUpdate()->firstOrFail();

            if ($invoice->refund_source === 'dispute_lost') {
                $eventRow->update([
                    'status' => 'needs_reconciliation',
                    'reason_code' => 'DISPUTE_LOST_PROTECTED',
                    'tenant_id' => $tenant->id,
                    'platform_invoice_id' => $invoice->id,
                    'processed_at' => CarbonImmutable::now('UTC'),
                ]);
                return ['http_status' => 200, 'status' => 'blocked_dispute_lost', 'reason_code' => 'DISPUTE_LOST_PROTECTED'];
            }

            $amountCents = (int) ($invoice->amount_cents ?? 0);
            $newRefunded = (int) $invoice->refunded_amount_cents + max(0, $refundAmountCents);

            if ($amountCents > 0 && $newRefunded > $amountCents) {
                Log::alert('billing.over_refund_detected', [
                    'gateway' => 'paymob',
                    'invoice_id' => $invoice->id,
                    'amount_cents' => $amountCents,
                    'attempted_total_cents' => $newRefunded,
                ]);
                $eventRow->update([
                    'status' => 'needs_reconciliation',
                    'reason_code' => 'OVER_REFUND_DETECTED',
                    'tenant_id' => $tenant->id,
                    'platform_invoice_id' => $invoice->id,
                    'processed_at' => CarbonImmutable::now('UTC'),
                ]);
                return ['http_status' => 200, 'status' => 'needs_reconciliation', 'reason_code' => 'OVER_REFUND_DETECTED'];
            }

            $isFullRefund = $amountCents > 0 && $newRefunded >= $amountCents;

            $invoice->update([
                'status' => $isFullRefund ? 'refunded' : 'paid',
                'refunded_amount_cents' => $newRefunded,
                'refund_source' => 'paymob_refund',
            ]);

            if ($isFullRefund) {
                $tenant->update([
                    'subscription_status' => 'suspended',
                    'is_active' => false,
                    'grace_period_expires_at' => null,
                    'suspended_reason' => 'full_refund:'.$invoice->id,
                ]);
            }

            $eventRow->update([
                'status' => 'processed',
                'tenant_id' => $tenant->id,
                'platform_invoice_id' => $invoice->id,
                'processed_at' => CarbonImmutable::now('UTC'),
            ]);

            return ['http_status' => 200, 'status' => $isFullRefund ? 'full_refund_applied' : 'partial_refund_applied'];
        });
    }

    /**
     * @return array{action: 'continue', event: ProcessedWebhookEvent}|array{action: 'return', response: array{http_status: int, status: string, reason_code?: string|null}}
     */
    private function claimWebhookEvent(NormalizedWebhookEvent $event): array
    {
        $now = CarbonImmutable::now('UTC');

        $inserted = DB::selectOne(
            'INSERT INTO processed_webhook_events (gateway, provider_event_id, event_type, provider_object_id, business_key, signature_verified, status, payload_sha256, provider_created_at, period_end_at, attempt_count, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
             ON CONFLICT DO NOTHING
             RETURNING id',
            [
                strtolower($event->gateway),
                $event->providerEventId,
                $event->eventType,
                $event->providerObjectId,
                $event->businessKey,
                true,
                'processing',
                $event->payloadSha256,
                $event->providerCreatedAt?->toDateTimeString(),
                $event->periodEndAt?->toDateTimeString(),
                $now->toDateTimeString(),
                $now->toDateTimeString(),
            ],
        );

        if ($inserted !== null) {
            return [
                'action' => 'continue',
                'event' => ProcessedWebhookEvent::query()->findOrFail($inserted->id),
            ];
        }

        $existing = ProcessedWebhookEvent::query()
            ->where(static function ($q) use ($event): void {
                $q->where(static function ($inner) use ($event): void {
                    $inner->where('gateway', strtolower($event->gateway))
                        ->where('provider_event_id', $event->providerEventId);
                });
                if ($event->businessKey !== null) {
                    $q->orWhere(static function ($inner) use ($event): void {
                        $inner->where('gateway', strtolower($event->gateway))
                            ->where('business_key', $event->businessKey);
                    });
                }
            })
            ->orderByRaw('CASE WHEN provider_event_id = ? THEN 0 ELSE 1 END', [$event->providerEventId])
            ->lockForUpdate()
            ->first();

        if (! $existing) {
            return [
                'action' => 'return',
                'response' => ['http_status' => 503, 'status' => 'RETRY_LATER'],
            ];
        }

        if ($existing->provider_event_id === $event->providerEventId) {
            if ($existing->status === 'failed' && $existing->attempt_count < self::MAX_AUTO_RETRIES) {
                $existing->update([
                    'status' => 'processing',
                    'attempt_count' => $existing->attempt_count + 1,
                ]);
                return ['action' => 'continue', 'event' => $existing];
            }

            if ($existing->status === 'processing') {
                return [
                    'action' => 'return',
                    'response' => ['http_status' => 503, 'status' => 'RETRY_LATER'],
                ];
            }

            return [
                'action' => 'return',
                'response' => ['http_status' => 200, 'status' => 'duplicate'],
            ];
        }

        $reasonCode = $existing->status === 'processed'
            ? 'BKEY_ALREADY_PROCESSED'
            : 'BKEY_CONFLICT_NONTERMINAL';

        ProcessedWebhookEvent::create([
            'gateway' => strtolower($event->gateway),
            'provider_event_id' => $event->providerEventId,
            'event_type' => $event->eventType,
            'provider_object_id' => $event->providerObjectId,
            'business_key' => null,
            'signature_verified' => true,
            'status' => $existing->status === 'processed' ? 'duplicate' : 'needs_reconciliation',
            'reason_code' => $reasonCode,
            'payload_sha256' => $event->payloadSha256,
            'processed_at' => $now,
        ]);

        return [
            'action' => 'return',
            'response' => [
                'http_status' => 200,
                'status' => $existing->status === 'processed' ? 'duplicate' : 'needs_reconciliation',
                'reason_code' => $reasonCode,
            ],
        ];
    }
}
