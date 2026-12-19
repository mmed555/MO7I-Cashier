<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\SystemSetting;
use App\Services\AuditLogService;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;

class SystemSettingController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $group = $request->query('group');
        $map = $this->buildMaskedSettingsMap(is_string($group) && $group !== '' ? $group : null);

        return response()->json((object) $map);
    }

    public function update(Request $request): JsonResponse
    {
        // Case 1: { active_theme_id: int }
        if ($request->has('active_theme_id') && ! $request->has('settings')) {
            $validated = $request->validate([
                'active_theme_id' => ['required', 'integer', 'exists:themes,id'],
            ]);

            $themeId = (string) $validated['active_theme_id'];
            SystemSetting::updateOrCreate(
                ['setting_key' => 'active_theme_id'],
                [
                    'setting_value' => $themeId,
                    'group' => 'branding',
                    'is_secret' => false,
                ],
            );

            if ($request->user()) {
                $this->auditLogService->record(
                    action: 'settings.updated',
                    actor: $request->user(),
                    targetType: 'system_setting',
                    metadata: [
                        'group' => 'branding',
                        'keys' => ['active_theme_id'],
                    ],
                    request: $request,
                );
            }

            return response()->json([
                'message' => 'Active theme updated successfully',
                'settings' => ['active_theme_id' => $themeId],
            ]);
        }

        // Case 2: { group: string, settings: array } vs Case 3: flat key/value payload
        $explicitGroup = null;
        if ($request->has('settings') && is_array($request->input('settings'))) {
            $validated = $request->validate([
                'group' => ['nullable', 'string', 'max:64'],
                'settings' => ['required', 'array'],
            ]);
            $explicitGroup = ! empty($validated['group']) ? (string) $validated['group'] : null;
            $entries = $validated['settings'];
        } else {
            if ($request->filled('group')) {
                $explicitGroup = (string) $request->input('group');
            }
            $entries = $request->except(['_token', '_method', 'group']);
        }

        $updatedKeys = [];
        $skippedMaskedKeys = [];

        foreach ($entries as $key => $value) {
            if (! is_string($key) || trim($key) === '') {
                continue;
            }

            $existing = SystemSetting::where('setting_key', $key)->first();
            $resolvedGroup = $explicitGroup ?? ($existing?->group ?: $this->inferGroup($key));
            $isSecret = ($existing?->is_secret ?? false) || SystemSetting::isSecretKey($key);

            if ($isSecret) {
                $strValue = $value === null ? '' : (string) $value;
                if ($this->isMaskedPlaceholder($strValue)) {
                    $skippedMaskedKeys[] = $key;

                    continue;
                }

                $storedValue = $strValue === '' ? null : Crypt::encryptString($strValue);
            } else {
                $storedValue = $this->serializePlainValue($value);
            }

            SystemSetting::updateOrCreate(
                ['setting_key' => $key],
                [
                    'setting_value' => $storedValue,
                    'group' => $resolvedGroup,
                    'is_secret' => $isSecret,
                ],
            );

            $updatedKeys[] = $key;
        }

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'settings.updated',
                actor: $request->user(),
                targetType: 'system_setting',
                metadata: [
                    'group' => $explicitGroup,
                    'keys' => $updatedKeys,
                    'skipped_masked_keys' => $skippedMaskedKeys,
                ],
                request: $request,
            );
        }

        $returnedMap = $this->buildMaskedSettingsMap($explicitGroup);

        return response()->json([
            'message' => 'Settings updated successfully',
            'settings' => (object) $returnedMap,
        ]);
    }

    /**
     * @return array<string, string|null>
     */
    private function buildMaskedSettingsMap(?string $group = null): array
    {
        $query = SystemSetting::query()->orderBy('id');
        if ($group !== null) {
            $query->where('group', $group);
        }

        $map = [];
        foreach ($query->get() as $setting) {
            $key = (string) $setting->setting_key;
            $isSecret = (bool) $setting->is_secret || SystemSetting::isSecretKey($key);
            $rawValue = $setting->setting_value;

            if ($rawValue === null || $rawValue === '') {
                $map[$key] = $rawValue;

                continue;
            }

            if ($isSecret) {
                $plain = (string) $rawValue;
                try {
                    $plain = Crypt::decryptString($plain);
                } catch (DecryptException) {
                    // Already plaintext legacy entry
                }

                $map[$key] = $this->maskSecret($plain);
            } else {
                $map[$key] = $rawValue;
            }
        }

        return $map;
    }

    private function maskSecret(string $plain): string
    {
        if (mb_strlen($plain) > 4) {
            return '••••'.mb_substr($plain, -4);
        }

        return '••••••••';
    }

    private function isMaskedPlaceholder(string $value): bool
    {
        if ($value === '') {
            return false;
        }

        return str_contains($value, '••••') || preg_match('/^\*{4,}$/', $value) === 1;
    }

    private function serializePlainValue(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        if (is_bool($value)) {
            return $value ? '1' : '0';
        }
        if (is_array($value)) {
            return json_encode($value) ?: null;
        }

        return (string) $value;
    }

    private function inferGroup(string $key): string
    {
        $lower = strtolower($key);

        if (str_starts_with($lower, 'stripe_') || str_starts_with($lower, 'paymob_')) {
            return 'gateways';
        }
        if (str_starts_with($lower, 'smtp_') || str_starts_with($lower, 'mail_')) {
            return 'smtp';
        }
        if (str_starts_with($lower, 'whatsapp_')) {
            return 'whatsapp';
        }
        if (str_starts_with($lower, 'demo_') || str_contains($lower, '_demo_')) {
            return 'demo';
        }
        if (str_starts_with($lower, 'enforce_') || str_contains($lower, '2fa') || str_starts_with($lower, 'security_')) {
            return 'security';
        }
        if (str_starts_with($lower, 'nova_') || str_starts_with($lower, 'saqr_voice_')) {
            return 'nova';
        }
        if (str_starts_with($lower, 'serper_')) {
            return 'media_search';
        }
        if ($lower === 'active_theme_id' || str_starts_with($lower, 'brand_') || str_starts_with($lower, 'theme_')) {
            return 'branding';
        }

        return 'general';
    }
}
