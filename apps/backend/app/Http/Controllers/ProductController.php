<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class ProductController extends Controller
{
    public function index(Request $request)
    {
        // For testing, we mock the tenant_id as 1
        config(['tenant.current_id' => 1]);
        
        $query = \App\Models\Product::query();
        
        if ($request->has('category') && $request->category !== 'الكل') {
            $query->where('category', $request->category);
        }
        
        if ($request->has('search') && !empty($request->search)) {
            $s = $request->search;
            $query->where(function($q) use ($s) {
                $q->where('name', 'ilike', "%{$s}%")
                  ->orWhere('barcode', 'like', "%{$s}%");
            });
        }
        
        $products = $query->orderBy('id', 'asc')->get();
        
        return response()->json([
            'status' => 'success',
            'data' => [
                'data' => $products,
                'total' => $products->count()
            ]
        ]);
    }
}
