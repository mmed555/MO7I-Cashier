# Offline-First Event-Sourcing Synchronization

We will implement an offline-first architecture for edge POS terminals using an append-only local SQLite event log (`SyncQueue`). Invoices, transactions, and drawer movements generate deterministic UUIDs locally. Once network connectivity is restored, these events replay against Laravel's idempotent batch sync endpoints, preventing duplicate charges, race conditions, or inventory discrepancies during intermittent connection drops.
