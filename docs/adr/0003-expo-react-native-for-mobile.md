> **Status:** superseded by [ADR 0025](./0025-flutter-merchant-clients.md) for shipping merchant mobile UI/runtime. Kept for historical context.

# React Native with Expo for Mobile Clients

We will build the mobile applications (Android and iOS) using React Native with Expo instead of Flutter. This allows sharing the TypeScript business logic, validation schemas, and REST client libraries with the existing Next.js web application, enabling faster feature delivery and unified domain models across web, desktop, and mobile.
