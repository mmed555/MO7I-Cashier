# Unified Role-Based Mobile Application

> **Status:** Expo runtime superseded by [ADR 0025](./0025-flutter-merchant-clients.md). Unified merchant POS + customer storefront **modes** still required inside the Flutter client.

We will build a single Expo application codebase (`apps/mobile`) that switches navigation contexts based on user role and configuration. Customers experience a branded storefront browsing experience with cart and order tracking, while merchant employees access a mobile POS and inventory auditing dashboard, cutting maintenance and store distribution overhead in half.
