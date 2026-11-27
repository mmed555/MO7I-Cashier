<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SubscriptionPlan;
use Illuminate\Http\JsonResponse;

class PublicPlansController extends Controller
{
    public function index(): JsonResponse
    {
        $plans = SubscriptionPlan::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->map(static function (SubscriptionPlan $plan): array {
                return [
                    'id' => $plan->id,
                    'slug' => $plan->slug,
                    'name' => $plan->name,
                    'description' => $plan->description,
                    'monthly_price' => $plan->monthly_price,
                    'yearly_price' => $plan->yearly_price,
                    'currency' => $plan->currency ?? 'SAR',
                    'trial_days' => $plan->trial_days,
                    'features' => $plan->features_json ?? [],
                    'limits' => [
                        'max_employees' => $plan->max_employees,
                        'max_branches' => $plan->max_branches,
                        'max_products' => $plan->max_products,
                        'max_warehouses' => $plan->max_warehouses,
                        'max_invoices' => $plan->max_invoices,
                        'max_devices' => $plan->max_devices,
                    ],
                ];
            })
            ->values();

        return response()->json([
            'success' => true,
            'data' => $plans,
        ]);
    }
}