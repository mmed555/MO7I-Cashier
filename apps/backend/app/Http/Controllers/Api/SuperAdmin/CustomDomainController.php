<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Services\AuditLogService;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CustomDomainController extends Controller
{
    private static ?Closure $cnameResolver = null;

    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {
    }

    public static function resolveCnameUsing(?Closure $resolver): void
    {
        self::$cnameResolver = $resolver;
    }

    public function update(Request $request, int $tenantId): JsonResponse
    {
        $tenant = Tenant::findOrFail($tenantId);

        $rawDomain = $request->input('domain');
        $normalized = $this->normalizeDomain($rawDomain);
        $request->merge(['domain' => $normalized]);

        $validated = $request->validate([
            'domain' => [
                'nullable',
                'string',
                'max:255',
                'regex:/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i',
                Rule::unique('tenants', 'domain')->ignore($tenant->id),
            ],
        ]);

        $domain = $validated['domain'] ?? null;

        $tenant->forceFill([
            'domain' => $domain,
            'domain_verified_at' => null,
        ])->save();

        $this->auditLogService->record(
            action: 'tenant.domain_updated',
            targetType: 'tenant',
            targetId: $tenant->id,
            tenantId: $tenant->id,
            metadata: ['domain' => $domain],
            request: $request,
        );

        return response()->json($tenant->fresh(['plan']));
    }

    public function verify(Request $request, int $tenantId): JsonResponse
    {
        $tenant = Tenant::findOrFail($tenantId);
        $expectedCname = (string) (config('app.cname_target') ?: env('APP_CNAME_TARGET', 'app.mo7i-cashier.com'));

        if (empty($tenant->domain)) {
            return response()->json([
                'domain' => null,
                'verified' => false,
                'domain_verified_at' => null,
                'expected_cname' => $expectedCname,
                'message' => 'لم يتم تعيين نطاق مخصص لهذا المتجر.',
            ], 422);
        }

        $normalizedExpected = $this->normalizeCnameTarget($expectedCname);
        $targets = $this->lookupCnameTargets($tenant->domain);
        $verified = in_array($normalizedExpected, $targets, true);

        if ($verified) {
            $verifiedAt = now();
            $tenant->forceFill(['domain_verified_at' => $verifiedAt])->save();

            $this->auditLogService->record(
                action: 'tenant.domain_verified',
                targetType: 'tenant',
                targetId: $tenant->id,
                tenantId: $tenant->id,
                metadata: [
                    'domain' => $tenant->domain,
                    'expected_cname' => $expectedCname,
                    'resolved_targets' => $targets,
                ],
                request: $request,
            );

            return response()->json([
                'domain' => $tenant->domain,
                'verified' => true,
                'domain_verified_at' => $verifiedAt->toIso8601String(),
                'expected_cname' => $expectedCname,
                'message' => 'تم التحقق من سجل CNAME وتفعيل النطاق المخصص بنجاح.',
            ]);
        }

        $tenant->forceFill(['domain_verified_at' => null])->save();

        $this->auditLogService->record(
            action: 'tenant.domain_verification_failed',
            targetType: 'tenant',
            targetId: $tenant->id,
            tenantId: $tenant->id,
            metadata: [
                'domain' => $tenant->domain,
                'expected_cname' => $expectedCname,
                'resolved_targets' => $targets,
            ],
            request: $request,
        );

        return response()->json([
            'domain' => $tenant->domain,
            'verified' => false,
            'domain_verified_at' => null,
            'expected_cname' => $expectedCname,
            'message' => "لم يتم العثور على سجل CNAME مطابق يشير إلى {$expectedCname}.",
        ]);
    }

    private function normalizeDomain(mixed $domain): ?string
    {
        if (!is_string($domain)) {
            return null;
        }

        $cleaned = strtolower(trim($domain));
        $cleaned = preg_replace('#^https?://#i', '', $cleaned) ?? $cleaned;
        $cleaned = explode('/', $cleaned)[0];
        $cleaned = rtrim($cleaned, '.');

        return $cleaned === '' ? null : $cleaned;
    }

    private function normalizeCnameTarget(string $target): string
    {
        return strtolower(rtrim(trim($target), '.'));
    }

    /**
     * @return array<int, string>
     */
    private function lookupCnameTargets(string $domain): array
    {
        if (self::$cnameResolver !== null) {
            $records = (self::$cnameResolver)($domain);
        } else {
            $records = @dns_get_record($domain, DNS_CNAME);
        }

        if (!is_array($records)) {
            return [];
        }

        $targets = [];
        foreach ($records as $record) {
            if (is_string($record)) {
                $targets[] = $this->normalizeCnameTarget($record);
                continue;
            }
            if (is_array($record) && isset($record['target']) && is_string($record['target'])) {
                $targets[] = $this->normalizeCnameTarget($record['target']);
            }
        }

        return array_values(array_filter(array_unique($targets)));
    }
}
