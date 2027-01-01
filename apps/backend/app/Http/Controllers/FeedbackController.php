<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\CustomerFeedback;
use App\Models\FeedbackVote;
use App\Services\AuditLogService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FeedbackController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $isSuperAdminRoute = $request->is('api/super-admin/*');

        $query = $isSuperAdminRoute
            ? CustomerFeedback::withoutGlobalScopes()->with(['tenant:id,name,slug', 'user:id,name,email'])
            : CustomerFeedback::with(['tenant:id,name', 'user:id,name']);

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }

        if ($request->filled('type')) {
            $query->where('type', (string) $request->query('type'));
        }

        if ($isSuperAdminRoute && $request->filled('tenant_id')) {
            $query->where('tenant_id', $request->integer('tenant_id'));
        }

        return response()->json($query->orderByDesc('id')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'string', 'in:bug,feature,feature_request,suggestion,general'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:5000'],
        ]);

        $user = $request->user('sanctum') ?? $request->user();
        $tenantId = (app()->bound('current_tenant_id') ? app('current_tenant_id') : null)
            ?? $user?->tenant_id;

        if (! $tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to submit feedback.',
                'code' => 'TENANT_CONTEXT_REQUIRED',
            ], 422);
        }

        $feedback = CustomerFeedback::create([
            'tenant_id' => $tenantId,
            'user_id' => $user?->id,
            'type' => $validated['type'],
            'title' => $validated['title'],
            'description' => $validated['description'],
            'status' => 'pending',
            'votes_count' => 0,
        ]);

        return response()->json($feedback->load(['tenant:id,name', 'user:id,name']), 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $isSuperAdminRoute = $request->is('api/super-admin/*');

        $query = $isSuperAdminRoute
            ? CustomerFeedback::withoutGlobalScopes()->with(['tenant:id,name,slug', 'user:id,name,email'])
            : CustomerFeedback::with(['tenant:id,name', 'user:id,name']);

        return response()->json($query->findOrFail($id));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $feedback = CustomerFeedback::withoutGlobalScopes()->findOrFail($id);

        $validated = $request->validate([
            'status' => ['sometimes', 'string', 'in:pending,reviewed,in_progress,completed,rejected'],
            'admin_reply' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ]);

        $updates = [];
        if (array_key_exists('status', $validated)) {
            $updates['status'] = $validated['status'];
        }
        if (array_key_exists('admin_reply', $validated)) {
            $updates['admin_reply'] = $validated['admin_reply'];
            $updates['replied_at'] = $validated['admin_reply'] !== null && trim($validated['admin_reply']) !== ''
                ? Carbon::now()
                : null;
        }

        $feedback->update($updates);

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'feedback.updated',
                actor: $request->user(),
                targetType: 'customer_feedback',
                targetId: $feedback->id,
                tenantId: $feedback->tenant_id,
                metadata: [
                    'status' => $feedback->status,
                    'has_reply' => ! empty($feedback->admin_reply),
                ],
                request: $request,
            );
        }

        return response()->json($feedback->fresh(['tenant', 'user']));
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $feedback = CustomerFeedback::withoutGlobalScopes()->findOrFail($id);
        $snapshot = [
            'id' => $feedback->id,
            'tenant_id' => $feedback->tenant_id,
            'title' => $feedback->title,
        ];

        $feedback->delete();

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'feedback.deleted',
                actor: $request->user(),
                targetType: 'customer_feedback',
                targetId: $snapshot['id'],
                tenantId: $snapshot['tenant_id'],
                metadata: $snapshot,
                request: $request,
            );
        }

        return response()->json(null, 204);
    }

    public function toggleVote(Request $request, int $id): JsonResponse
    {
        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $feedback = CustomerFeedback::findOrFail($id);

        $result = DB::transaction(function () use ($feedback, $user): array {
            $existingVote = FeedbackVote::where('feedback_id', $feedback->id)
                ->where('user_id', $user->id)
                ->first();

            if ($existingVote) {
                $existingVote->delete();
                $voted = false;
            } else {
                FeedbackVote::create([
                    'feedback_id' => $feedback->id,
                    'user_id' => $user->id,
                ]);
                $voted = true;
            }

            $count = FeedbackVote::where('feedback_id', $feedback->id)->count();
            $feedback->update(['votes_count' => $count]);

            return [
                'feedback_id' => $feedback->id,
                'voted' => $voted,
                'votes_count' => $count,
            ];
        });

        return response()->json($result);
    }
}
