<?php

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = AuditLog::with([
            'actor:id,name,email,user_type,platform_role',
            'tenant:id,name,slug',
        ])->orderByDesc('id');

        if ($request->filled('action')) {
            $action = trim((string) $request->input('action'));
            if (str_contains($action, '*')) {
                $pattern = str_replace('*', '%', $action);
                $query->where('action', 'like', $pattern);
            } else {
                $query->where('action', $action);
            }
        }

        if ($request->filled('actor_id')) {
            $query->where('actor_id', $request->integer('actor_id'));
        }

        if ($request->filled('tenant_id')) {
            $query->where('tenant_id', $request->integer('tenant_id'));
        }

        if ($request->filled('target_type')) {
            $query->where('target_type', $request->input('target_type'));
        }

        if ($request->filled('target_id')) {
            $query->where('target_id', (string) $request->input('target_id'));
        }

        if ($request->filled('from')) {
            $query->where('created_at', '>=', $request->input('from'));
        }

        if ($request->filled('to')) {
            $query->where('created_at', '<=', $request->input('to'));
        }

        $perPage = max(1, min(100, $request->integer('per_page', 50)));

        return response()->json($query->paginate($perPage));
    }
}
