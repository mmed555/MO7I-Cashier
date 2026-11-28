#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
WEB_DEMO="$ROOT/../web/public/demo"
API_DEMO="$ROOT/storage/app/public/demo"
mkdir -p "$API_DEMO"/{products,categories,banners,avatars,logos}
for i in $(seq -w 1 24); do
  n=$((10#$i))
  curl -fsSL "https://picsum.photos/seed/muqtarin-prod-$n/640/640" -o "$API_DEMO/products/product-$i.jpg"
done
for i in $(seq -w 1 8); do
  n=$((10#$i))
  curl -fsSL "https://picsum.photos/seed/muqtarin-cat-$n/800/500" -o "$API_DEMO/categories/category-$i.jpg"
done
for i in $(seq -w 1 4); do
  n=$((10#$i))
  curl -fsSL "https://picsum.photos/seed/muqtarin-banner-$n/1400/500" -o "$API_DEMO/banners/banner-$i.jpg"
done
for i in $(seq -w 1 6); do
  n=$((10#$i))
  curl -fsSL "https://picsum.photos/seed/muqtarin-avatar-$n/256/256" -o "$API_DEMO/avatars/avatar-$i.jpg"
done
for i in $(seq -w 1 4); do
  n=$((10#$i))
  curl -fsSL "https://picsum.photos/seed/muqtarin-logo-$n/512/512" -o "$API_DEMO/logos/logo-$i.jpg"
done
mkdir -p "$WEB_DEMO"
cp -a "$API_DEMO/." "$WEB_DEMO/"
echo "Demo images ready under public/demo and storage/app/public/demo"
