# ADR 0015 — Merchant auth shell outside storefront chrome

## Context

Merchant login (`/login`) lived under the `(storefront)` route group, so TopBar / Header / Navbar / Footer wrapped an operational auth screen. Production also shipped a weak centered card and the misspelling **MUQTARIN**. Merchants need a branded, distraction-free entry into the tenant admin.

## Options considered

1. Keep login in `(storefront)` and hide chrome with pathname conditionals.
2. Move `/login` into an `(auth)` route group with a minimal layout and a MUQTAREN split-panel shell.
3. Build a separate subdomain (`auth.*`) for login only.

## Decision

Option 2. `/login` moves to `apps/web/src/app/(auth)/login` with no storefront chrome. Visual system uses `--mq-*` tokens, official MUQTAREN symbol assets, correct **MUQTAREN** spelling, and Emerald CTA labels on Obsidian for contrast.

## Consequences

- Auth screens can share the `(auth)` layout without e-commerce navigation.
- Register / forgot-password can migrate into `(auth)` in a follow-up without changing URLs.
- Demo credential chips and prefilled passwords are removed from the merchant login surface.
