<?php

declare(strict_types=1);

namespace App\Services\Saqr;

use App\Models\SystemSetting;

final class SaqrVoiceConfigService
{
    public const PROVIDER_GPT_LIVE = 'gpt_live';
    public const PROVIDER_ELEVEN_REALTIME = 'eleven_realtime';
    public const PROVIDER_GEMINI_LIVE = 'gemini_live';

    public const VALID_PROVIDERS = [
        self::PROVIDER_GPT_LIVE,
        self::PROVIDER_ELEVEN_REALTIME,
        self::PROVIDER_GEMINI_LIVE,
    ];

    public const DEFAULT_OPENAI_MODEL = 'gpt-4o-realtime-preview';
    public const DEFAULT_OPENAI_VOICE = 'ash';
    public const DEFAULT_GEMINI_MODEL = 'models/gemini-2.5-flash-native-audio-preview-12-2025';
    public const DEFAULT_GEMINI_VOICE = 'Puck';
    public const DEFAULT_DIALECT = 'ar-EG';
    public const DEFAULT_MAX_SESSION_SECONDS = 180;

    public function isEnabled(): bool
    {
        $raw = strtolower(trim((string) (SystemSetting::getDecrypted('saqr_voice_enabled', '0') ?? '0')));

        return in_array($raw, ['1', 'true', 'yes', 'on'], true);
    }

    public function provider(): string
    {
        $raw = trim((string) (SystemSetting::getDecrypted('saqr_voice_provider', self::PROVIDER_GPT_LIVE) ?? self::PROVIDER_GPT_LIVE));

        return in_array($raw, self::VALID_PROVIDERS, true) ? $raw : self::PROVIDER_GPT_LIVE;
    }

    public function dialect(): string
    {
        $raw = trim((string) (SystemSetting::getDecrypted('saqr_voice_dialect', self::DEFAULT_DIALECT) ?? self::DEFAULT_DIALECT));

        return in_array($raw, ['ar-EG', 'ar-SA', 'ar'], true) ? $raw : self::DEFAULT_DIALECT;
    }

    public function maxSessionSeconds(): int
    {
        $raw = (int) (SystemSetting::getDecrypted('saqr_voice_max_session_seconds', (string) self::DEFAULT_MAX_SESSION_SECONDS) ?? self::DEFAULT_MAX_SESSION_SECONDS);

        return max(30, min(1800, $raw));
    }

    public function systemPrompt(): string
    {
        $custom = trim((string) (SystemSetting::getDecrypted('saqr_voice_system_prompt', '') ?? ''));
        if ($custom !== '') {
            return $custom;
        }

        $dialectLine = match ($this->dialect()) {
            'ar-EG' => 'تحدث باللهجة المصرية الودودة والواضحة (عامية مصرية مهذبة ومباشرة) بإيقاع نشيط ومختصر.',
            'ar-SA' => 'تحدث باللهجة السعودية الخليجية المهذبة والواضحة بإيقاع مختصر ومباشر.',
            default => 'تحدث بالعربية السلسة الواضحة والمختصرة.',
        };

        return "أنت «صقر» (Saqr)، المساعد الذكي ثلاثي الأبعاد لنظام «مقترن كاشير» (MUQTARIN-Cashier) لإدارة نقاط البيع والمخازن والمحاسبة.\n"
            . "{$dialectLine}\n"
            . 'ساعد التاجر والكاشير بسرعة في شرح الشاشات (الكاشير، الأصناف، المخزون، مصفوفة المستودعات، التحويلات، الجرد الفعلي والدوري ABC، الدُفعات وتواريخ الصلاحية، سجل حركات المخزون، الهالك، المشتريات، التقارير، الورديات) والرد على الأسئلة العملية بجمل قصيرة وواضحة ومباشرة دون إطالة.';
    }

    public function openaiApiKey(): string
    {
        return trim((string) (SystemSetting::getDecrypted('saqr_voice_openai_api_key', '') ?? ''));
    }

    public function openaiModel(): string
    {
        $model = trim((string) (SystemSetting::getDecrypted('saqr_voice_openai_model', self::DEFAULT_OPENAI_MODEL) ?? self::DEFAULT_OPENAI_MODEL));

        return $model !== '' ? $model : self::DEFAULT_OPENAI_MODEL;
    }

    public function openaiVoice(): string
    {
        $voice = trim((string) (SystemSetting::getDecrypted('saqr_voice_openai_voice', self::DEFAULT_OPENAI_VOICE) ?? self::DEFAULT_OPENAI_VOICE));

        return $voice !== '' ? $voice : self::DEFAULT_OPENAI_VOICE;
    }

    public function elevenlabsApiKey(): string
    {
        return trim((string) (SystemSetting::getDecrypted('saqr_voice_elevenlabs_api_key', '') ?? ''));
    }

    public function elevenlabsAgentId(): string
    {
        return trim((string) (SystemSetting::getDecrypted('saqr_voice_elevenlabs_agent_id', '') ?? ''));
    }

    public function geminiApiKey(): string
    {
        return trim((string) (SystemSetting::getDecrypted('saqr_voice_gemini_api_key', '') ?? ''));
    }

    public function geminiModel(): string
    {
        $model = trim((string) (SystemSetting::getDecrypted('saqr_voice_gemini_model', self::DEFAULT_GEMINI_MODEL) ?? self::DEFAULT_GEMINI_MODEL));
        if ($model === '') {
            return self::DEFAULT_GEMINI_MODEL;
        }

        return str_starts_with($model, 'models/') ? $model : 'models/' . $model;
    }

    public function geminiVoice(): string
    {
        $voice = trim((string) (SystemSetting::getDecrypted('saqr_voice_gemini_voice', self::DEFAULT_GEMINI_VOICE) ?? self::DEFAULT_GEMINI_VOICE));

        return $voice !== '' ? $voice : self::DEFAULT_GEMINI_VOICE;
    }

    public function activeModel(): string
    {
        return match ($this->provider()) {
            self::PROVIDER_GPT_LIVE => $this->openaiModel(),
            self::PROVIDER_ELEVEN_REALTIME => $this->elevenlabsAgentId(),
            self::PROVIDER_GEMINI_LIVE => $this->geminiModel(),
            default => '',
        };
    }

    public function isConfigured(): bool
    {
        return match ($this->provider()) {
            self::PROVIDER_GPT_LIVE => $this->openaiApiKey() !== '',
            self::PROVIDER_ELEVEN_REALTIME => $this->elevenlabsApiKey() !== '' && $this->elevenlabsAgentId() !== '',
            self::PROVIDER_GEMINI_LIVE => $this->geminiApiKey() !== '',
            default => false,
        };
    }

    public function providerLabel(): string
    {
        return match ($this->provider()) {
            self::PROVIDER_GPT_LIVE => 'OpenAI Realtime (GPT-Live)',
            self::PROVIDER_ELEVEN_REALTIME => 'ElevenLabs Realtime Conversational AI',
            self::PROVIDER_GEMINI_LIVE => 'Google Gemini Live Audio',
            default => 'Saqr Live Voice',
        };
    }
}
