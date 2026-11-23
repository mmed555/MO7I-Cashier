<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\Product;
use App\Models\SyncEventLog;
use Carbon\Carbon;

class SyncController extends Controller
{
    /**
     * Process batch of offline sync events idempotently.
     */
    public function batch(Request $request)
    {
        $validated = $request->validate([
            'terminal_id' => 'required|string',
            'events' => 'required|array',
            'events.*.event_id' => 'required|uuid',
            'events.*.event_type' => 'required|string',
            'events.*.payload' => 'required|array',
            'events.*.timestamp' => 'required|string',
        ]);

        $terminalId = $validated['terminal_id'];
        $events = $validated['events'];
        $tenantId = app()->bound('current_tenant_id') ? app('current_tenant_id') : 1;

        $processedEventIds = [];
        $failedEventIds = [];

        foreach ($events as $event) {
            $eventId = $event['event_id'];
            $eventType = $event['event_type'];
            $payload = $event['payload'];

            // 1. Idempotency Check: Have we already processed this event_id?
            $existingLog = SyncEventLog::where('event_id', $eventId)->first();
            if ($existingLog) {
                // Event already recorded, treat as processed (Idempotent)
                $processedEventIds[] = $eventId;
                continue;
            }

            DB::beginTransaction();
            try {
                switch ($eventType) {
                    case 'invoice_created':
                        $this->processInvoiceCreated($payload, $tenantId, $terminalId, $eventId);
                        break;

                    default:
                        // General event fallback
                        break;
                }

                // Record event log
                SyncEventLog::create([
                    'tenant_id' => $tenantId,
                    'terminal_id' => $terminalId,
                    'event_id' => $eventId,
                    'event_type' => $eventType,
                    'payload' => $payload,
                    'status' => 'processed',
                    'synced_at' => Carbon::now(),
                ]);

                DB::commit();
                $processedEventIds[] = $eventId;
            } catch (\Exception $e) {
                DB::rollBack();
                $failedEventIds[] = [
                    'event_id' => $eventId,
                    'reason' => $e->getMessage(),
                ];
            }
        }

        return response()->json([
            'processed_event_ids' => $processedEventIds,
            'failed_event_ids' => $failedEventIds,
            'synced_at' => Carbon::now()->toIso8601String(),
        ]);
    }

    /**
     * Process an invoice_created event.
     */
    protected function processInvoiceCreated(array $payload, int $tenantId, string $terminalId, string $eventId): void
    {
        $clientUuid = $payload['client_uuid'] ?? $eventId;

        // Idempotency check against sales_invoices table
        $existingInvoice = SalesInvoice::where('client_uuid', $clientUuid)->first();
        if ($existingInvoice) {
            return;
        }

        $invoice = SalesInvoice::create([
            'tenant_id' => $tenantId,
            'client_uuid' => $clientUuid,
            'invoice_no' => $payload['invoice_number'] ?? ('OFF-' . substr($clientUuid, 0, 8)),
            'invoice_type' => $payload['invoice_type'] ?? 'pos_quick',
            'status' => 'completed',
            'source' => 'POS',
            'payment_method' => $payload['payment_method'] ?? 'cash',
            'shift_id' => $payload['shift_id'] ?? null,
            'cashier_id' => $payload['cashier_id'] ?? null,
            'client_name' => $payload['client_name'] ?? 'عميل نقدي يومي',
            'terminal_id' => $terminalId,
            'is_offline_sale' => true,
            'subtotal' => $payload['subtotal'] ?? 0,
            'discount_amount' => $payload['discount_total'] ?? 0,
            'tax_amount' => $payload['tax_total'] ?? 0,
            'total_net' => $payload['grand_total'] ?? 0,
            'paid_amount' => $payload['paid_amount'] ?? ($payload['grand_total'] ?? 0),
            'remaining_amount' => $payload['remaining_amount'] ?? 0,
            'synced_at' => Carbon::now(),
            'created_at' => $payload['created_at'] ?? Carbon::now(),
        ]);

        if (!empty($payload['items']) && is_array($payload['items'])) {
            foreach ($payload['items'] as $item) {
                SalesInvoiceItem::create([
                    'invoice_id' => $invoice->id,
                    'product_id' => $item['product_id'] ?? null,
                    'product_name' => $item['product_name'] ?? 'منتج',
                    'barcode' => $item['barcode'] ?? '',
                    'quantity' => $item['quantity'] ?? 1,
                    'unit_price' => $item['unit_price'] ?? 0,
                    'discount_amount' => $item['discount'] ?? 0,
                    'total_price' => $item['total'] ?? 0,
                ]);

                // Optimistic Stock Update: Allow inventory decrement even if below zero
                if (!empty($item['product_id'])) {
                    $product = Product::find($item['product_id']);
                    if ($product) {
                        $product->decrement('stock_quantity', $item['quantity'] ?? 1);
                    }
                }
            }
        }
    }
}
