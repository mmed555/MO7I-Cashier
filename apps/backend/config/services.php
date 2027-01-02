<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Nova AI (OpenAI-compatible) — local/dev fallback when DB settings unset
    |--------------------------------------------------------------------------
    */
    'nova' => [
        'base_url' => env('NOVA_BASE_URL', 'https://api.openai.com/v1'),
        'api_key' => env('NOVA_API_KEY'),
        'model' => env('NOVA_MODEL', 'gpt-4o-mini'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Product Image Search (Serper Google Images) — platform fallback
    |--------------------------------------------------------------------------
    */
    'serper' => [
        'base_url' => env('SERPER_BASE_URL', 'https://google.serper.dev'),
        'api_key' => env('SERPER_API_KEY'),
    ],

    /*
    |--------------------------------------------------------------------------
    | ElevenLabs Text-to-Speech (Guided Tour Narration)
    |--------------------------------------------------------------------------
    */
    'elevenlabs' => [
        'base_url' => env('ELEVENLABS_BASE_URL', 'https://api.elevenlabs.io/v1'),
        'api_key' => env('ELEVENLABS_API_KEY'),
        'voice_id' => env('ELEVENLABS_VOICE_ID', 'JBFqnCBsd6RMkjVDRZzb'),
        'model_id' => env('ELEVENLABS_MODEL_ID', 'eleven_multilingual_v2'),
        'output_format' => env('ELEVENLABS_OUTPUT_FORMAT', 'mp3_44100_64'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Web Push (VAPID) — Device / Browser Push Notifications
    |--------------------------------------------------------------------------
    | Generate keys with: php artisan notifications:generate-vapid
    */
    'webpush' => [
        'public_key' => env('VAPID_PUBLIC_KEY'),
        'private_key' => env('VAPID_PRIVATE_KEY'),
        'subject' => env('VAPID_SUBJECT', env('APP_URL', 'mailto:support@muqtaren.com')),
    ],

    /*
    |--------------------------------------------------------------------------
    | Orca ProductFeedback Triage Bridge (ADR-0035)
    |--------------------------------------------------------------------------
    */
    'orca' => [
        'webhook_url' => env('ORCA_WEBHOOK_URL'),
        'webhook_allowed_hosts' => env('ORCA_WEBHOOK_ALLOWED_HOSTS', ''),
        'callback_hmac_secret' => env('ORCA_CALLBACK_HMAC_SECRET'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Stripe Billing (ADR-0034 Rev 2.2.2)
    |--------------------------------------------------------------------------
    */
    'stripe' => [
        'secret_key' => env('STRIPE_SECRET_KEY'),
        'webhook_secret' => env('STRIPE_WEBHOOK_SECRET'),
        'tolerance_seconds' => (int) env('STRIPE_WEBHOOK_TOLERANCE', 300),
        'api_version' => env('STRIPE_API_VERSION', '2025-03-31.basil'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Paymob Billing (ADR-0034 Rev 2.2.2)
    |--------------------------------------------------------------------------
    */
    'paymob' => [
        'secret_key' => env('PAYMOB_SECRET_KEY'),
        'api_key' => env('PAYMOB_API_KEY'),
        'hmac_secret' => env('PAYMOB_HMAC_SECRET'),
        'base_url' => env('PAYMOB_BASE_URL', 'https://accept.paymob.com'),
        'allowed_base_urls' => [
            'https://accept.paymob.com',
            'https://ksa.paymob.com',
            'https://uae.paymob.com',
            'https://oman.paymob.com',
        ],
        'allowed_integration_ids' => array_values(array_filter(
            array_map('trim', explode(',', (string) env('PAYMOB_ALLOWED_INTEGRATION_IDS', ''))),
            static fn (string $id): bool => $id !== '' && ctype_digit($id),
        )),
    ],

];
