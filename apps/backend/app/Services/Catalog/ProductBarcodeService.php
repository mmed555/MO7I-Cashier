<?php

declare(strict_types=1);

namespace App\Services\Catalog;

use App\Models\ProductBarcode;
use App\Models\ProductUnit;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProductBarcodeService
{
    /**
     * Resolve a ProductUnit by exact barcode within a tenant using a single indexed lookup.
     */
    public function resolveByCode(int $tenantId, string $code): ?ProductUnit
    {
        $trimmed = trim($code);
        if ($trimmed === '') {
            return null;
        }

        $record = ProductBarcode::withoutGlobalScopes()
            ->with(['unit.product.images', 'unit.product.units.images', 'unit.images'])
            ->where('tenant_id', $tenantId)
            ->where('barcode', $trimmed)
            ->first();

        return $record?->unit;
    }

    /**
     * Check whether a barcode is available inside a tenant.
     *
     * @return array{
     *     available: bool,
     *     conflict: array{
     *         barcode_id: int,
     *         product_id: int|null,
     *         product_name: string,
     *         unit_id: int,
     *         unit_name: string,
     *         barcode_type: string
     *     }|null
     * }
     */
    public function isAvailable(
        int $tenantId,
        string $barcode,
        ?int $ignoreBarcodeId = null,
        ?int $ignoreUnitId = null,
    ): array {
        $trimmed = trim($barcode);
        if ($trimmed === '') {
            return [
                'available' => true,
                'conflict' => null,
            ];
        }

        $query = ProductBarcode::withoutGlobalScopes()
            ->with(['unit.product'])
            ->where('tenant_id', $tenantId)
            ->where('barcode', $trimmed);

        if ($ignoreBarcodeId !== null) {
            $query->where('id', '!=', $ignoreBarcodeId);
        }

        if ($ignoreUnitId !== null) {
            $query->where('product_unit_id', '!=', $ignoreUnitId);
        }

        $existing = $query->first();
        if (!$existing) {
            return [
                'available' => true,
                'conflict' => null,
            ];
        }

        return [
            'available' => false,
            'conflict' => [
                'barcode_id' => (int) $existing->id,
                'product_id' => $existing->unit?->product_id !== null ? (int) $existing->unit->product_id : null,
                'product_name' => (string) ($existing->unit?->product?->name ?? ''),
                'unit_id' => (int) $existing->product_unit_id,
                'unit_name' => (string) ($existing->unit?->name ?? ''),
                'barcode_type' => (string) $existing->type,
            ],
        ];
    }

    /**
     * Replace/sync all barcodes attached to a unit while preserving tenant uniqueness
     * and keeping exactly one primary barcode mirrored to product_units (and products for default sale unit).
     *
     * @param array<int, string|array{barcode?: string|null, type?: string|null, is_primary?: bool|null}> $barcodes
     */
    public function syncUnitBarcodes(int $tenantId, ProductUnit $unit, array $barcodes): ProductUnit
    {
        $defaultType = ($unit->unit_type === 'large' && (float) ($unit->factor ?? 1) > 1.0)
            ? ProductBarcode::TYPE_CARTON
            : ProductBarcode::TYPE_MANUFACTURER;

        $normalized = [];
        $seen = [];

        foreach ($barcodes as $entry) {
            if (is_string($entry)) {
                $rawCode = $entry;
                $type = $defaultType;
                $isPrimary = false;
            } elseif (is_array($entry)) {
                $rawCode = (string) ($entry['barcode'] ?? '');
                $type = trim((string) ($entry['type'] ?? '')) ?: $defaultType;
                $isPrimary = !empty($entry['is_primary']);
            } else {
                continue;
            }

            $code = trim($rawCode);
            if ($code === '') {
                continue;
            }

            if (mb_strlen($code, 'UTF-8') > 100) {
                throw ValidationException::withMessages([
                    'barcode' => ['الباركود يجب ألا يتجاوز 100 حرف.'],
                ]);
            }

            if (!in_array($type, ProductBarcode::ALLOWED_TYPES, true)) {
                throw ValidationException::withMessages([
                    'type' => ['نوع الباركود غير صالح.'],
                ]);
            }

            if (isset($seen[$code])) {
                throw ValidationException::withMessages([
                    'barcode' => ["الباركود ({$code}) مكرر داخل نفس الطلب."],
                ]);
            }
            $seen[$code] = true;

            $availability = $this->isAvailable($tenantId, $code, ignoreUnitId: (int) $unit->id);
            if (!$availability['available']) {
                $conflict = $availability['conflict'];
                $targetLabel = trim(($conflict['product_name'] ?? '') . ' - ' . ($conflict['unit_name'] ?? ''), ' -');
                $message = $targetLabel !== ''
                    ? "الباركود ({$code}) مستخدم بالفعل للمنتج: {$targetLabel}."
                    : "الباركود ({$code}) مستخدم بالفعل لمنتج آخر.";

                throw ValidationException::withMessages([
                    'barcode' => [$message],
                ]);
            }

            $normalized[] = [
                'barcode' => $code,
                'type' => $type,
                'is_primary' => $isPrimary,
            ];
        }

        return DB::transaction(function () use ($tenantId, $unit, $normalized): ProductUnit {
            if ($normalized === []) {
                ProductBarcode::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('product_unit_id', (int) $unit->id)
                    ->delete();

                $this->mirrorPrimaryBarcode($tenantId, $unit, null);

                return $unit->fresh() ?? $unit;
            }

            // Guarantee exactly one primary barcode when barcodes exist.
            $primaryIndex = null;
            foreach ($normalized as $idx => $item) {
                if ($item['is_primary'] && $primaryIndex === null) {
                    $primaryIndex = $idx;
                    break;
                }
            }
            if ($primaryIndex === null) {
                $primaryIndex = 0;
            }
            foreach ($normalized as $idx => &$item) {
                $item['is_primary'] = ($idx === $primaryIndex);
            }
            unset($item);

            $keepCodes = array_column($normalized, 'barcode');

            ProductBarcode::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('product_unit_id', (int) $unit->id)
                ->whereNotIn('barcode', $keepCodes)
                ->delete();

            // Clear primary flags first so swapping primary stays clean.
            ProductBarcode::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('product_unit_id', (int) $unit->id)
                ->update(['is_primary' => false]);

            $primaryBarcode = null;
            foreach ($normalized as $item) {
                $existing = ProductBarcode::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('product_unit_id', (int) $unit->id)
                    ->where('barcode', $item['barcode'])
                    ->first();

                if ($existing) {
                    $existing->update([
                        'type' => $item['type'],
                        'is_primary' => $item['is_primary'],
                    ]);
                } else {
                    ProductBarcode::withoutGlobalScopes()->create([
                        'tenant_id' => $tenantId,
                        'product_unit_id' => (int) $unit->id,
                        'barcode' => $item['barcode'],
                        'type' => $item['type'],
                        'is_primary' => $item['is_primary'],
                    ]);
                }

                if ($item['is_primary']) {
                    $primaryBarcode = $item['barcode'];
                }
            }

            $this->mirrorPrimaryBarcode($tenantId, $unit, $primaryBarcode);

            return $unit->fresh() ?? $unit;
        });
    }

    /**
     * Attach a single barcode to a unit with strict tenant uniqueness enforcement.
     */
    public function attachBarcode(
        int $tenantId,
        ProductUnit $unit,
        string $barcode,
        string $type = ProductBarcode::TYPE_MANUFACTURER,
        bool $isPrimary = false,
    ): ProductBarcode {
        $trimmed = trim($barcode);
        if ($trimmed === '') {
            throw ValidationException::withMessages([
                'barcode' => ['الباركود مطلوب.'],
            ]);
        }

        if (mb_strlen($trimmed, 'UTF-8') > 100) {
            throw ValidationException::withMessages([
                'barcode' => ['الباركود يجب ألا يتجاوز 100 حرف.'],
            ]);
        }

        $normalizedType = trim($type) ?: ProductBarcode::TYPE_MANUFACTURER;
        if (!in_array($normalizedType, ProductBarcode::ALLOWED_TYPES, true)) {
            throw ValidationException::withMessages([
                'type' => ['نوع الباركود غير صالح.'],
            ]);
        }

        return DB::transaction(function () use ($tenantId, $unit, $trimmed, $normalizedType, $isPrimary): ProductBarcode {
            $availability = $this->isAvailable($tenantId, $trimmed);
            if (!$availability['available']) {
                $conflict = $availability['conflict'];
                $targetLabel = trim(($conflict['product_name'] ?? '') . ' - ' . ($conflict['unit_name'] ?? ''), ' -');
                $message = $targetLabel !== ''
                    ? "الباركود ({$trimmed}) مستخدم بالفعل للمنتج: {$targetLabel}."
                    : "الباركود ({$trimmed}) مستخدم بالفعل لمنتج آخر.";

                throw ValidationException::withMessages([
                    'barcode' => [$message],
                ]);
            }

            $hasExisting = ProductBarcode::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('product_unit_id', (int) $unit->id)
                ->exists();

            $effectivePrimary = $isPrimary || !$hasExisting;

            if ($effectivePrimary && $hasExisting) {
                ProductBarcode::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('product_unit_id', (int) $unit->id)
                    ->update(['is_primary' => false]);
            }

            $created = ProductBarcode::withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'product_unit_id' => (int) $unit->id,
                'barcode' => $trimmed,
                'type' => $normalizedType,
                'is_primary' => $effectivePrimary,
            ]);

            if ($effectivePrimary) {
                $this->mirrorPrimaryBarcode($tenantId, $unit, $trimmed);
            }

            return $created;
        });
    }

    /**
     * Detach a barcode by ID. When removing a primary barcode, promotes the oldest remaining
     * barcode on that unit to primary (or clears product_units.barcode when none remain).
     */
    public function detachBarcode(int $tenantId, int $barcodeId): void
    {
        DB::transaction(function () use ($tenantId, $barcodeId): void {
            $record = ProductBarcode::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->findOrFail($barcodeId);

            $unitId = (int) $record->product_unit_id;
            $wasPrimary = (bool) $record->is_primary;

            $record->delete();

            if (!$wasPrimary) {
                return;
            }

            $unit = ProductUnit::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->find($unitId);

            if (!$unit) {
                return;
            }

            $nextPrimary = ProductBarcode::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('product_unit_id', $unitId)
                ->orderBy('id')
                ->first();

            if ($nextPrimary) {
                $nextPrimary->update(['is_primary' => true]);
                $this->mirrorPrimaryBarcode($tenantId, $unit, (string) $nextPrimary->barcode);
            } else {
                $this->mirrorPrimaryBarcode($tenantId, $unit, null);
            }
        });
    }

    private function mirrorPrimaryBarcode(int $tenantId, ProductUnit $unit, ?string $barcode): void
    {
        DB::table('product_units')
            ->where('tenant_id', $tenantId)
            ->where('id', (int) $unit->id)
            ->update([
                'barcode' => $barcode,
                'updated_at' => now(),
            ]);

        $unit->barcode = $barcode;

        if ((bool) $unit->is_default_sale) {
            DB::table('products')
                ->where('tenant_id', $tenantId)
                ->where('id', (int) $unit->product_id)
                ->update([
                    'barcode' => $barcode,
                    'updated_at' => now(),
                ]);
        }
    }
}
