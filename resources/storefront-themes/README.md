# MUQTAREN Classic (reference Storefront Theme Package)

In-repo reference package that must pass `StorefrontThemePackageValidator`.

- Contract: [`docs/storefront-themes/PACKAGE_CONTRACT.md`](../../docs/storefront-themes/PACKAGE_CONTRACT.md)
- Zip from source (PHP):

```php
(new \App\Services\StorefrontThemes\StorefrontThemePackageZipper())
    ->zipReferencePackage('/tmp/muqtaren-classic.zip');
```

Or from the repo root:

```bash
cd resources/storefront-themes/muqtaren-classic
zip -r /tmp/muqtaren-classic.zip . -x '.*' -x '*/.*'
```
