<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ProductAttribute;
use App\Models\ProductAttributeValue;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ProductAttributeController extends Controller
{
    private function resolveTenantId(): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : (auth()->user()?->tenant_id ? (int) auth()->user()->tenant_id : null);

        return $tenantId ?: null;
    }

    public function index(): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json([
                'status' => 'success',
                'data' => [],
            ]);
        }

        $attributes = ProductAttribute::query()
            ->where('tenant_id', $tenantId)
            ->with('values')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $attributes,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'code' => [
                'nullable',
                'string',
                'max:60',
                Rule::unique('product_attributes', 'code')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'sort_order' => ['nullable', 'integer'],
            'values' => ['nullable', 'array'],
            'values.*.value' => ['required', 'string', 'max:100'],
            'values.*.color_hex' => ['nullable', 'string', 'max:16'],
            'values.*.sort_order' => ['nullable', 'integer'],
        ]);

        $code = isset($validated['code']) && trim($validated['code']) !== ''
            ? $this->normalizeCode($validated['code'])
            : $this->generateUniqueCode($tenantId, $validated['name']);

        $attribute = DB::transaction(function () use ($tenantId, $validated, $code): ProductAttribute {
            $attr = ProductAttribute::create([
                'tenant_id' => $tenantId,
                'name' => trim($validated['name']),
                'code' => $code,
                'sort_order' => (int) ($validated['sort_order'] ?? 0),
            ]);

            foreach (($validated['values'] ?? []) as $idx => $valData) {
                $valText = trim((string) $valData['value']);
                if ($valText === '') {
                    continue;
                }

                ProductAttributeValue::firstOrCreate(
                    [
                        'tenant_id' => $tenantId,
                        'attribute_id' => $attr->id,
                        'value' => $valText,
                    ],
                    [
                        'color_hex' => $valData['color_hex'] ?? null,
                        'sort_order' => (int) ($valData['sort_order'] ?? $idx),
                    ]
                );
            }

            return $attr->load('values');
        });

        return response()->json([
            'status' => 'success',
            'data' => $attribute,
        ], 201);
    }

    public function storeValue(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $attribute = ProductAttribute::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $validated = $request->validate([
            'value' => [
                'required',
                'string',
                'max:100',
                Rule::unique('product_attribute_values', 'value')->where(
                    fn ($q) => $q->where('tenant_id', $tenantId)->where('attribute_id', $attribute->id)
                ),
            ],
            'color_hex' => ['nullable', 'string', 'max:16'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        $value = ProductAttributeValue::create([
            'tenant_id' => $tenantId,
            'attribute_id' => $attribute->id,
            'value' => trim($validated['value']),
            'color_hex' => $validated['color_hex'] ?? null,
            'sort_order' => (int) ($validated['sort_order'] ?? 0),
        ]);

        return response()->json([
            'status' => 'success',
            'data' => $value,
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $attribute = ProductAttribute::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'code' => [
                'sometimes',
                'required',
                'string',
                'max:60',
                Rule::unique('product_attributes', 'code')
                    ->where(fn ($q) => $q->where('tenant_id', $tenantId))
                    ->ignore($attribute->id),
            ],
            'sort_order' => ['nullable', 'integer'],
        ]);

        if (isset($validated['name'])) {
            $validated['name'] = trim($validated['name']);
        }
        if (isset($validated['code'])) {
            $validated['code'] = $this->normalizeCode($validated['code']);
        }

        $attribute->update($validated);

        return response()->json([
            'status' => 'success',
            'data' => $attribute->fresh('values'),
        ]);
    }

    public function updateValue(Request $request, int $valueId): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $value = ProductAttributeValue::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($valueId);

        $validated = $request->validate([
            'value' => [
                'sometimes',
                'required',
                'string',
                'max:100',
                Rule::unique('product_attribute_values', 'value')
                    ->where(fn ($q) => $q->where('tenant_id', $tenantId)->where('attribute_id', $value->attribute_id))
                    ->ignore($value->id),
            ],
            'color_hex' => ['nullable', 'string', 'max:16'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        if (isset($validated['value'])) {
            $validated['value'] = trim($validated['value']);
        }

        $value->update($validated);

        return response()->json([
            'status' => 'success',
            'data' => $value->fresh(),
        ]);
    }

    public function destroy(int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $attribute = ProductAttribute::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $inUse = DB::table('product_family_attributes')
            ->where('tenant_id', $tenantId)
            ->where('attribute_id', $attribute->id)
            ->exists()
            || DB::table('product_attribute_value_assignments')
                ->where('tenant_id', $tenantId)
                ->where('attribute_id', $attribute->id)
                ->exists();

        if ($inUse) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن حذف خاصية مستخدمة في عائلات أو أصناف حالية.',
            ], 409);
        }

        $attribute->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الخاصية بنجاح.',
        ]);
    }

    private function normalizeCode(string $raw): string
    {
        $code = mb_strtolower(trim($raw), 'UTF-8');
        $code = preg_replace('/[^\p{L}\p{N}_-]+/u', '_', $code) ?? '';
        $code = trim($code, '_-');

        return mb_substr($code !== '' ? $code : 'attr_' . strtolower(Str::random(5)), 0, 60, 'UTF-8');
    }

    private function generateUniqueCode(int $tenantId, string $name): string
    {
        $base = $this->normalizeCode($name);
        $candidate = $base;
        $suffix = 2;

        while (ProductAttribute::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('code', $candidate)
            ->exists()) {
            $suffixStr = '_' . $suffix;
            $candidate = mb_substr($base, 0, 60 - mb_strlen($suffixStr, 'UTF-8'), 'UTF-8') . $suffixStr;
            $suffix++;
        }

        return $candidate;
    }
}
