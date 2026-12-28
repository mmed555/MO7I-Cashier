<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TenantStoreProfile extends Model
{
    use HasFactory;

    protected $table = 'tenant_store_profiles';

    protected $guarded = [];

    protected $casts = [
        'logos_json' => 'array',
        'contact_json' => 'array',
        'policies_json' => 'array',
        'invoice_prefs_json' => 'array',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    /**
     * @return array<string, string|null>
     */
    public static function defaultLogos(): array
    {
        return [
            'logo_primary' => null,
            'logo_dark' => null,
            'logo_thermal' => null,
            'favicon' => null,
            'official_stamp' => null,
            'signature_image' => null,
            'storefront_cover' => null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function defaultContact(): array
    {
        return [
            'support_email' => null,
            'whatsapp_number' => null,
            'secondary_phone' => null,
            'city' => null,
            'postal_code' => null,
            'map_url' => null,
            'working_hours' => null,
            'social' => [
                'instagram' => null,
                'tiktok' => null,
                'x' => null,
                'facebook' => null,
                'snapchat' => null,
                'youtube' => null,
            ],
        ];
    }

    /**
     * @return array<string, string|null>
     */
    public static function defaultPolicies(): array
    {
        return [
            'privacy_policy' => null,
            'terms_conditions' => null,
            'return_policy' => null,
            'return_policy_summary' => null,
            'shipping_policy' => null,
            'warranty_policy' => null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function defaultInvoicePrefs(): array
    {
        return [
            'invoice_prefix' => 'INV-',
            'quotation_prefix' => 'QT-',
            'return_prefix' => 'RET-',
            'default_qr_mode' => 'auto',
            'auto_open_pdf_after_pos_sale' => false,
            'default_copies' => 1,
        ];
    }

    /**
     * @param array<string, mixed>|null $existing
     * @param array<string, mixed>|null $patch
     * @return array<string, string|null>
     */
    public static function mergeLogos(?array $existing, ?array $patch = null): array
    {
        $base = array_merge(self::defaultLogos(), self::onlyKeys($existing, self::defaultLogos()));
        if ($patch !== null) {
            foreach (array_keys(self::defaultLogos()) as $key) {
                if (array_key_exists($key, $patch)) {
                    $base[$key] = $patch[$key] !== null ? (string) $patch[$key] : null;
                }
            }
        }

        return $base;
    }

    /**
     * @param array<string, mixed>|null $existing
     * @param array<string, mixed>|null $patch
     * @return array<string, mixed>
     */
    public static function mergeContact(?array $existing, ?array $patch = null): array
    {
        $defaults = self::defaultContact();
        $defaultSocial = $defaults['social'];

        $existingSocial = is_array($existing['social'] ?? null) ? $existing['social'] : [];
        $social = array_merge($defaultSocial, self::onlyKeys($existingSocial, $defaultSocial));

        $base = array_merge($defaults, self::onlyKeys($existing, $defaults));
        $base['social'] = $social;

        if ($patch !== null) {
            foreach (array_keys($defaults) as $key) {
                if ($key === 'social') {
                    continue;
                }
                if (array_key_exists($key, $patch)) {
                    $base[$key] = $patch[$key] !== null ? (string) $patch[$key] : null;
                }
            }
            if (array_key_exists('social', $patch) && is_array($patch['social'])) {
                foreach (array_keys($defaultSocial) as $socialKey) {
                    if (array_key_exists($socialKey, $patch['social'])) {
                        $val = $patch['social'][$socialKey];
                        $base['social'][$socialKey] = $val !== null ? (string) $val : null;
                    }
                }
            }
        }

        return $base;
    }

    /**
     * @param array<string, mixed>|null $existing
     * @param array<string, mixed>|null $patch
     * @return array<string, string|null>
     */
    public static function mergePolicies(?array $existing, ?array $patch = null): array
    {
        $base = array_merge(self::defaultPolicies(), self::onlyKeys($existing, self::defaultPolicies()));
        if ($patch !== null) {
            foreach (array_keys(self::defaultPolicies()) as $key) {
                if (array_key_exists($key, $patch)) {
                    $base[$key] = $patch[$key] !== null ? (string) $patch[$key] : null;
                }
            }
        }

        return $base;
    }

    /**
     * @param array<string, mixed>|null $existing
     * @param array<string, mixed>|null $patch
     * @return array<string, mixed>
     */
    public static function mergeInvoicePrefs(?array $existing, ?array $patch = null): array
    {
        $defaults = self::defaultInvoicePrefs();
        $base = array_merge($defaults, self::onlyKeys($existing, $defaults));

        if ($patch !== null) {
            foreach (array_keys($defaults) as $key) {
                if (!array_key_exists($key, $patch)) {
                    continue;
                }
                $val = $patch[$key];
                $base[$key] = match ($key) {
                    'auto_open_pdf_after_pos_sale' => (bool) $val,
                    'default_copies' => $val !== null ? max(1, min(10, (int) $val)) : 1,
                    default => $val !== null ? (string) $val : $defaults[$key],
                };
            }
        }

        return $base;
    }

    /**
     * @return array<string, mixed>
     */
    public static function formatPayload(?self $profile, ?Tenant $tenant = null): array
    {
        $theme = is_array($tenant?->theme_settings) ? $tenant->theme_settings : [];
        $logos = self::mergeLogos($profile?->logos_json);
        if (empty($logos['logo_primary'])) {
            $fallbackLogo = $tenant?->logo ?: ($theme['logo_url'] ?? null);
            $logos['logo_primary'] = is_string($fallbackLogo) && $fallbackLogo !== '' ? $fallbackLogo : null;
        }

        return [
            'store_name_en' => $profile?->store_name_en,
            'tagline' => $profile?->tagline,
            'about_us' => $profile?->about_us,
            'primary_color' => $profile?->primary_color ?: ($theme['primary_color'] ?? '#0F4C3A'),
            'secondary_color' => $profile?->secondary_color ?: '#F6C667',
            'logos' => $logos,
            'contact' => self::mergeContact($profile?->contact_json),
            'policies' => self::mergePolicies($profile?->policies_json),
            'invoice_prefs' => self::mergeInvoicePrefs($profile?->invoice_prefs_json),
        ];
    }

    /**
     * @param array<string, mixed>|null $source
     * @param array<string, mixed> $allowed
     * @return array<string, mixed>
     */
    private static function onlyKeys(?array $source, array $allowed): array
    {
        if (!is_array($source)) {
            return [];
        }

        return array_intersect_key($source, $allowed);
    }
}
