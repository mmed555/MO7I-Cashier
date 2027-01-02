<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PendingPlatformCheckout;
use App\Models\PlatformInvoice;
use App\Models\Tenant;
use App\Services\Billing\BillingFulfillmentService;
use App\Services\Billing\Exceptions\MalformedWebhookPayloadException;
use App\Services\Billing\PaymobInquiryClient;
use App\Services\Billing\StripeRefundClient;
use App\Services\Billing\Webhooks\NormalizedWebhookEvent;
use App\Services\Billing\Webhooks\PaymobWebhookVerifier;
use App\Services\Billing\Webhooks\StripeWebhookVerifier;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Thin, fail-closed Billing Webhook Orchestrator (ADR-0034 Rev 2.2.2).
 *
 * Protected Path: AGENTS.md:133 — modified under explicit owner authorization
 * for MO7I-SEC-007 Stage 3 cutover.
 */
class BillingWebhookController extends Controller
{
    private const MAX_PAYLOAD_BYTES = 262_144; // 256 KB

    public function __construct(
        private readonly StripeWebhookVerifier $stripeVerifier,
        private readonly PaymobWebhookVerifier $paymobVerifier,
        private readonly BillingFulfillmentService $fulfillmentService,
        private readonly StripeRefundClient $stripeRefundClient,
        private readonly PaymobInquiryClient $paymobInquiryClient,
    ) {}

