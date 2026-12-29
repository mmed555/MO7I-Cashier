<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

class SupervisorOverride extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'supervisor_overrides';

    protected $guarded = [];

    protected $casts = [
        'metadata' => 'array',
        'is_suspicious' => 'boolean',
        'authorized_at' => 'datetime',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function supervisor()
    {
        return $this->supervisor_type === 'user'
            ? $this->belongsTo(User::class, 'supervisor_id')
            : $this->belongsTo(Employee::class, 'supervisor_id');
    }

    public function cashier()
    {
        return $this->cashier_type === 'user'
            ? $this->belongsTo(User::class, 'cashier_id')
            : $this->belongsTo(Employee::class, 'cashier_id');
    }

    /**
     * Atomically validate and consume a single-use supervisor override token.
     *
     * @param  string|array<int, string>  $allowedActions
     */
    public static function consumeToken(
        ?string $token,
        string|array $allowedActions,
        ?int $tenantId = null,
        ?int $consumedByUserId = null,
        ?string $consumedAction = null,
    ): ?self {
        if (!is_string($token) || trim($token) === '') {
            return null;
        }

        $trimmedToken = trim($token);
        $actions = is_array($allowedActions) ? $allowedActions : [$allowedActions];

        return DB::transaction(function () use ($trimmedToken, $actions, $tenantId, $consumedByUserId, $consumedAction) {
            $query = self::query()->where('override_token', $trimmedToken);

            if ($tenantId !== null) {
                $query->where('tenant_id', $tenantId);
            }

            $override = $query->lockForUpdate()->first();
            if (!$override) {
                return null;
            }

            if ($tenantId !== null && (int) $override->tenant_id !== $tenantId) {
                return null;
            }

            // Accept 'approved' and 'flagged' (fraud-guard warning), reject anything else
            if (!in_array($override->status, ['approved', 'flagged'], true)) {
                return null;
            }

            $metadata = is_array($override->metadata) ? $override->metadata : [];
            if (!empty($metadata['consumed_at'])) {
                return null;
            }

            if ($override->authorized_at && Carbon::parse($override->authorized_at)->addMinutes(15)->isPast()) {
                return null;
            }

            $matchesAction = in_array($override->action_code, $actions, true)
                || in_array($override->action_name, $actions, true);

            if (!$matchesAction) {
                return null;
            }

            $metadata['consumed_at'] = now()->toIso8601String();
            $metadata['consumed_by_user_id'] = $consumedByUserId;
            if ($consumedAction !== null) {
                $metadata['consumed_action'] = $consumedAction;
            }

            $override->metadata = $metadata;
            $override->save();

            return $override;
        });
    }
}
