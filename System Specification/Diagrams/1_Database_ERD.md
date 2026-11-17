# المخطط الهيكلي لقواعد البيانات (Database ERD - Multi-Tenant)
Version: 1.0

يوضح هذا المخطط الهيكل الأساسي (Schema) وكيفية ارتباط الجداول ببعضها مع وجود حقل `tenant_id` لضمان العزل التام لبيانات الشركات.

```mermaid
erDiagram
    TENANTS ||--o{ USERS : "has many"
    TENANTS ||--o{ PRODUCTS : "has many"
    TENANTS ||--o{ CUSTOMERS : "has many"
    TENANTS ||--o{ INVOICES : "has many"
    TENANTS ||--o{ SUBSCRIPTIONS : "has many"
    
    USERS ||--o{ INVOICES : "creates"
    CUSTOMERS ||--o{ INVOICES : "buys"
    INVOICES ||--|{ INVOICE_ITEMS : "contains"
    PRODUCTS ||--o{ INVOICE_ITEMS : "sold in"

    TENANTS {
        bigint id PK "Primary Key"
        string domain_name "e.g., store.casher.app"
        string company_name
        string db_connection "For separated DBs if needed"
        timestamp created_at
    }

    SUBSCRIPTIONS {
        bigint id PK
        bigint tenant_id FK
        string plan_name "e.g., Pro, VIP"
        date expires_at
        string payment_status "Active, Grace, Suspended"
    }

    USERS {
        bigint id PK
        bigint tenant_id FK "Multi-tenant isolator"
        string name
        string email
        string role "Admin, Cashier, Accountant"
        string password
    }

    PRODUCTS {
        bigint id PK
        bigint tenant_id FK
        string barcode "Indexed for fast scan"
        string name
        decimal price
        int stock_quantity
    }

    CUSTOMERS {
        bigint id PK
        bigint tenant_id FK
        string name
        string phone
        decimal loyalty_points
    }

    INVOICES {
        bigint id PK
        bigint tenant_id FK
        bigint user_id FK "Cashier who made it"
        bigint customer_id FK "Nullable"
        decimal total_amount
        string payment_method "Cash, Card, Split"
        string sync_status "Synced, Offline"
        timestamp created_at
    }

    INVOICE_ITEMS {
        bigint id PK
        bigint invoice_id FK
        bigint product_id FK
        int quantity
        decimal unit_price
        decimal subtotal
    }
```