    public function handleStripe(Request $request): JsonResponse
    {
        $rawBody = $request->getContent();
        if (strlen($rawBody) > self::MAX_PAYLOAD_BYTES) {
            return response()->json([
                'message' => 'Webhook payload exceeds maximum allowed size.',
                'code' => 'PAYLOAD_TOO_LARGE',
            ], 413);
        }

        if (! $this->stripeVerifier->verify($request)) {
            return response()->json([
                'message' => 'Invalid Stripe webhook signature.',
                'code' => 'INVALID_WEBHOOK_SIGNATURE',
            ], 401);
        }

        $payload = json_decode($rawBody, true);
        if (! is_array($payload)) {
            return response()->json([
                'message' => 'Malformed Stripe webhook JSON payload.',
                'code' => 'MALFORMED_PAYLOAD',
            ], 400);
        }

        $eventId = $payload['id'] ?? null;
        $eventType = $payload['type'] ?? null;
        if (! is_string($eventId) || $eventId === '' || ! is_string($eventType) || $eventType === '') {
            return response()->json([
                'message' => 'Missing required Stripe event id or type.',
                'code' => 'MALFORMED_PAYLOAD',
            ], 400);
        }

        $object = is_array($payload['data']['object'] ?? null) ? $payload['data']['object'] : [];
        $createdAt = isset($payload['created']) && is_numeric($payload['created'])
            ? CarbonImmutable::createFromTimestampUTC((int) $payload['created'])
            : null;
        $sha256 = hash('sha256', $rawBody);

        if ($eventType === 'checkout.session.completed') {
            if (($object['payment_status'] ?? null) !== 'paid') {
                return response()->json([
                    'status' => 'awaiting_async_payment',
                ], 200);
            }

            $checkoutRef = $object['metadata']['checkout_reference']
                ?? $object['client_reference_id']
                ?? null;

            if (! is_string($checkoutRef) || $checkoutRef === '') {
                return response()->json([
                    'status' => 'needs_reconciliation',
                    'reason_code' => 'MISSING_CHECKOUT',
                ], 200);
            }

            $invoiceId = is_string($object['invoice'] ?? null) ? $object['invoice'] : null;
            $sessionId = (string) ($object['id'] ?? '');
            $businessKey = $invoiceId !== null && $invoiceId !== ''
                ? "stripe:{$invoiceId}:invoice_paid"
                : "stripe:{$sessionId}:checkout_paid";

            $event = new NormalizedWebhookEvent(
                gateway: 'stripe',
                providerEventId: $eventId,
                eventType: $eventType,
                providerObjectId: $sessionId !== '' ? $sessionId : null,
                businessKey: $businessKey,
                payloadSha256: $sha256,
                providerCreatedAt: $createdAt,
                periodEndAt: null,
                payload: $payload,
            );

            $result = $this->fulfillmentService->fulfillCheckoutPayment(
                event: $event,
                checkoutReference: $checkoutRef,
                paidAmountCents: (int) ($object['amount_total'] ?? 0),
                paidCurrency: strtoupper((string) ($object['currency'] ?? '')),
                externalReference: $invoiceId ?: ($sessionId ?: null),
                stripePaymentIntentId: is_string($object['payment_intent'] ?? null) ? $object['payment_intent'] : null,
            );

            return response()->json([
                'status' => $result['status'],
                'reason_code' => $result['reason_code'] ?? null,
            ], $result['http_status']);
        }

        if (in_array($eventType, ['invoice.paid', 'invoice.payment_succeeded'], true)) {
            $invoiceId = (string) ($object['id'] ?? '');
            if ($invoiceId === '' || ($object['status'] ?? null) !== 'paid') {
                return response()->json(['status' => 'ignored'], 200);
            }

            $checkoutRef = $object['parent']['subscription_details']['metadata']['checkout_reference']
                ?? $object['subscription_details']['metadata']['checkout_reference']
                ?? null;

            if (! is_string($checkoutRef) || $checkoutRef === '') {
                return response()->json([
                    'status' => 'needs_reconciliation',
                    'reason_code' => 'MISSING_CHECKOUT',
                ], 200);
            }

            $periodEnd = isset($object['period_end']) && is_numeric($object['period_end'])
                ? CarbonImmutable::createFromTimestampUTC((int) $object['period_end'])
                : null;

            $event = new NormalizedWebhookEvent(
                gateway: 'stripe',
                providerEventId: $eventId,
                eventType: $eventType,
                providerObjectId: $invoiceId,
                businessKey: "stripe:{$invoiceId}:invoice_paid",
                payloadSha256: $sha256,
                providerCreatedAt: $createdAt,
                periodEndAt: $periodEnd,
                payload: $payload,
            );

            $result = $this->fulfillmentService->fulfillCheckoutPayment(
                event: $event,
                checkoutReference: $checkoutRef,
                paidAmountCents: (int) ($object['amount_paid'] ?? 0),
                paidCurrency: strtoupper((string) ($object['currency'] ?? '')),
                externalReference: $invoiceId,
                stripePaymentIntentId: is_string($object['payment_intent'] ?? null) ? $object['payment_intent'] : null,
                stripeChargeId: is_string($object['charge'] ?? null) ? $object['charge'] : null,
            );

            return response()->json([
                'status' => $result['status'],
                'reason_code' => $result['reason_code'] ?? null,
            ], $result['http_status']);
        }

        if ($eventType === 'invoice.payment_failed') {
            $subscriptionId = $object['parent']['subscription_details']['subscription']
                ?? $object['subscription']
                ?? null;

            if (! is_string($subscriptionId) || $subscriptionId === '') {
                return response()->json(['status' => 'ignored'], 200);
            }

            $periodEnd = isset($object['period_end']) && is_numeric($object['period_end'])
                ? CarbonImmutable::createFromTimestampUTC((int) $object['period_end'])
                : null;

            $status = DB::transaction(function () use ($subscriptionId, $periodEnd): string {
                $tenant = Tenant::query()
                    ->where('stripe_subscription_id', $subscriptionId)
                    ->lockForUpdate()
                    ->first();

                if (! $tenant) {
                    return 'ignored';
                }

                if (
                    $periodEnd !== null
                    && $tenant->last_paid_period_end !== null
                    && $periodEnd->lessThanOrEqualTo(CarbonImmutable::parse($tenant->last_paid_period_end)->utc())
                ) {
                    return 'ignored';
                }

                $tenant->update([
                    'subscription_status' => 'grace_period',
                    'is_active' => true,
                    'grace_period_expires_at' => CarbonImmutable::now('UTC')->addDays(3),
                ]);

                return 'success';
            });

            return response()->json(['status' => $status], 200);
        }

        if (in_array($eventType, ['refund.created', 'refund.updated', 'refund.failed', 'charge.refunded'], true)) {
            $chargeId = is_string($object['charge'] ?? null)
                ? $object['charge']
                : ($eventType === 'charge.refunded' && is_string($object['id'] ?? null) ? $object['id'] : null);
            $paymentIntentId = is_string($object['payment_intent'] ?? null) ? $object['payment_intent'] : null;

            $invoice = PlatformInvoice::query()
                ->where(static function ($q) use ($chargeId, $paymentIntentId): void {
                    if ($paymentIntentId !== null && $paymentIntentId !== '') {
                        $q->orWhere('stripe_payment_intent_id', $paymentIntentId);
                    }
                    if ($chargeId !== null && $chargeId !== '') {
                        $q->orWhere('stripe_charge_id', $chargeId);
                    }
                })
                ->first();

            if (! $invoice) {
                return response()->json([
                    'status' => 'needs_reconciliation',
                    'reason_code' => 'INVOICE_NOT_FOUND',
                ], 200);
            }

            $resolvedChargeId = $chargeId ?: ($invoice->stripe_charge_id ?: null);
            if (! is_string($resolvedChargeId) || $resolvedChargeId === '') {
                return response()->json([
                    'status' => 'needs_reconciliation',
                    'reason_code' => 'MISSING_CHARGE_ID',
                ], 200);
            }

            try {
                $recomputedCents = $this->stripeRefundClient->fetchCumulativeSucceededRefundCents($resolvedChargeId);
            } catch (\RuntimeException) {
                return response()->json([
                    'status' => 'RETRY_LATER',
                    'reason_code' => 'STRIPE_REFUNDS_API_UNAVAILABLE',
                ], 503);
            }

            $objectId = is_string($object['id'] ?? null) ? $object['id'] : null;
            $refundStatus = is_string($object['status'] ?? null) ? $object['status'] : 'unknown';
            $businessKey = $eventType === 'charge.refunded'
                ? "stripe:charge:{$resolvedChargeId}:refunded_total:{$recomputedCents}"
                : ($objectId !== null && $objectId !== '' ? "stripe:refund:{$objectId}:{$refundStatus}" : null);

            $refundEvent = new NormalizedWebhookEvent(
                gateway: 'stripe',
                providerEventId: $eventId,
                eventType: $eventType,
                providerObjectId: $objectId ?: $resolvedChargeId,
                businessKey: $businessKey,
                payloadSha256: $sha256,
                providerCreatedAt: $createdAt,
                periodEndAt: null,
                payload: $payload,
            );

            $result = $this->fulfillmentService->applyStripeRefundRecompute($invoice->id, $recomputedCents, $createdAt, $refundEvent);

            return response()->json([
                'status' => $result['status'],
                'reason_code' => $result['reason_code'] ?? null,
            ], $result['http_status']);
        }

        return response()->json(['status' => 'ignored'], 200);
    }

