# مخطط حالات الاستخدام (Use Case Diagram)
Version: 1.0

يوضح هذا المخطط الفاعلين الأساسيين (Actors) في النظام، والعمليات الحيوية (Use Cases) التي يمكن لكل فاعل القيام بها.

```mermaid
flowchart LR
    %% Actors
    SuperAdmin(["👑 المدير الخارق (مالك النظام)"])
    TenantAdmin(["🏢 مدير المتجر (العميل)"])
    Cashier(["💻 موظف الكاشير"])
    EndCustomer(["🛒 العميل النهائي"])

    %% Use Cases for Super Admin
    subgraph SaaS_Core ["عمليات النظام المركزية (SaaS)"]
        UC1(("إدارة الاشتراكات والباقات"))
        UC2(("مراقبة إيرادات النظام MRR"))
        UC3(("إدارة الموزعين والوكلاء"))
    end

    %% Use Cases for Tenant Admin
    subgraph ERP_Core ["عمليات إدارة المتجر (ERP)"]
        UC4(("إضافة منتجات وجرد المخازن"))
        UC5(("إدارة الأجهزة وفك ارتباطها"))
        UC6(("الاطلاع على أرباح المتجر"))
    end

    %% Use Cases for Cashier
    subgraph POS_Core ["عمليات نقطة البيع (POS)"]
        UC7(("فتح وإقفال الوردية"))
        UC8(("إنشاء فاتورة كاشير أوفلاين"))
        UC9(("تنفيذ المرتجعات"))
    end

    %% Use Cases for End Customer
    subgraph ECommerce_Core ["عمليات واجهة العميل (Customer Facing)"]
        UC10(("طلب أوردر إلكتروني"))
        UC11(("الاستعلام السريع عن السعر (Kiosk)"))
        UC12(("متابعة نقاط الولاء"))
    end

    %% Relationships
    SuperAdmin --> UC1
    SuperAdmin --> UC2
    SuperAdmin --> UC3

    TenantAdmin --> UC4
    TenantAdmin --> UC5
    TenantAdmin --> UC6

    Cashier --> UC7
    Cashier --> UC8
    Cashier --> UC9

    EndCustomer --> UC10
    EndCustomer --> UC11
    EndCustomer --> UC12

    %% Shared access
    TenantAdmin -. "يستطيع أيضاً" .-> UC8
    Cashier -. "يساعد العميل" .-> UC12
```

> [!NOTE]
> استخدمنا في رسم هذا المخطط أشكال `flowchart LR` من اليمين لليسار، مع إعطاء الفاعلين شكلاً مستديراً `([ ])` وحالات الاستخدام شكلاً بيضاوياً `(( ))` ليكون المخطط متوافقاً مع لغة UML القياسية الخاصة بحالات الاستخدام (Use Cases) ويعمل في أي محرر.
