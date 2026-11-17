<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class TenantController extends Controller
{
    public function index()
    {
        return response()->json(\App\Models\Tenant::all());
    }

    public function store(Request $request)
    {
        $tenant = \App\Models\Tenant::create($request->all());
        return response()->json($tenant, 201);
    }

    public function show($id)
    {
        return response()->json(\App\Models\Tenant::findOrFail($id));
    }

    public function update(Request $request, $id)
    {
        $tenant = \App\Models\Tenant::findOrFail($id);
        $tenant->update($request->all());
        return response()->json($tenant);
    }

    public function destroy($id)
    {
        \App\Models\Tenant::findOrFail($id)->delete();
        return response()->json(null, 204);
    }
}
