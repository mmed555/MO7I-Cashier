# mo7i_admin

Shared Flutter merchant admin UI for `apps/mobile` and `apps/desktop` (ADR 0028).

- Dashboard hub reads `GET /api/reports/dashboard-summary` through `ReportsClient`.
- Catalog, sales, customers, treasury, employees, reports, settings, storefront, and POS screens that were duplicated in both apps live here.
- Products section: الأصناف (create/edit), التصنيفات, الباركود, حركة المخزون, تواريخ الصلاحية.
- Inventory section: مؤشرات النواقص والتسوية, المخازن وأرصدتها, التحويلات, الجرد, الهدر.
- App-local: `main`, auth/session storage, Drift open + sync badge. Desktop print and drawer stay in `apps/desktop`.

```bash
cd packages/mo7i_admin && flutter pub get && flutter analyze && flutter test
```
