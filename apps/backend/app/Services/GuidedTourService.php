<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\GuidedTour;
use App\Models\GuidedTourStep;
use App\Models\Role;
use App\Models\User;
use App\Models\UserOnboardingState;
use App\Models\UserTourProgress;
use App\Support\DefaultGuidedTours;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class GuidedTourService
{
    /**
     * Resolve whether a user has access to a given role list and optional action code.
     *
     * @param list<string>|null $targetRoles
     */
    public function userMatchesAccess(User $user, ?array $targetRoles, ?string $requiredAction = null, ?Role $cachedRole = null): bool
    {
        $userRole = $this->resolveUserRoleKey($user);

        if (! empty($targetRoles)) {
            $normalizedAllowed = array_map(
                static fn ($r) => strtolower(trim((string) $r)),
                $targetRoles
            );

            if (! in_array('*', $normalizedAllowed, true) && ! in_array($userRole, $normalizedAllowed, true)) {
                return false;
            }
        }

        if ($requiredAction !== null && trim($requiredAction) !== '') {
            return $this->userHasActionPermission($user, trim($requiredAction), $cachedRole);
        }

        return true;
    }

    public function resolveUserRoleKey(User $user): string
    {
        $type = strtolower(trim((string) ($user->user_type ?? '')));
        if ($type !== '') {
            return $type;
        }

        return 'admin';
    }

    public function resolveUserRole(User $user): ?Role
    {
        if (! empty($user->role_id)) {
            return Role::find($user->role_id);
        }

        $employee = \App\Models\Employee::query()
            ->where('user_id', $user->id)
            ->when(
                $user->tenant_id !== null,
                fn ($q) => $q->where('tenant_id', $user->tenant_id)
            )
            ->with('role')
            ->first();

        return $employee?->role;
    }

    public function userHasActionPermission(User $user, string $actionCode, ?Role $cachedRole = null): bool
    {
        $userType = $this->resolveUserRoleKey($user);

        if ($userType === 'super_admin') {
            return true;
        }

        $role = $cachedRole ?? $this->resolveUserRole($user);
        if ($role) {
            return $role->hasActionPermission($actionCode);
        }

        // Tenant owners/admins without an explicit restrictive role retain full store admin permissions.
        return in_array($userType, ['admin', 'owner'], true);
    }

    /**
     * Build the full bootstrap payload for the authenticated user (strictly tenant/user isolated).
     *
     * @return array<string, mixed>
     */
    public function getBootstrapForUser(User $user): array
    {
        DefaultGuidedTours::ensureSeeded();

        $cachedRole = $this->resolveUserRole($user);

        $tours = GuidedTour::query()
            ->where('is_active', true)
            ->with('steps')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $progressByKey = UserTourProgress::query()
            ->where('user_id', $user->id)
            ->when(
                $user->tenant_id !== null,
                fn ($q) => $q->where('tenant_id', $user->tenant_id),
                fn ($q) => $q->whereNull('tenant_id')
            )
            ->get()
            ->keyBy('tour_key');

        $eligibleTours = [];
        foreach ($tours as $tour) {
            if (! $this->userMatchesAccess($user, $tour->target_roles, $tour->required_action, $cachedRole)) {
                continue;
            }

            /** @var Collection<int, GuidedTourStep> $filteredSteps */
            $filteredSteps = $tour->steps->filter(
                fn (GuidedTourStep $step) => $this->userMatchesAccess($user, null, $step->required_action, $cachedRole)
            )->values();

            if ($filteredSteps->isEmpty()) {
                continue;
            }

            /** @var UserTourProgress|null $progress */
            $progress = $progressByKey->get($tour->tour_key);
            $seenVersion = $progress ? (int) $progress->seen_version : 0;
            $hasUpdate = $progress !== null && $seenVersion > 0 && $seenVersion < (int) $tour->version;
            $isCompletedCurrent = $progress !== null
                && $progress->status === UserTourProgress::STATUS_COMPLETED
                && $seenVersion >= (int) $tour->version;
            $isSkippedCurrent = $progress !== null
                && in_array($progress->status, [UserTourProgress::STATUS_SKIPPED, UserTourProgress::STATUS_DISMISSED], true)
                && $seenVersion >= (int) $tour->version;

            $eligibleTours[] = [
                'id' => $tour->id,
                'tour_key' => $tour->tour_key,
                'title' => $tour->title,
                'description' => $tour->description,
                'route_pattern' => $tour->route_pattern,
                'version' => (int) $tour->version,
                'auto_launch' => (bool) $tour->auto_launch,
                'target_roles' => $tour->target_roles ?? [],
                'required_action' => $tour->required_action,
                'sort_order' => (int) $tour->sort_order,
                'steps' => $filteredSteps->map(fn (GuidedTourStep $s) => [
                    'id' => $s->id,
                    'step_key' => $s->step_key,
                    'step_order' => (int) $s->step_order,
                    'title' => $s->title,
                    'description' => $s->description,
                    'why_it_matters' => $s->why_it_matters,
                    'action_hint' => $s->action_hint,
                    'target_selector' => $s->target_selector,
                    'placement' => $s->placement ?: 'auto',
                    'is_interactive' => (bool) $s->is_interactive,
                    'required_action' => $s->required_action,
                    'mobile_container_hint' => $s->mobile_container_hint,
                    'audio_url' => $s->audio_url,
                ])->all(),
                'progress' => $progress ? [
                    'status' => $progress->status,
                    'last_step_index' => (int) $progress->last_step_index,
                    'seen_version' => $seenVersion,
                    'views_count' => (int) $progress->views_count,
                    'replayed_count' => (int) $progress->replayed_count,
                    'started_at' => $progress->started_at?->toIso8601String(),
                    'completed_at' => $progress->completed_at?->toIso8601String(),
                    'skipped_at' => $progress->skipped_at?->toIso8601String(),
                ] : null,
                'needs_update' => $hasUpdate,
                'is_new' => $progress === null,
                'should_auto_launch' => (bool) $tour->auto_launch && ! $isCompletedCurrent && ! $isSkippedCurrent && ! $hasUpdate,
            ];
        }

        $onboardingState = UserOnboardingState::query()
            ->where('user_id', $user->id)
            ->when(
                $user->tenant_id !== null,
                fn ($q) => $q->where('tenant_id', $user->tenant_id),
                fn ($q) => $q->whereNull('tenant_id')
            )
            ->first();

        $tenant = $user->tenant;
        $onboardingCompleted = $tenant
            ? ($tenant->onboarding_completed_at !== null)
            : ($onboardingState?->status === UserOnboardingState::STATUS_COMPLETED);

        return [
            'user_role' => $this->resolveUserRoleKey($user),
            'onboarding' => [
                'completed' => $onboardingCompleted,
                'status' => $onboardingCompleted
                    ? UserOnboardingState::STATUS_COMPLETED
                    : ($onboardingState?->status ?? UserOnboardingState::STATUS_NOT_STARTED),
                'current_step' => (int) ($onboardingState?->current_step ?? 0),
                'deferred' => ! $onboardingCompleted && $onboardingState?->status === UserOnboardingState::STATUS_DEFERRED,
                'welcome_tour_seen' => $onboardingState?->welcome_tour_seen_at !== null,
            ],
            'tours' => $eligibleTours,
        ];
    }

    /**
     * Record a user's progress event on a tour (enforcing eligibility and user/tenant isolation).
     */
    public function recordProgress(
        User $user,
        GuidedTour $tour,
        string $event,
        int $stepIndex = 0
    ): UserTourProgress {
        $now = Carbon::now();

        $progress = UserTourProgress::query()
            ->where('user_id', $user->id)
            ->where('tour_key', $tour->tour_key)
            ->first();

        if (! $progress) {
            $progress = new UserTourProgress([
                'user_id' => $user->id,
                'tenant_id' => $user->tenant_id,
                'tour_key' => $tour->tour_key,
                'status' => UserTourProgress::STATUS_IN_PROGRESS,
                'last_step_index' => 0,
                'seen_version' => 0,
                'views_count' => 0,
                'replayed_count' => 0,
            ]);
        }

        $progress->tenant_id = $user->tenant_id;
        $progress->last_step_index = max(0, $stepIndex);
        $progress->last_seen_at = $now;

        switch ($event) {
            case 'started':
                $progress->views_count = (int) $progress->views_count + 1;
                if (! $progress->started_at) {
                    $progress->started_at = $now;
                }
                if ($progress->status !== UserTourProgress::STATUS_COMPLETED || (int) $progress->seen_version < (int) $tour->version) {
                    $progress->status = UserTourProgress::STATUS_IN_PROGRESS;
                }
                $progress->seen_version = max((int) $progress->seen_version, (int) $tour->version);
                break;

            case 'replayed':
                $progress->views_count = (int) $progress->views_count + 1;
                $progress->replayed_count = (int) $progress->replayed_count + 1;
                if (! $progress->started_at) {
                    $progress->started_at = $now;
                }
                $progress->seen_version = max((int) $progress->seen_version, (int) $tour->version);
                break;

            case 'step':
                if (! $progress->started_at) {
                    $progress->started_at = $now;
                    $progress->views_count = max(1, (int) $progress->views_count);
                }
                $progress->seen_version = max((int) $progress->seen_version, (int) $tour->version);
                break;

            case 'completed':
                if (! $progress->started_at) {
                    $progress->started_at = $now;
                }
                $progress->views_count = max(1, (int) $progress->views_count);
                $progress->status = UserTourProgress::STATUS_COMPLETED;
                $progress->completed_at = $now;
                $progress->skipped_at = null;
                $progress->seen_version = (int) $tour->version;
                break;

            case 'skipped':
                if (! $progress->started_at) {
                    $progress->started_at = $now;
                }
                $progress->views_count = max(1, (int) $progress->views_count);
                $progress->status = UserTourProgress::STATUS_SKIPPED;
                $progress->skipped_at = $now;
                $progress->seen_version = (int) $tour->version;
                break;

            case 'dismissed':
                $progress->status = UserTourProgress::STATUS_DISMISSED;
                $progress->skipped_at = $now;
                $progress->seen_version = (int) $tour->version;
                break;
        }

        $progress->save();

        if ($tour->tour_key === 'admin_dashboard' && in_array($event, ['completed', 'skipped'], true)) {
            $state = UserOnboardingState::firstOrNew(['user_id' => $user->id]);
            $state->tenant_id = $user->tenant_id;
            $state->welcome_tour_seen_at = $now;
            $state->save();
        }

        return $progress->fresh();
    }

    /**
     * Super Admin view: all tours + steps + real aggregated analytics across all tenants.
     *
     * @return list<array<string, mixed>>
     */
    public function getToursWithAnalytics(): array
    {
        DefaultGuidedTours::ensureSeeded();

        $tours = GuidedTour::query()
            ->with('steps')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        // Explicitly bypass TenantScope for platform-level SuperAdmin analytics (AGENTS.md §4.1)
        $statsRows = UserTourProgress::withoutGlobalScopes()
            ->selectRaw('tour_key')
            ->selectRaw('COUNT(*) as unique_users')
            ->selectRaw('COALESCE(SUM(views_count), 0) as total_views')
            ->selectRaw('COALESCE(SUM(replayed_count), 0) as total_replays')
            ->selectRaw("SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count")
            ->selectRaw("SUM(CASE WHEN status IN ('skipped', 'dismissed') THEN 1 ELSE 0 END) as skipped_count")
            ->groupBy('tour_key')
            ->get()
            ->keyBy('tour_key');

        return $tours->map(function (GuidedTour $tour) use ($statsRows): array {
            $row = $statsRows->get($tour->tour_key);
            $uniqueUsers = (int) ($row->unique_users ?? 0);
            $completed = (int) ($row->completed_count ?? 0);
            $skipped = (int) ($row->skipped_count ?? 0);
            $totalViews = (int) ($row->total_views ?? 0);
            $totalReplays = (int) ($row->total_replays ?? 0);

            return [
                'id' => $tour->id,
                'tour_key' => $tour->tour_key,
                'title' => $tour->title,
                'description' => $tour->description,
                'route_pattern' => $tour->route_pattern,
                'version' => (int) $tour->version,
                'is_active' => (bool) $tour->is_active,
                'auto_launch' => (bool) $tour->auto_launch,
                'target_roles' => $tour->target_roles ?? [],
                'required_action' => $tour->required_action,
                'sort_order' => (int) $tour->sort_order,
                'updated_at' => $tour->updated_at?->toIso8601String(),
                'steps' => $tour->steps->map(fn (GuidedTourStep $s) => [
                    'id' => $s->id,
                    'step_key' => $s->step_key,
                    'step_order' => (int) $s->step_order,
                    'title' => $s->title,
                    'description' => $s->description,
                    'why_it_matters' => $s->why_it_matters,
                    'action_hint' => $s->action_hint,
                    'target_selector' => $s->target_selector,
                    'placement' => $s->placement ?: 'auto',
                    'is_interactive' => (bool) $s->is_interactive,
                    'required_action' => $s->required_action,
                    'mobile_container_hint' => $s->mobile_container_hint,
                    'audio_url' => $s->audio_url,
                ])->values()->all(),
                'analytics' => [
                    'unique_users' => $uniqueUsers,
                    'total_views' => $totalViews,
                    'total_replays' => $totalReplays,
                    'completed_count' => $completed,
                    'skipped_count' => $skipped,
                    'completion_rate' => $uniqueUsers > 0 ? round(($completed / $uniqueUsers) * 100, 1) : 0.0,
                    'skip_rate' => $uniqueUsers > 0 ? round(($skipped / $uniqueUsers) * 100, 1) : 0.0,
                ],
            ];
        })->values()->all();
    }
}
