<?php

declare(strict_types=1);

/**
 * Storefront Theme Package contract limits and closed registries.
 *
 * @see docs/storefront-themes/PACKAGE_CONTRACT.md
 */
return [
    'max_zip_bytes' => 25 * 1024 * 1024,
    'max_file_bytes' => 5 * 1024 * 1024,
    'schema_version' => '1',

    'allowed_section_types' => [
        'announcement_bar',
        'header',
        'hero',
        'image_banner',
        'rich_text',
        'featured_collection',
        'product_grid',
        'newsletter',
        'footer',
    ],

    'allowed_setting_types' => [
        'text',
        'textarea',
        'richtext',
        'image',
        'url',
        'color',
        'select',
        'checkbox',
        'range',
        'product',
        'collection',
        'link_list',
    ],

    'allowed_asset_extensions' => [
        'png',
        'jpg',
        'jpeg',
        'webp',
        'svg',
        'woff2',
        'css',
    ],

    'allowed_root_extensions' => [
        'json',
        'png',
        'jpg',
        'jpeg',
        'webp',
        'svg',
        'woff2',
        'css',
    ],

    'forbidden_extensions' => [
        'js',
        'jsx',
        'ts',
        'tsx',
        'php',
        'phtml',
        'phar',
        'wasm',
        'exe',
        'sh',
        'bat',
        'cmd',
        'com',
        'dll',
        'so',
        'dylib',
        'html',
        'htm',
        'mjs',
        'cjs',
    ],

    'reference_package_path' => dirname(__DIR__, 3).'/resources/storefront-themes/muqtaren-classic',
];
