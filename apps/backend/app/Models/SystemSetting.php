<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Log;

class SystemSetting extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'is_secret' => 'boolean',
        ];
    }

    public static function isSecretKey(string $key): bool
    {
        return preg_match('/(secret|password|token|api_key|private_key|hmac|webhook_url)/i', $key) === 1;
    }

    public static function getDecrypted(string $key, ?string $default = null): ?string
    {
        $setting = static::where('setting_key', $key)->first();
        if (! $setting || $setting->setting_value === null || $setting->setting_value === '') {
            return $default;
        }

        $value = (string) $setting->setting_value;
        if ($setting->is_secret || static::isSecretKey($key)) {
            try {
                return Crypt::decryptString($value);
            } catch (DecryptException) {
                Log::alert('system_setting.decrypt_failed', [
                    'setting_key' => $key,
                ]);
                return null;
            }
        }

        return $value;
    }
}
