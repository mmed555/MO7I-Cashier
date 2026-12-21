# 🏪 MUQTAREN Cashier - Cloud POS & ERP Multi-Tenant SaaS System

منصة سحابية متكاملة لنقاط البيع وإدارة الموارد للمتاجر والتجار (Multi-Tenant SaaS)، تجمع بين شاشة الكاشير السريعة، نظام الـ ERP للمخازن والمبيعات والمشتريات والمالية، متجر إلكتروني لكل تاجر، ولوحة تحكم مركزية (Super Admin).

---

## 🏗️ الهيكلية المعمارية للمشروع (Monorepo)

```text
├── apps/
│   ├── web/        # واجهة الويب (Next.js 16 + Tailwind CSS + Framer Motion)
│   │               # تشمل: المتجر (Storefront)، لوحة التاجر والـ POS (/admin)، ولوحة الـ Super Admin
│   ├── backend/    # خادم الـ API (Laravel 13 + PHP 8.4 + PostgreSQL 18 + Redis 7)
│   │               # الإنتاج: Nginx + PHP-FPM 8.4 + OPcache + Queue Worker + Scheduler (انظر deploy/README.md)
│   ├── desktop/    # تطبيق الديسك توب للتجار (Flutter Desktop — ADR 0025)
│   └── mobile/     # تطبيق الموبايل للتجار (Flutter Mobile — ADR 0025)
├── packages/
│   ├── muqtaren_admin/ # شاشات إدارة التاجر المشتركة بين Flutter Mobile & Desktop (ADR 0028)
│   ├── shared-types/   # الأنواع المشتركة TypeScript Types
│   └── sync-engine/    # محرك المزامنة غير المتصل بالإنترنت (Offline Sync Engine)
├── deploy/             # إعدادات النشر الإنتاجي (PM2 / deploy.sh / توثيق السيرفر)
├── docs/adr/           # سجلات القرارات المعمارية (ADRs)
├── System Specification/ # وثائق ومواصفات كل نظام ووحدة بالتفصيل
├── AGENTS.md           # قواعد العمل الإلزامية لوكلاء الذكاء الاصطناعي وبنية الإنتاج
└── README.md
```

---

## 🚀 التشغيل السريع محلياً (Local Development)

### 1. الخادم الخلفي (Backend - Laravel):
```bash
cd apps/backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve --port=8001
```
* **الرابط:** `http://127.0.0.1:8001`

### 2. الواجهة الأمامية (Frontend - Next.js):
```bash
# من المجلد الرئيسي للمشروع
npm install
npm --prefix apps/web run dev
# أو للتشغيل الإنتاجي السريع:
npm --prefix apps/web run build && npm --prefix apps/web run start -- -p 3000
```
* **الرابط:** `http://localhost:3000`

---

## 🌐 الروابط الرئيسية في النظام

| الواجهة | المسار | الوصف |
| :--- | :--- | :--- |
| **المتجر الإلكتروني** | `http://localhost:3000` | واجهة عرض المنتجات، السلة، وإتمام الشراء |
| **شاشة الكاشير السريعة (POS)** | `http://localhost:3000/admin/pos` | نقطة البيع السريعة، الباركود، الفواتير |
| **لوحة تحكم التاجر (ERP)** | `http://localhost:3000/admin` | إدارة المبيعات، العملاء، الخزن، المنتجات، والقيود |
| **لوحة السوبر أدمن** | `http://localhost:3000/super-admin` | إدارة التجار والاشتراكات والباقات ومراقبة النظام |
| **الـ API الخلفي** | `http://127.0.0.1:8001` | واجهات برمجة التطبيقات وقاعدة البيانات |

---

## 📚 الوثائق الإضافية
* [تقرير الحالة الشامل (PROJECT_STATUS_REPORT.md)](PROJECT_STATUS_REPORT.md)
* [قاموس المصطلحات والمفاهيم (GLOSSARY.md)](GLOSSARY.md)
* [مواصفات النظام الكاملة (System Specification)](System%20Specification/)
