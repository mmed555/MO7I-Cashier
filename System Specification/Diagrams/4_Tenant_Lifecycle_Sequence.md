# مسار حياة العميل (Tenant Onboarding Sequence)
Version: 1.0

يوضح هذا المخطط التتابعي الخطوات الدقيقة من لحظة زيارة العميل للموقع وحتى استلامه المتجر الخاص به جاهزاً.

```mermaid
sequenceDiagram
    actor Customer as العميل التاجر
    participant Frontend as Next.js Web
    participant Payment as Payment Gateway
    participant Backend as Laravel Core
    participant DB as MySQL DB
    participant Node as Node.js (WhatsApp)

    Customer->>Frontend: تصفح باقات النظام
    Frontend->>Customer: عرض الباقات (Standard, Pro, VIP)
    Customer->>Frontend: اختيار باقة والتسجيل
    Frontend->>Backend: إرسال بيانات (الاسم، المحل، الباقة)
    Backend->>Payment: إنشاء رابط دفع
    Payment-->>Frontend: تحويل العميل لصفحة الدفع
    Customer->>Payment: إدخال بيانات الفيزا
    Payment-->>Backend: Webhook: تم الدفع بنجاح
    
    rect rgb(200, 255, 200)
    Note over Backend,DB: عملية الإنشاء الآلي (Zero-Touch Provisioning)
    Backend->>DB: إنشاء Tenant جديد
    Backend->>DB: إنشاء مستخدم Super Admin للفرع
    Backend->>Backend: تخصيص النطاق (store.casher.app)
    Backend->>DB: تهيئة الإعدادات الافتراضية للشركة
    end

    Backend->>Node: طلب إرسال رسالة ترحيبية
    Node-->>Customer: 📱 رسالة واتساب: "تم إنشاء متجرك، إليك بيانات الدخول"
    Backend-->>Frontend: توجيه العميل للوحة التحكم الخاصة به
    Frontend-->>Customer: فتح الداش بورد (SaaS Dashboard)
```