    public function handlePaymob(Request $request): JsonResponse
    {
        $rawBody = $request->getContent();
        if (strlen($rawBody) > self::MAX_PAYLOAD_BYTES) {
            return response()->json([
                'message' => 'Webhook payload exceeds maximum allowed size.',
                'code' => 'PAYLOAD_TOO_LARGE',
            ], 413);
        }

        try {
            $verified = $this->paymobVerifier->verify($request);
        } catch (MalformedWebhookPayloadException) {
            return response()->json([
                'message' => 'Malformed Paymob webhook payload.',
                'code' => 'MALFORMED_PAYLOAD',
            ], 400);
        }

        if (! $verified) {
            return response()->json([
                'message' => 'Invalid Paymob webhook signature.',
                'code' => 'INVALID_WEBHOOK_SIGNATURE',
            ], 401);
        }

        $payload = json_decode($rawBody, true);
        if (! is_array($payload)) {
            return response()->json([
                'message' => 'Malformed Paymob webhook JSON payload.',
                'code' => 'MALFORMED_PAYLOAD',
            ], 400);
        }

        if (($payload['type'] ?? null) !== 'TRANSACTION') {
            return response()->json(['status' => 'ignored'], 200);
        }

        $obj = is_array($payload['obj'] ?? null) ? $payload['obj'] : [];

        // Paymob child refund handling (ADR-0034 Rev 2.2.2 — outside-TX 8-field HTTPS verification).
        $isChildRefundCandidate = ($obj['has_parent_transaction'] ?? null) === true
            && ($obj['is_capture'] ?? null) === false
            && ($obj['is_auth'] ?? null) === false
            && ($obj['success'] ?? null) === true
            && ($obj['pending'] ?? null) === false
            && ($obj['error_occured'] ?? null) === false;

        if ($isChildRefundCandidate) {
            $childTxnId = isset($obj['id']) && is_scalar($obj['id']) ? trim((string) $obj['id']) : '';
            $orderId = isset($obj['order']['id']) && is_scalar($obj['order']['id']) ? trim((string) $obj['order']['id']) : '';
            if ($childTxnId === '' || $orderId === '') {
                return response()->json(['status' => 'rejected', 'reason_code' => 'MALFORMED_CHILD_REFUND'], 400);
            }

            $invoice = PlatformInvoice::query()
                ->where('gateway', 'paymob')
                ->where('paymob_order_id', $orderId)
                ->first();

            if (! $invoice) {
                return response()->json(['status' => 'needs_reconciliation', 'reason_code' => 'INVOICE_NOT_FOUND'], 200);
            }

            try {
                $apiTx = $this->paymobInquiryClient->fetchTransaction($childTxnId);
            } catch (\RuntimeException) {
                return response()->json(['status' => 'RETRY_LATER', 'reason_code' => 'PAYMOB_INQUIRY_UNAVAILABLE'], 503);
            }

            $apiOrderId = isset($apiTx['order']['id']) && is_scalar($apiTx['order']['id']) ? (string) $apiTx['order']['id'] : '';
            $apiParent = isset($apiTx['parent_transaction']) && is_scalar($apiTx['parent_transaction']) ? (string) $apiTx['parent_transaction'] : '';
            $apiCurrency = strtoupper((string) ($apiTx['currency'] ?? ''));
            $apiAmount = isset($apiTx['amount_cents']) ? (int) $apiTx['amount_cents'] : -1;

            $matches8Fields = ($apiTx['is_refund'] ?? null) === true
                && ($apiTx['is_capture'] ?? null) === false
                && ($apiTx['is_auth'] ?? null) === false
                && ($apiTx['success'] ?? null) === true
                && ($apiTx['pending'] ?? null) === false
                && ($apiTx['error_occured'] ?? null) === false
                && $apiOrderId === $orderId
                && $apiOrderId === (string) $invoice->paymob_order_id
                && $apiParent !== ''
                && $apiParent === (string) $invoice->paymob_transaction_id
                && $apiAmount === (int) ($obj['amount_cents'] ?? -2)
                && $apiCurrency === strtoupper((string) $invoice->currency)
                && $this->paymobVerifier->isAllowedIntegrationId($apiTx['integration_id'] ?? null);

            if (! $matches8Fields) {
                return response()->json([
                    'status' => 'rejected',
                    'reason_code' => 'PAYMOB_CHILD_REFUND_MISMATCH',
                ], 200);
            }

            $event = new NormalizedWebhookEvent(
                gateway: 'paymob',
                providerEventId: "txn:{$childTxnId}:refund",
                eventType: 'TRANSACTION_REFUND',
                providerObjectId: $childTxnId,
                businessKey: "paymob:txn:{$childTxnId}:refund",
                payloadSha256: hash('sha256', $rawBody),
                providerCreatedAt: isset($obj['created_at']) && is_string($obj['created_at'])
                    ? CarbonImmutable::parse($obj['created_at'])->utc()
                    : null,
                periodEndAt: null,
                payload: $payload,
            );

            $result = $this->fulfillmentService->applyPaymobChildRefund($event, $invoice->id, $apiAmount);

            return response()->json([
                'status' => $result['status'],
                'reason_code' => $result['reason_code'] ?? null,
            ], $result['http_status']);
        }

        if (! $this->paymobVerifier->isSuccessfulPayment($payload)) {
            return response()->json(['status' => 'ignored'], 200);
        }

        $orderId = isset($obj['order']['id']) && is_scalar($obj['order']['id'])
            ? trim((string) $obj['order']['id'])
            : '';
        $txnId = isset($obj['id']) && is_scalar($obj['id'])
            ? trim((string) $obj['id'])
            : '';

        if ($orderId === '' || $txnId === '') {
            return response()->json([
                'message' => 'Missing required Paymob order or transaction id.',
                'code' => 'MALFORMED_PAYLOAD',
            ], 400);
        }

        $checkout = PendingPlatformCheckout::query()
            ->where('gateway', 'paymob')
            ->where('paymob_order_id', $orderId)
            ->first();

        if (! $checkout) {
            return response()->json([
                'status' => 'RETRY_LATER',
                'reason_code' => 'MISSING_CHECKOUT',
            ], 503);
        }

        $createdAt = isset($obj['created_at']) && is_string($obj['created_at'])
            ? CarbonImmutable::parse($obj['created_at'])->utc()
            : null;

        $event = new NormalizedWebhookEvent(
            gateway: 'paymob',
            providerEventId: "txn:{$txnId}",
            eventType: 'TRANSACTION',
            providerObjectId: $txnId,
            businessKey: "paymob:order:{$orderId}:paid",
            payloadSha256: hash('sha256', $rawBody),
            providerCreatedAt: $createdAt,
            periodEndAt: null,
            payload: $payload,
        );

        $result = $this->fulfillmentService->fulfillCheckoutPayment(
            event: $event,
            checkoutReference: $checkout->checkout_reference,
            paidAmountCents: (int) ($obj['amount_cents'] ?? 0),
            paidCurrency: strtoupper((string) ($obj['currency'] ?? '')),
            externalReference: $orderId,
            paymobOrderId: $orderId,
            paymobTransactionId: $txnId,
        );

        return response()->json([
            'status' => $result['status'],
            'reason_code' => $result['reason_code'] ?? null,
        ], $result['http_status']);
    }
}
