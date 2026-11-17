<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class PlanController extends Controller
{
    public function index()
    {
        return response()->json(\App\Models\SubscriptionPlan::all());
    }

    public function store(Request $request)
    {
        $plan = \App\Models\SubscriptionPlan::create($request->all());
        return response()->json($plan, 201);
    }

    public function show($id)
    {
        return response()->json(\App\Models\SubscriptionPlan::findOrFail($id));
    }

    public function update(Request $request, $id)
    {
        $plan = \App\Models\SubscriptionPlan::findOrFail($id);
        $plan->update($request->all());
        return response()->json($plan);
    }

    public function destroy($id)
    {
        \App\Models\SubscriptionPlan::findOrFail($id)->delete();
        return response()->json(null, 204);
    }
}
