# المخطط المعماري للنظام (System Architecture)
Version: 1.0

يوضح هذا المخطط التقنيات المستخدمة (Tech Stack) وكيف تتواصل واجهات المستخدم مع السيرفرات وقواعد البيانات.

```mermaid
flowchart TD
    subgraph CloudServer ["☁️ Cloud Server"]
        Laravel["Laravel Backend API (Core)"]
        MySQL[("MySQL Central DB")]
        NodeWS["Node.js WhatsApp Engine"]
    end

    subgraph LocalStore ["🏪 Supermarket Local Branch"]
        NextJS["Next.js Web SaaS App"]
        Electron["Electron.js Offline POS"]
        SQLite[("SQLite Local DB")]
        Hardware["🖨️ Printers & Scanners"]
    end

    subgraph External ["🌐 External Services"]
        ZATCA["ZATCA Tax API"]
        PaymentGateway["Payment Gateway"]
    end

    %% Connections
    Laravel <--> MySQL
    Laravel <--> NodeWS
    
    NextJS <--> Laravel
    Electron <--> Laravel
    
    Electron <--> SQLite
    Electron <--> Hardware
    
    Laravel <--> ZATCA
    Laravel <--> PaymentGateway
```

> [!NOTE]
> * **Laravel** يعمل كقلب نابض (Core API).
> * **Electron** يتصل بـ SQLite محلياً للعمل بدون إنترنت، ويتواصل مع الهاردوير (طابعات) مباشرة (وهذا ما تعجز عنه تطبيقات الويب العادية).
> * **Node.js** مخصص فقط لحمل ضغط إرسال رسائل الواتساب وفصلها عن السيرفر الأساسي.
