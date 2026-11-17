# مخطط تدفق بيانات التزامن (Offline Sync Data Flow)
Version: 1.0

يوضح هذا المخطط الخوارزمية (Algorithm) التي تحمي المتجر من توقف المبيعات في حال انقطاع الإنترنت.

```mermaid
flowchart TD
    Start["بدء عملية الكاشير (إنشاء فاتورة)"] --> CheckNet{"هل الإنترنت متصل؟"}
    
    %% Offline Scenario
    CheckNet -- "لا (Offline)" --> SaveLocal["حفظ الفاتورة في SQLite المحلي"]
    SaveLocal --> MarkFlag["وضع علامة: sync_status = Offline"]
    MarkFlag --> PrintRec["طباعة الإيصال للعميل"]
    PrintRec --> WaitNet["انتظار عودة الإنترنت في الخلفية"]
    
    WaitNet -.-> NetBack{"تم استشعار الإنترنت؟"}
    NetBack -- "نعم" --> SyncProcess["دفع الفواتير المتأخرة للسيرفر Bulk Insert"]
    SyncProcess --> UpdateFlag["تحديث العلامة: sync_status = Synced"]
    
    %% Online Scenario
    CheckNet -- "نعم (Online)" --> SaveLocalOnline["حفظ الفاتورة في SQLite المحلي أولاً للسرعة"]
    SaveLocalOnline --> PushCloud["إرسال نسخة فورية لـ Laravel API"]
    PushCloud --> SaveCloud[("حفظ في MySQL المركزي")]
    SaveCloud --> UpdateFlagOnline["تحديث العلامة: sync_status = Synced"]
    UpdateFlagOnline --> PrintRecOnline["طباعة الإيصال للعميل"]
```

> [!TIP]
> تسمى هذه المعمارية بـ **(Offline-First)**، أي أن التطبيق يعتمد دائماً على قاعدة البيانات المحلية لضمان سرعة الاستجابة في المبيعات، ويقوم بالتزامن مع السحابة في الخلفية دون تعطيل عمل الكاشير.
