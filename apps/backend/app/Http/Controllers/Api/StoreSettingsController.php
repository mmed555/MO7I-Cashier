<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StoreSettingsController extends Controller
{
    private const ALLOWED_CURRENCIES = ['SAR', 'EGP', 'USD', 'AED', 'KWD', 'BHD', 'OMR', 'QAR'];

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user?->tenant_id) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $tenant = Tenant::find($user->tenant_id);

        return response()->json([
            'status' => 'success',
            'data' => [
                'currency' => strtoupper((string) ($tenant?->currency ?: 'SAR')),
                'store_name' => $tenant?->name,
            ],
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user?->tenant_id) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'currency' => ['required', 'string', 'max:10', Rule::in(self::ALLOWED_CURRENCIES)],
        ]);

        $tenant = Tenant::findOrFail($user->tenant_id);
        $tenant->currency = strtoupper($validated['currency']);
        $tenant->save();

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث إعدادات المتجر بنجاح.',
            'data' => [
                'currency' => $tenant->currency,
            ],
        ]);
    }
}