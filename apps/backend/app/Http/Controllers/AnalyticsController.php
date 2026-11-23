<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class AnalyticsController extends Controller
{
    public function index()
    {
        // Simple mock calculations for the SaaS dashboard
        $activeTenants = \App\Models\Tenant::where('is_active', true)->count();
        $mrr = $activeTenants * 150; // assuming avg 150$/mo
        $arr = $mrr * 12;
        $churnRate = 2.4; // fake percentage

        return response()->json([
            'mrr' => $mrr,
            'arr' => $arr,
            'active_tenants' => $activeTenants,
            'churn_rate' => $churnRate,
            'top_plans' => [
                ['name' => 'الباقة المتقدمة', 'subscribers' => 45],
                ['name' => 'الباقة الأساسية', 'subscribers' => 120]
            ]
        ]);
    }
}
