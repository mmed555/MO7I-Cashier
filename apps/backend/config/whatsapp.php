<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Default WhatsApp provider
    |--------------------------------------------------------------------------
    |
    | Used when a session is created without an explicit provider.
    | Stub providers (baileys / evolution / meta_cloud) keep local QR simulation.
    | wasender talks to WasenderAPI for real sessions, QR, send, and webhooks.
    |
    */

    'default_provider' => env(
        'WHATSAPP_DEFAULT_PROVIDER',
        env('WASENDER_PERSONAL_ACCESS_TOKEN') ? 'wasender' : 'baileys',
    ),

    'providers' => [
        'baileys',
        'evolution',
        'meta_cloud',
        'wasender',
    ],

    'wasender' => [
        'base_url' => rtrim((string) env('WASENDER_BASE_URL', 'https://www.wasenderapi.com'), '/'),
        'personal_access_token' => env('WASENDER_PERSONAL_ACCESS_TOKEN'),
        'account_protection' => filter_var(env('WASENDER_ACCOUNT_PROTECTION', true), FILTER_VALIDATE_BOOLEAN),
        'campaign_min_interval_seconds' => (int) env('WASENDER_CAMPAIGN_MIN_INTERVAL_SECONDS', 5),
        'log_messages' => filter_var(env('WASENDER_LOG_MESSAGES', true), FILTER_VALIDATE_BOOLEAN),
        'webhook_events' => [
            'session.status',
            'messages.received',
            'messages.update',
        ],
        'timeout_seconds' => (int) env('WASENDER_TIMEOUT_SECONDS', 30),
    ],

    'meta_cloud' => [
        'base_url' => rtrim((string) env('META_WHATSAPP_BASE_URL', 'https://graph.facebook.com'), '/'),
        'api_version' => (string) env('META_WHATSAPP_API_VERSION', 'v21.0'),
        'timeout_seconds' => (int) env('META_WHATSAPP_TIMEOUT_SECONDS', 30),
    ],

];
