<?php

declare(strict_types=1);

namespace App\Services\Notifications;

use App\Models\CashierShift;
use App\Models\DeliveryOrder;
use App\Models\MaintenanceTicket;
use App\Models\NotificationEventRule;
use App\Models\SalesInvoice;
use App\Models\TemplateRevision;
use App\Models\WhatsAppTemplate;
use App\Services\WhatsApp\WhatsAppMessageComposer;
use Illuminate\Support\Facades\Schema;

/**
 * Single source of truth for every unified notification event across:
 * 1) In-App DB Notifications (`app_notifications`)
 * 2) Device Web Push (`WebPushService`)
 * 3) WhatsApp Automation (`WhatsAppAutomationService`)
 *
 * Also handles template rendering with per-tenant overrides and empty-line pruning.
 */
class NotificationEventRegistry
{
    public const CATEGORIES = [
        'sales' => 'المبيعات ونقطة البيع',
        'inventory' => 'المخزون والصلاحية',
        'delivery' => 'التوصيل وطلبات المتجر',
        'maintenance' => 'الصيانة والضمان',
        'finance' => 'المالية والعملاء',
        'whatsapp_system' => 'واتساب والمنصة والأمان',
    ];

    /**
     * Mapping from unified event codes to printable PDF/thermal document types
     * managed in `/admin/settings/invoice-templates` (or `/admin/templates?tab=invoices`).
     *
     * @var array<string, string>
     */
    public const INVOICE_DOC_TYPES = [
        'sale_completed' => 'sales_invoice',
        'sale_returned' => 'sales_return',
        'shift_closed' => 'z_report',
        'maintenance_created' => 'maintenance_receipt',
        'maintenance_update' => 'maintenance_receipt',
        'maintenance_ready' => 'maintenance_receipt',
    ];

    /**
     * Canonical catalog of unified events.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function catalog(): array
    {
        return [
            // --- Sales & POS ---
            'sale_completed' => [
                'code' => 'sale_completed',
                'category' => 'sales',
                'name' => 'إتمام فاتورة مبيعات',
                'description' => 'يُرسل إيصال الفاتورة للعميل عبر واتساب، مع إمكانية إشعار الإدارة داخلياً أو على الجهاز.',
                'audience' => 'both',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => false, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'invoice_receipt',
                'default_href' => '/admin/sales/invoices',
                'default_title_template' => 'فاتورة مبيعات جديدة #{invoice_no}',
                'default_body_template' => 'تم إصدار فاتورة للعميل {client_name} بقيمة {amount}.',
                'default_whatsapp_template' => "مرحباً {client_name}، شكراً لتسوقك من *{store_name}*!\n\n🧾 رقم الفاتورة: *#{invoice_no}*\n💰 الإجمالي: *{amount}*\n📅 التاريخ: {date}\n📄 رابط الفاتورة (PDF): {pdf_url}\n\n🌐 متجرنا: {store_url}\n📞 الدعم: {support_phone}",
                'variables' => ['client_name', 'invoice_no', 'amount', 'paid_amount', 'remaining_amount', 'date', 'pdf_url', 'store_name', 'store_url', 'support_phone'],
            ],
            'sale_returned' => [
                'code' => 'sale_returned',
                'category' => 'sales',
                'name' => 'مرتجع مبيعات',
                'description' => 'تنبيه فوري للإدارة عند تسجيل مرتجع فاتورة، مع إشعار اختياري للعميل.',
                'audience' => 'both',
                'default_severity' => 'warning',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => false],
                'whatsapp_template_code' => 'sale_returned',
                'default_href' => '/admin/sales/invoices',
                'default_title_template' => 'مرتجع مبيعات #{invoice_no}',
                'default_body_template' => 'تم تسجيل مرتجع بقيمة {amount} للعميل {client_name}.',
                'default_whatsapp_template' => "مرحباً {client_name}، تم تسجيل مرتجع للفاتورة *#{invoice_no}* لدى *{store_name}*.\n💰 قيمة المرتجع: *{amount}*\n📅 التاريخ: {date}\n📞 للاستفسار: {support_phone}",
                'variables' => ['client_name', 'invoice_no', 'amount', 'date', 'reason', 'store_name', 'support_phone'],
            ],
            'suspended_invoices' => [
                'code' => 'suspended_invoices',
                'category' => 'sales',
                'name' => 'فواتير بيع معلّقة',
                'description' => 'تنبيه تشغيلي بوجود فواتير معلّقة بانتظار الإغلاق أو الإلغاء.',
                'audience' => 'staff',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => null,
                'default_href' => '/admin/sales/held-invoices',
                'default_title_template' => 'فواتير بيع معلّقة ({count})',
                'default_body_template' => 'يوجد {count} فاتورة معلّقة بانتظار الإغلاق.',
                'default_whatsapp_template' => "تنبيه من *{store_name}*: يوجد *{count}* فاتورة بيع معلّقة بانتظار المراجعة والإغلاق.",
                'variables' => ['count', 'store_name', 'date'],
            ],
            'shift_closed' => [
                'code' => 'shift_closed',
                'category' => 'sales',
                'name' => 'إغلاق وردية كاشير',
                'description' => 'ملخص فوري عند إغلاق الوردية (المبيعات، العهدة، العجز أو الزيادة).',
                'audience' => 'admin',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'shift_closed_summary',
                'default_href' => '/admin/treasury',
                'default_title_template' => 'إغلاق وردية #{shift_no}',
                'default_body_template' => 'أغلق {cashier_name} الوردية بمبيعات {amount} وفارق {difference}.',
                'default_whatsapp_template' => "📊 ملخص إغلاق وردية *#{shift_no}* — *{store_name}*\n👤 الكاشير: {cashier_name}\n💰 إجمالي المبيعات: *{amount}*\n⚖️ الفارق (عجز/زيادة): *{difference}*\n📅 التاريخ: {date}",
                'variables' => ['shift_no', 'cashier_name', 'amount', 'difference', 'date', 'store_name'],
            ],

            // --- Inventory & Batches ---
            'low_stock' => [
                'code' => 'low_stock',
                'category' => 'inventory',
                'name' => 'أصناف وصلت لحد النفاذ',
                'description' => 'تنبيه عاجل عند انخفاض الأرصدة المخزنية عن حد إعادة الطلب.',
                'audience' => 'admin',
                'default_severity' => 'critical',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => false],
                'whatsapp_template_code' => 'low_stock_alert',
                'default_href' => '/admin/inventory/matrix',
                'default_title_template' => 'أصناف وصلت لحد النفاذ ({count})',
                'default_body_template' => 'يوجد {count} رصيد مخزني منخفض بحاجة لإعادة تموين.',
                'default_whatsapp_template' => "⚠️ تنبيه مخزون — *{store_name}*\nيوجد *{count}* صنف وصل لحد إعادة الطلب أو النفاذ.\nيرجى مراجعة مصفوفة المخزون لإعادة التموين.\n📅 {date}",
                'variables' => ['count', 'product_name', 'store_name', 'date'],
            ],
            'out_of_stock' => [
                'code' => 'out_of_stock',
                'category' => 'inventory',
                'name' => 'نفاد كامل للرصيد',
                'description' => 'تنبيه حرج عندما يصل رصيد صنف إلى صفر.',
                'audience' => 'admin',
                'default_severity' => 'critical',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => false],
                'whatsapp_template_code' => 'low_stock_alert',
                'default_href' => '/admin/inventory/matrix',
                'default_title_template' => 'نفاد رصيد: {product_name}',
                'default_body_template' => 'نفد رصيد الصنف {product_name} بالكامل في المخزن.',
                'default_whatsapp_template' => "🚨 نفاد رصيد — *{store_name}*\nالصنف *{product_name}* نفد تماماً من المخزن.\n📅 {date}",
                'variables' => ['product_name', 'warehouse_name', 'store_name', 'date'],
            ],
            'expired_batches' => [
                'code' => 'expired_batches',
                'category' => 'inventory',
                'name' => 'دفعات منتهية الصلاحية',
                'description' => 'تنبيه حرج بوجود دفعات منتهية الصلاحية لا تزال تحمل رصيداً.',
                'audience' => 'admin',
                'default_severity' => 'critical',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => false],
                'whatsapp_template_code' => 'expired_batches_alert',
                'default_href' => '/admin/inventory/batches',
                'default_title_template' => 'دفعات منتهية الصلاحية ({count})',
                'default_body_template' => 'يوجد {count} دفعة منتهية الصلاحية وبرصيد متاح.',
                'default_whatsapp_template' => "🚨 تنبيه صلاحية — *{store_name}*\nيوجد *{count}* دفعة منتهية الصلاحية وبرصيد متاح. يرجى إيقاف بيعها وإتلافها.\n📅 {date}",
                'variables' => ['count', 'store_name', 'date'],
            ],
            'expiring_soon' => [
                'code' => 'expiring_soon',
                'category' => 'inventory',
                'name' => 'صلاحيات قريبة الانتهاء (30 يوماً)',
                'description' => 'تحذير مبكر للدفعات التي تنتهي خلال 30 يوماً.',
                'audience' => 'admin',
                'default_severity' => 'warning',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'expired_batches_alert',
                'default_href' => '/admin/inventory/batches',
                'default_title_template' => 'صلاحيات قريبة الانتهاء ({count})',
                'default_body_template' => 'يوجد {count} دفعة تنتهي صلاحيتها خلال 30 يوماً.',
                'default_whatsapp_template' => "⏰ تنبيه صلاحيات — *{store_name}*\nيوجد *{count}* دفعة تنتهي صلاحيتها خلال 30 يوماً. يرجى مراجعتها أو عمل عروض تصفية.\n📅 {date}",
                'variables' => ['count', 'store_name', 'date'],
            ],
            'damaged_goods_recorded' => [
                'code' => 'damaged_goods_recorded',
                'category' => 'inventory',
                'name' => 'تسجيل هالك أو تالف مخزني',
                'description' => 'إشعار للإدارة عند تسجيل إذن تالف أو هالك جديد.',
                'audience' => 'admin',
                'default_severity' => 'warning',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => null,
                'default_href' => '/admin/inventory/damaged',
                'default_title_template' => 'تسجيل تالف مخزني #{voucher_no}',
                'default_body_template' => 'تم تسجيل هالك بقيمة {amount} ({reason}).',
                'default_whatsapp_template' => "⚠️ تسجيل هالك — *{store_name}*\nرقم الإذن: *#{voucher_no}*\n💰 القيمة: *{amount}*\n📌 السبب: {reason}",
                'variables' => ['voucher_no', 'amount', 'reason', 'store_name', 'date'],
            ],
            'stock_transfer_updated' => [
                'code' => 'stock_transfer_updated',
                'category' => 'inventory',
                'name' => 'تحديث تحويل مخزني بين الفروع',
                'description' => 'إشعار عند إنشاء أو اعتماد أو استلام تحويل مخزني.',
                'audience' => 'staff',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => null,
                'default_href' => '/admin/inventory/transfers',
                'default_title_template' => 'تحويل مخزني #{transfer_no}',
                'default_body_template' => 'تم تحديث حالة التحويل المخزني إلى: {status}.',
                'default_whatsapp_template' => "🔄 تحويل مخزني *#{transfer_no}* — *{store_name}*\n📌 الحالة: {status}\n📅 {date}",
                'variables' => ['transfer_no', 'status', 'store_name', 'date'],
            ],

            // --- Delivery & Storefront ---
            'new_delivery_order' => [
                'code' => 'new_delivery_order',
                'category' => 'delivery',
                'name' => 'طلب توصيل / متجر جديد',
                'description' => 'إشعار فوري عالي الأولوية عند وصول طلب توصيل جديد مع تأكيد اختياري للعميل.',
                'audience' => 'both',
                'default_severity' => 'warning',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => false],
                'whatsapp_template_code' => 'new_delivery_order',
                'default_href' => '/admin/delivery',
                'default_title_template' => 'طلب توصيل جديد #{order_no}',
                'default_body_template' => 'طلب جديد من {client_name} بقيمة {amount} بانتظار التجهيز.',
                'default_whatsapp_template' => "مرحباً {client_name}، تم استلام طلبك بنجاح من *{store_name}*! 🎉\n\n📦 رقم الطلب: *#{order_no}*\n💰 الإجمالي: *{amount}*\n📅 التاريخ: {date}\n🌐 متابعة المتجر: {store_url}\n📞 للدعم: {support_phone}",
                'variables' => ['client_name', 'order_no', 'amount', 'status', 'date', 'store_name', 'store_url', 'support_phone'],
            ],
            'order_status_updated' => [
                'code' => 'order_status_updated',
                'category' => 'delivery',
                'name' => 'تحديث حالة الطلب',
                'description' => 'إرسال تحديث عند تغيير حالة طلب المتجر أو التوصيل.',
                'audience' => 'both',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'order_ready',
                'default_href' => '/admin/delivery',
                'default_title_template' => 'تحديث الطلب #{order_no}',
                'default_body_template' => 'تم تحديث حالة طلب {client_name} إلى: {status}.',
                'default_whatsapp_template' => "مرحباً {client_name}،\nتحديث على طلبك من *{store_name}*:\n\n📦 رقم الطلب: *#{invoice_no}*\n💰 الإجمالي: *{amount}*\n📌 الحالة: *{status}*\n\n🌐 متجرنا: {store_url}\n📞 الدعم: {support_phone}",
                'variables' => ['client_name', 'order_no', 'invoice_no', 'amount', 'status', 'date', 'store_name', 'store_url', 'support_phone'],
            ],
            'order_out_for_delivery' => [
                'code' => 'order_out_for_delivery',
                'category' => 'delivery',
                'name' => 'خروج الطلب للتوصيل',
                'description' => 'إشعار للعميل فور خروج المندوب بالطلب.',
                'audience' => 'customer',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => false, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'order_out_for_delivery',
                'default_href' => '/admin/delivery',
                'default_title_template' => 'الطلب #{order_no} في الطريق',
                'default_body_template' => 'خرج طلب {client_name} للتوصيل مع المندوب.',
                'default_whatsapp_template' => "مرحباً {client_name}، طلبك رقم *#{order_no}* من *{store_name}* في طريقه إليك الآن! 🚚\n💰 المطلوب عند الاستلام: *{amount}*\n📞 للتواصل السريع: {support_phone}",
                'variables' => ['client_name', 'order_no', 'invoice_no', 'amount', 'agent_name', 'store_name', 'support_phone'],
            ],
            'order_delivered' => [
                'code' => 'order_delivered',
                'category' => 'delivery',
                'name' => 'تم تسليم الطلب بنجاح',
                'description' => 'إشعار تأكيد وشكر للعميل وإشعار للمتجر بعد إتمام التسليم.',
                'audience' => 'both',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'order_delivered',
                'default_href' => '/admin/delivery',
                'default_title_template' => 'تم تسليم الطلب #{order_no}',
                'default_body_template' => 'تم تسليم طلب {client_name} بنجاح.',
                'default_whatsapp_template' => "تم تسليم طلبك رقم *#{order_no}* بنجاح! ✅\nشكراً لتسوقك من *{store_name}* ونسعد بخدمتك دائماً.\n🌐 {store_url}",
                'variables' => ['client_name', 'order_no', 'invoice_no', 'amount', 'store_name', 'store_url', 'support_phone'],
            ],
            'pending_deliveries' => [
                'code' => 'pending_deliveries',
                'category' => 'delivery',
                'name' => 'طلبات توصيل بانتظار التوجيه',
                'description' => 'تنبيه تشغيلي بوجود طلبات توصيل معلّقة بدون مندوب.',
                'audience' => 'staff',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => null,
                'default_href' => '/admin/delivery',
                'default_title_template' => 'طلبات توصيل معلّقة ({count})',
                'default_body_template' => 'يوجد {count} طلب توصيل بانتظار التوجيه.',
                'default_whatsapp_template' => "تنبيه من *{store_name}*: يوجد *{count}* طلب توصيل بانتظار التوجيه.",
                'variables' => ['count', 'store_name', 'date'],
            ],
            'failed_deliveries' => [
                'code' => 'failed_deliveries',
                'category' => 'delivery',
                'name' => 'تعذّر توصيل طلب',
                'description' => 'تحذير عند فشل توصيل طلب لإعادة الجدولة أو التواصل مع العميل.',
                'audience' => 'both',
                'default_severity' => 'warning',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => false],
                'whatsapp_template_code' => 'order_failed',
                'default_href' => '/admin/delivery',
                'default_title_template' => 'تعذّر توصيل الطلب #{order_no}',
                'default_body_template' => 'تعذّر تسليم الطلب #{order_no} ({count} طلبات فاشلة).',
                'default_whatsapp_template' => "مرحباً {client_name}، تعذّر تسليم طلبك رقم *#{order_no}* من *{store_name}*.\n📞 يرجى التواصل معنا لإعادة جدولة التوصيل: {support_phone}",
                'variables' => ['client_name', 'order_no', 'count', 'store_name', 'support_phone'],
            ],

            // --- Maintenance ---
            'maintenance_created' => [
                'code' => 'maintenance_created',
                'category' => 'maintenance',
                'name' => 'استلام تذكرة صيانة جديدة',
                'description' => 'إشعار فوري عند استلام جهاز صيانة جديد مع رقم التذكرة للعميل.',
                'audience' => 'both',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'maintenance_created',
                'default_href' => '/admin/maintenance',
                'default_title_template' => 'تذكرة صيانة جديدة #{ticket_no}',
                'default_body_template' => 'تم استلام جهاز صيانة للعميل {client_name}.',
                'default_whatsapp_template' => "مرحباً {client_name}، تم استلام جهازك في قسم الصيانة لدى *{store_name}*.\n\n🔧 رقم التذكرة: *#{ticket_no}*\n📅 تاريخ الاستلام: {date}\n📞 للاستفسار: {support_phone}",
                'variables' => ['client_name', 'ticket_no', 'invoice_no', 'date', 'store_name', 'support_phone'],
            ],
            'maintenance_update' => [
                'code' => 'maintenance_update',
                'category' => 'maintenance',
                'name' => 'تحديث حالة تذكرة الصيانة',
                'description' => 'إشعار عند انتقال تذكرة الصيانة من مرحلة لأخرى.',
                'audience' => 'both',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'maintenance_update',
                'default_href' => '/admin/maintenance',
                'default_title_template' => 'تحديث صيانة #{ticket_no}',
                'default_body_template' => 'تغيّرت حالة تذكرة {client_name} إلى: {status}.',
                'default_whatsapp_template' => "مرحباً {client_name}،\nتم تحديث حالة جهازك لدى *{store_name}*:\n\n🔧 رقم التذكرة: *#{invoice_no}*\n📌 الحالة الجديدة: *{status}*\n📅 التاريخ: {date}\n\n📞 للاستفسار: {support_phone}",
                'variables' => ['client_name', 'ticket_no', 'invoice_no', 'status', 'date', 'store_name', 'support_phone'],
            ],
            'maintenance_ready' => [
                'code' => 'maintenance_ready',
                'category' => 'maintenance',
                'name' => 'جهاز الصيانة جاهز للاستلام',
                'description' => 'إشعار مهم للعميل والإدارة فور جاهزية الجهاز للتسليم.',
                'audience' => 'both',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => false],
                'whatsapp_template_code' => 'maintenance_ready',
                'default_href' => '/admin/maintenance',
                'default_title_template' => 'جاهز للاستلام #{ticket_no}',
                'default_body_template' => 'جهاز العميل {client_name} جاهز للاستلام (التكلفة: {amount}).',
                'default_whatsapp_template' => "مرحباً {client_name}، جهازك رقم *#{ticket_no}* جاهز الآن للاستلام من *{store_name}*! ✅\n💰 التكلفة الإجمالية: *{amount}*\n📞 للاستفسار: {support_phone}",
                'variables' => ['client_name', 'ticket_no', 'invoice_no', 'amount', 'date', 'store_name', 'support_phone'],
            ],

            // --- Finance & CRM ---
            'debt_reminder' => [
                'code' => 'debt_reminder',
                'category' => 'finance',
                'name' => 'تذكير بمديونية عميل',
                'description' => 'تذكير يومي مجدول (10:00 صباحاً) للعملاء ذوي الأرصدة المستحقة.',
                'audience' => 'customer',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => false, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'debt_reminder',
                'default_href' => '/admin/customers',
                'default_title_template' => 'تذكير مديونية: {client_name}',
                'default_body_template' => 'الرصيد المستحق على {client_name}: {amount}.',
                'default_whatsapp_template' => "عزيزنا {client_name}،\nتحية طيبة من *{store_name}*.\n\nنود تذكيركم بلطف بموعد سداد الرصيد المستحق:\n💰 المبلغ المستحق: *{amount}*\n📅 التاريخ: {date}\n\n📞 للاستفسار: {support_phone}\n🌐 متجرنا: {store_url}",
                'variables' => ['client_name', 'amount', 'date', 'store_name', 'store_url', 'support_phone'],
            ],
            'customer_payment_received' => [
                'code' => 'customer_payment_received',
                'category' => 'finance',
                'name' => 'استلام دفعة سداد من عميل',
                'description' => 'إيصال تأكيد سداد فوري للعميل وإشعار مالي للإدارة.',
                'audience' => 'both',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'customer_payment_received',
                'default_href' => '/admin/customers',
                'default_title_template' => 'سند قبض من {client_name}',
                'default_body_template' => 'تم استلام دفعة بقيمة {amount} من {client_name}.',
                'default_whatsapp_template' => "مرحباً {client_name}، تم استلام دفعتكم لدى *{store_name}* بنجاح ✅\n💰 المبلغ المستلم: *{amount}*\n📉 الرصيد المتبقي: *{remaining_amount}*\n📅 التاريخ: {date}",
                'variables' => ['client_name', 'amount', 'remaining_amount', 'date', 'store_name', 'support_phone'],
            ],

            // --- WhatsApp, Security & Platform ---
            'whatsapp_inbound' => [
                'code' => 'whatsapp_inbound',
                'category' => 'whatsapp_system',
                'name' => 'رسالة واتساب واردة من عميل',
                'description' => 'إشعار فوري داخل الموقع وعلى الجهاز عند وصول رسالة عميل جديدة.',
                'audience' => 'staff',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => false],
                'whatsapp_template_code' => null,
                'default_href' => '/admin/whatsapp/inbox',
                'default_title_template' => 'رسالة واتساب من {client_name}',
                'default_body_template' => '{message_preview}',
                'default_whatsapp_template' => '',
                'variables' => ['client_name', 'phone', 'message_preview', 'store_name'],
            ],
            'whatsapp_session_disconnected' => [
                'code' => 'whatsapp_session_disconnected',
                'category' => 'whatsapp_system',
                'name' => 'انقطاع جلسة واتساب المتجر',
                'description' => 'تنبيه حرج عبر الموقع والجهاز والمنصة المركزية عند فصل جلسة الواتساب.',
                'audience' => 'admin',
                'default_severity' => 'critical',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => true],
                'whatsapp_template_code' => 'whatsapp_session_alert',
                'default_href' => '/admin/whatsapp',
                'default_title_template' => 'انقطعت جلسة واتساب ({session_name})',
                'default_body_template' => 'تم فصل جلسة الواتساب {session_name} الخاصة بمتجرك. يرجى إعادة الربط فوراً.',
                'default_whatsapp_template' => "تنبيه: تم فصل جلسة الواتساب ({session_name}) الخاصة بمتجرك *{store_name}*. يرجى إعادة الربط من لوحة التحكم لاستمرار الإشعارات والحملات.",
                'variables' => ['session_name', 'store_name', 'date'],
            ],
            'subscription_expiring' => [
                'code' => 'subscription_expiring',
                'category' => 'whatsapp_system',
                'name' => 'قرب انتهاء اشتراك المتجر',
                'description' => 'تنبيه قبل 0–3 أيام من انتهاء الاشتراك عبر كل القنوات المفعّلة.',
                'audience' => 'admin',
                'default_severity' => 'warning',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => true],
                'whatsapp_template_code' => 'subscription_expiring_alert',
                'default_href' => '/admin/settings/subscription',
                'default_title_template' => 'اشتراك متجرك ينتهي خلال {days_left} يوم',
                'default_body_template' => 'يرجى تجديد اشتراك متجر {store_name} لتفادي توقف الخدمة.',
                'default_whatsapp_template' => "تنبيه من منصة مقترن: اشتراك متجرك *{store_name}* ينتهي خلال *{days_left}* أيام. يرجى التجديد لتفادي توقف الخدمة.",
                'variables' => ['days_left', 'store_name', 'date'],
            ],
            'fraud_alerts' => [
                'code' => 'fraud_alerts',
                'category' => 'whatsapp_system',
                'name' => 'تنبيهات أمان ومخالفات',
                'description' => 'تنبيه حرج للإدارة عند وجود مخالفات أو عمليات مشبوهة غير محلولة.',
                'audience' => 'admin',
                'default_severity' => 'critical',
                'default_channels' => ['in_app' => true, 'device' => true, 'whatsapp' => false],
                'whatsapp_template_code' => 'fraud_alert_notice',
                'default_href' => '/admin/settings/roles',
                'default_title_template' => 'تنبيه أمان ومخالفات ({count})',
                'default_body_template' => 'يوجد {count} تنبيه أمان يحتاج مراجعة الإدارة.',
                'default_whatsapp_template' => "🚨 تنبيه أمان — *{store_name}*\nيوجد *{count}* مخالفة أو تنبيه أمان غير محلول يحتاج مراجعة الإدارة فوراً.",
                'variables' => ['count', 'store_name', 'date'],
            ],
            'welcome_coupon' => [
                'code' => 'welcome_coupon',
                'category' => 'whatsapp_system',
                'name' => 'عرض ترحيبي / عودة عميل',
                'description' => 'قالب تسويقي عبر واتساب لحملات الترحيب وإعادة تنشيط العملاء.',
                'audience' => 'customer',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => false, 'device' => false, 'whatsapp' => false],
                'whatsapp_template_code' => 'welcome_coupon',
                'default_href' => '/admin/whatsapp/campaigns',
                'default_title_template' => 'عرض ترحيبي لعملائك',
                'default_body_template' => 'قالب رسالة ترحيبية للعميل {client_name}.',
                'default_whatsapp_template' => "أهلاً {client_name}! وحشتنا زيارتك في *{store_name}*\nيسعدنا نقدم لك عرضاً خاصاً على طلبك القادم.\n\n🌐 تصفّح أحدث العروض: {store_url}\n📞 للتواصل: {support_phone}\nلإلغاء الرسائل الترويجية أرسل: إيقاف",
                'variables' => ['client_name', 'store_name', 'store_url', 'support_phone'],
            ],
            'otp_code' => [
                'code' => 'otp_code',
                'category' => 'whatsapp_system',
                'name' => 'رمز التحقق (OTP / 2FA)',
                'description' => 'إرسال رمز التحقق الأمني عبر واتساب عند تسجيل الدخول.',
                'audience' => 'customer',
                'default_severity' => 'info',
                'default_channels' => ['in_app' => false, 'device' => false, 'whatsapp' => true],
                'whatsapp_template_code' => 'otp_code',
                'default_href' => '/admin/settings',
                'default_title_template' => 'رمز التحقق الأمني',
                'default_body_template' => 'رمز التحقق الخاص بك صالح لمدة {ttl_minutes} دقائق.',
                'default_whatsapp_template' => "رمز التحقق الخاص بك في *{store_name}* هو: *{otp_code}*\nصالح لمدة {ttl_minutes} دقائق. لا تشارك هذا الرمز مع أي شخص.",
                'variables' => ['client_name', 'otp_code', 'ttl_minutes', 'store_name'],
            ],
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function find(string $eventCode): ?array
    {
        return self::catalog()[$eventCode] ?? null;
    }

    public static function invoiceDocTypeFor(string $eventCode): ?string
    {
        return self::INVOICE_DOC_TYPES[$eventCode] ?? null;
    }

    /**
     * @return array<int, string>
     */
    public static function eventCodesForWhatsAppCode(string $whatsappCode): array
    {
        $codes = [];
        foreach (self::catalog() as $eventCode => $def) {
            if (($def['whatsapp_template_code'] ?? null) === $whatsappCode) {
                $codes[] = $eventCode;
            }
        }

        return $codes;
    }

    /**
     * Map each canonical WhatsApp template code to the unified events (and PDF doc types) that consume it.
     *
     * @return array<string, array<int, array{code: string, name: string, category: string, category_label: string, invoice_doc_type: string|null}>>
     */
    public static function whatsappEventLinks(): array
    {
        $links = [];
        foreach (self::catalog() as $eventCode => $def) {
            $waCode = $def['whatsapp_template_code'] ?? null;
            if (! is_string($waCode) || $waCode === '') {
                continue;
            }
            $category = (string) $def['category'];
            $links[$waCode][] = [
                'code' => $eventCode,
                'name' => (string) $def['name'],
                'category' => $category,
                'category_label' => self::CATEGORIES[$category] ?? $category,
                'invoice_doc_type' => self::invoiceDocTypeFor($eventCode),
            ];
        }

        return $links;
    }

    /**
     * Single source of truth for template placeholder tokens, Arabic labels, and sample preview values.
     * Consumed by both `/api/notifications/events` and `/api/whatsapp/templates` so the frontend never duplicates token lists.
     *
     * @return array<int, array{key: string, token: string, label: string, sample: string, group: string}>
     */
    public static function variableCatalog(): array
    {
        return [
            ['key' => 'client_name', 'token' => '{client_name}', 'label' => 'اسم العميل', 'sample' => 'أحمد محمد', 'group' => 'party'],
            ['key' => 'invoice_no', 'token' => '{invoice_no}', 'label' => 'رقم الفاتورة', 'sample' => 'INV-2026-105', 'group' => 'document'],
            ['key' => 'order_no', 'token' => '{order_no}', 'label' => 'رقم الطلب', 'sample' => 'ORD-2026-214', 'group' => 'document'],
            ['key' => 'ticket_no', 'token' => '{ticket_no}', 'label' => 'رقم تذكرة الصيانة', 'sample' => 'MNT-2026-089', 'group' => 'document'],
            ['key' => 'shift_no', 'token' => '{shift_no}', 'label' => 'رقم الوردية', 'sample' => 'SHF-12', 'group' => 'ops'],
            ['key' => 'voucher_no', 'token' => '{voucher_no}', 'label' => 'رقم الإذن', 'sample' => 'DMG-05', 'group' => 'ops'],
            ['key' => 'transfer_no', 'token' => '{transfer_no}', 'label' => 'رقم التحويل', 'sample' => 'TRF-09', 'group' => 'ops'],
            ['key' => 'cashier_name', 'token' => '{cashier_name}', 'label' => 'اسم الكاشير', 'sample' => 'محمود علي', 'group' => 'party'],
            ['key' => 'agent_name', 'token' => '{agent_name}', 'label' => 'اسم المندوب', 'sample' => 'خالد سعيد', 'group' => 'party'],
            ['key' => 'amount', 'token' => '{amount}', 'label' => 'المبلغ / الإجمالي', 'sample' => '450.00 ج.م', 'group' => 'amounts'],
            ['key' => 'paid_amount', 'token' => '{paid_amount}', 'label' => 'المدفوع', 'sample' => '450.00 ج.م', 'group' => 'amounts'],
            ['key' => 'remaining_amount', 'token' => '{remaining_amount}', 'label' => 'المتبقي', 'sample' => '120.00 ج.م', 'group' => 'amounts'],
            ['key' => 'difference', 'token' => '{difference}', 'label' => 'الفارق (عجز/زيادة)', 'sample' => '0.00 ج.م', 'group' => 'amounts'],
            ['key' => 'payment_method', 'token' => '{payment_method}', 'label' => 'طريقة الدفع', 'sample' => 'نقدي', 'group' => 'amounts'],
            ['key' => 'status', 'token' => '{status}', 'label' => 'الحالة', 'sample' => 'جاهز للاستلام', 'group' => 'ops'],
            ['key' => 'reason', 'token' => '{reason}', 'label' => 'السبب', 'sample' => 'طلب العميل', 'group' => 'ops'],
            ['key' => 'count', 'token' => '{count}', 'label' => 'العدد', 'sample' => '7', 'group' => 'ops'],
            ['key' => 'product_name', 'token' => '{product_name}', 'label' => 'اسم الصنف', 'sample' => 'سكر الأسرة 1 كجم', 'group' => 'ops'],
            ['key' => 'warehouse_name', 'token' => '{warehouse_name}', 'label' => 'اسم المخزن', 'sample' => 'المخزن الرئيسي', 'group' => 'ops'],
            ['key' => 'session_name', 'token' => '{session_name}', 'label' => 'اسم جلسة واتساب', 'sample' => 'واتساب المتجر', 'group' => 'security'],
            ['key' => 'days_left', 'token' => '{days_left}', 'label' => 'الأيام المتبقية', 'sample' => '3', 'group' => 'security'],
            ['key' => 'otp_code', 'token' => '{otp_code}', 'label' => 'رمز التحقق OTP', 'sample' => '482913', 'group' => 'security'],
            ['key' => 'ttl_minutes', 'token' => '{ttl_minutes}', 'label' => 'صلاحية الرمز (دقائق)', 'sample' => '5', 'group' => 'security'],
            ['key' => 'message_preview', 'token' => '{message_preview}', 'label' => 'معاينة الرسالة', 'sample' => 'مرحباً، هل المنتج متوفر حالياً؟', 'group' => 'ops'],
            ['key' => 'phone', 'token' => '{phone}', 'label' => 'رقم الهاتف', 'sample' => '+201000000000', 'group' => 'party'],
            ['key' => 'date', 'token' => '{date}', 'label' => 'التاريخ', 'sample' => date('Y-m-d'), 'group' => 'document'],
            ['key' => 'store_name', 'token' => '{store_name}', 'label' => 'اسم المتجر', 'sample' => 'مُقترن ماركت', 'group' => 'store'],
            ['key' => 'store_url', 'token' => '{store_url}', 'label' => 'رابط المتجر', 'sample' => 'https://store.muqtaren.com', 'group' => 'store'],
            ['key' => 'support_phone', 'token' => '{support_phone}', 'label' => 'رقم الدعم', 'sample' => '01000000000', 'group' => 'store'],
            ['key' => 'pdf_url', 'token' => '{pdf_url}', 'label' => 'رابط الفاتورة PDF', 'sample' => 'https://cashier.muqtaren.com/i/sample.pdf', 'group' => 'document'],
        ];
    }

    public static function defaultAttachPdfFor(string $eventCode): bool
    {
        return in_array($eventCode, ['sale_completed', 'sale_returned', 'maintenance_created', 'maintenance_ready'], true);
    }

    /**
     * Record a snapshot revision for version history & 1-click rollback.
     * Retains the latest 25 revisions per `(tenant, branch, type, key)`.
     *
     * @param  array<string, mixed>  $snapshot
     */
    public static function recordRevision(
        ?int $tenantId,
        ?int $branchId,
        string $templateType,
        string $templateKey,
        array $snapshot,
        ?string $summary = null,
        ?int $userId = null,
    ): ?TemplateRevision {
        if (! Schema::hasTable('template_revisions')) {
            return null;
        }

        $baseQuery = TemplateRevision::query()
            ->where('template_type', $templateType)
            ->where('template_key', $templateKey);

        if ($tenantId !== null) {
            $baseQuery->where('tenant_id', $tenantId);
        } else {
            $baseQuery->whereNull('tenant_id');
        }
        if ($branchId !== null) {
            $baseQuery->where('branch_id', $branchId);
        } else {
            $baseQuery->whereNull('branch_id');
        }

        $lastVersion = (int) ((clone $baseQuery)->max('version') ?? 0);

        $revision = TemplateRevision::create([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'template_type' => $templateType,
            'template_key' => $templateKey,
            'version' => $lastVersion + 1,
            'snapshot_json' => $snapshot,
            'change_summary' => $summary,
            'created_by' => $userId,
        ]);

        // Keep storage bounded to the latest 25 revisions per template key.
        $oldIds = (clone $baseQuery)
            ->orderByDesc('version')
            ->skip(25)
            ->take(100)
            ->pluck('id');
        if ($oldIds->isNotEmpty()) {
            TemplateRevision::query()->whereIn('id', $oldIds)->delete();
        }

        return $revision;
    }

    /**
     * Build a real-data preview payload using the tenant's latest invoice, customer,
     * delivery order, maintenance ticket, cashier shift, and store metadata.
     *
     * @return array{vars: array<string, string>, has_real_data: bool, source_label: string, records: array<string, string|null>}
     */
    public function buildPreviewSample(?int $tenantId, ?int $branchId = null): array
    {
        $vars = [];
        foreach (self::variableCatalog() as $item) {
            $vars[$item['key']] = $item['sample'];
        }

        $composer = app(WhatsAppMessageComposer::class);
        $storeCtx = $composer->resolveStoreContext($tenantId);
        if ($storeCtx['store_name'] !== '') {
            $vars['store_name'] = $storeCtx['store_name'];
        }
        if ($storeCtx['store_url'] !== '') {
            $vars['store_url'] = $storeCtx['store_url'];
        }
        if ($storeCtx['support_phone'] !== '') {
            $vars['support_phone'] = $storeCtx['support_phone'];
        }

        $sources = [];
        $records = [
            'invoice_no' => null,
            'customer_name' => null,
            'order_no' => null,
            'ticket_no' => null,
            'shift_no' => null,
        ];

        if ($tenantId !== null) {
            if (Schema::hasTable('sales_invoices')) {
                $invQuery = SalesInvoice::withoutGlobalScopes()
                    ->with('customer')
                    ->where('tenant_id', $tenantId);
                if ($branchId !== null && Schema::hasColumn('sales_invoices', 'branch_id')) {
                    $invQuery->where('branch_id', $branchId);
                }
                $invoice = $invQuery->latest('id')->first();
                if ($invoice) {
                    $invoiceNo = (string) ($invoice->invoice_no ?? $invoice->invoice_number ?? $invoice->id);
                    $total = (float) ($invoice->grand_total ?? $invoice->total ?? $invoice->total_amount ?? 0);
                    $paid = (float) ($invoice->paid_amount ?? $total);
                    $remaining = max(0, $total - $paid);
                    $clientName = (string) ($invoice->customer?->name ?? $invoice->customer_name ?? $vars['client_name']);

                    $vars['invoice_no'] = $invoiceNo;
                    $vars['client_name'] = $clientName;
                    $vars['amount'] = number_format($total, 2) . ' ج.م';
                    $vars['paid_amount'] = number_format($paid, 2) . ' ج.م';
                    $vars['remaining_amount'] = number_format($remaining, 2) . ' ج.م';
                    $vars['date'] = $invoice->created_at ? $invoice->created_at->format('Y-m-d') : $vars['date'];
                    if (! empty($invoice->public_token)) {
                        $vars['pdf_url'] = rtrim((string) config('app.url'), '/') . '/api/public/invoices/' . $invoice->public_token . '.pdf';
                    }

                    $records['invoice_no'] = $invoiceNo;
                    $records['customer_name'] = $clientName;
                    $sources[] = "فاتورة #{$invoiceNo}";
                }
            }

            if (Schema::hasTable('delivery_orders')) {
                $ordQuery = DeliveryOrder::withoutGlobalScopes()->where('tenant_id', $tenantId);
                $order = $ordQuery->latest('id')->first();
                if ($order) {
                    $orderNo = (string) ($order->order_no ?? $order->order_number ?? $order->id);
                    $vars['order_no'] = $orderNo;
                    if (! empty($order->status)) {
                        $vars['status'] = (string) $order->status;
                    }
                    $records['order_no'] = $orderNo;
                    $sources[] = "طلب #{$orderNo}";
                }
            }

            if (Schema::hasTable('maintenance_tickets')) {
                $tktQuery = MaintenanceTicket::withoutGlobalScopes()->where('tenant_id', $tenantId);
                $ticket = $tktQuery->latest('id')->first();
                if ($ticket) {
                    $ticketNo = (string) ($ticket->ticket_no ?? $ticket->ticket_number ?? $ticket->id);
                    $vars['ticket_no'] = $ticketNo;
                    $records['ticket_no'] = $ticketNo;
                    $sources[] = "صيانة #{$ticketNo}";
                }
            }

            if (Schema::hasTable('cashier_shifts')) {
                $shiftQuery = CashierShift::withoutGlobalScopes()->where('tenant_id', $tenantId);
                $shift = $shiftQuery->latest('id')->first();
                if ($shift) {
                    $shiftNo = (string) ($shift->shift_no ?? ('SHF-' . $shift->id));
                    $vars['shift_no'] = $shiftNo;
                    $records['shift_no'] = $shiftNo;
                }
            }
        }

        $hasRealData = $sources !== [];
        return [
            'vars' => $vars,
            'has_real_data' => $hasRealData,
            'source_label' => $hasRealData
                ? 'بيانات فعلية: ' . implode(' • ', array_slice($sources, 0, 2))
                : 'بيانات نموذجية (لا توجد فواتير أو طلبات مسجّلة بعد)',
            'records' => $records,
        ];
    }

    /**
     * Merge catalog defaults with per-tenant saved rules (and optional branch-level overrides)
     * plus active rows from `whatsapp_templates` so the UI always displays the exact text that sends.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listResolved(?int $tenantId, ?int $branchId = null): array
    {
        $tenantRulesByCode = [];
        $branchRulesByCode = [];
        $hasBranchColumn = Schema::hasTable('notification_event_rules')
            && Schema::hasColumn('notification_event_rules', 'branch_id');

        if (Schema::hasTable('notification_event_rules')) {
            $query = NotificationEventRule::query();
            if ($tenantId !== null) {
                $query->where('tenant_id', $tenantId);
            } else {
                $query->whereNull('tenant_id');
            }
            if ($hasBranchColumn) {
                $query->where(function ($q) use ($branchId): void {
                    $q->whereNull('branch_id');
                    if ($branchId !== null) {
                        $q->orWhere('branch_id', $branchId);
                    }
                });
            }
            foreach ($query->get() as $rule) {
                if ($hasBranchColumn && $rule->branch_id !== null && $branchId !== null && (int) $rule->branch_id === $branchId) {
                    $branchRulesByCode[$rule->event_code] = $rule;
                } else {
                    $tenantRulesByCode[$rule->event_code] = $rule;
                }
            }
        }

        $waByCode = [];
        if (Schema::hasTable('whatsapp_templates')) {
            $waQuery = WhatsAppTemplate::withoutGlobalScopes()->where('is_active', true);
            if ($tenantId !== null) {
                $waQuery->where('tenant_id', $tenantId);
            } else {
                $waQuery->whereNull('tenant_id');
            }
            foreach ($waQuery->get() as $tpl) {
                if (trim((string) $tpl->message_body) !== '') {
                    $waByCode[(string) $tpl->code] = (string) $tpl->message_body;
                }
            }
        }

        $result = [];
        foreach (self::catalog() as $code => $def) {
            $waCode = isset($def['whatsapp_template_code']) ? (string) $def['whatsapp_template_code'] : '';
            $branchRule = $branchRulesByCode[$code] ?? null;
            $effectiveRule = $branchRule ?? ($tenantRulesByCode[$code] ?? null);
            $result[] = $this->mergeRule(
                $def,
                $effectiveRule,
                $waCode !== '' ? ($waByCode[$waCode] ?? null) : null,
                $branchId,
                $branchRule !== null,
            );
        }

        return $result;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function resolve(?int $tenantId, string $eventCode, ?int $branchId = null): ?array
    {
        $def = self::find($eventCode);
        if (! $def) {
            return null;
        }

        $rule = null;
        $isBranchOverride = false;
        $hasBranchColumn = Schema::hasTable('notification_event_rules')
            && Schema::hasColumn('notification_event_rules', 'branch_id');

        if (Schema::hasTable('notification_event_rules')) {
            $query = NotificationEventRule::query()->where('event_code', $eventCode);
            if ($tenantId !== null) {
                $query->where('tenant_id', $tenantId);
            } else {
                $query->whereNull('tenant_id');
            }

            if ($hasBranchColumn && $branchId !== null) {
                $branchRule = (clone $query)->where('branch_id', $branchId)->first();
                if ($branchRule) {
                    $rule = $branchRule;
                    $isBranchOverride = true;
                } else {
                    $rule = (clone $query)->whereNull('branch_id')->first();
                }
            } elseif ($hasBranchColumn) {
                $rule = $query->whereNull('branch_id')->first();
            } else {
                $rule = $query->first();
            }
        }

        $waBody = null;
        $waCode = isset($def['whatsapp_template_code']) ? (string) $def['whatsapp_template_code'] : '';
        if ($waCode !== '' && Schema::hasTable('whatsapp_templates')) {
            $waQuery = WhatsAppTemplate::withoutGlobalScopes()
                ->where('code', $waCode)
                ->where('is_active', true);
            if ($tenantId !== null) {
                $waQuery->where('tenant_id', $tenantId);
            } else {
                $waQuery->whereNull('tenant_id');
            }
            $tpl = $waQuery->first();
            if ($tpl && trim((string) $tpl->message_body) !== '') {
                $waBody = (string) $tpl->message_body;
            }
        }

        return $this->mergeRule($def, $rule, $waBody, $branchId, $isBranchOverride);
    }

    /**
     * Keep `whatsapp_templates` in sync when a tenant saves a custom `whatsapp_template`
     * for a linked event via `/admin/notifications` or `/admin/templates`.
     */
    public function syncLinkedWhatsAppTemplate(?int $tenantId, string $eventCode, ?string $messageBody): bool
    {
        if ($messageBody === null || trim($messageBody) === '') {
            return false;
        }
        if (! Schema::hasTable('whatsapp_templates')) {
            return false;
        }

        $def = self::find($eventCode);
        $waCode = isset($def['whatsapp_template_code']) ? (string) $def['whatsapp_template_code'] : '';
        if ($waCode === '') {
            return false;
        }

        $existingQuery = WhatsAppTemplate::withoutGlobalScopes()->where('code', $waCode);
        if ($tenantId !== null) {
            $existingQuery->where('tenant_id', $tenantId);
        } else {
            $existingQuery->whereNull('tenant_id');
        }
        $existing = $existingQuery->first();

        if ($existing) {
            $existing->message_body = $messageBody;
            $existing->save();
            return true;
        }

        if ($tenantId === null) {
            return false;
        }

        $meta = null;
        foreach (WhatsAppMessageComposer::defaultTemplates() as $item) {
            if ($item['code'] === $waCode) {
                $meta = $item;
                break;
            }
        }

        WhatsAppTemplate::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'code' => $waCode,
            'name' => $meta['name'] ?? (string) ($def['name'] ?? $waCode),
            'category' => $meta['category'] ?? 'transactional',
            'media_type' => $meta['media_type'] ?? 'none',
            'message_body' => $messageBody,
            'is_active' => true,
        ]);

        return true;
    }

    /**
     * Keep existing tenant-wide `notification_event_rules.whatsapp_template` overrides in sync
     * when the linked row in `whatsapp_templates` is updated via the template library.
     */
    public static function syncEventRulesFromWhatsAppTemplate(?int $tenantId, string $whatsappCode, string $messageBody): int
    {
        if (trim($messageBody) === '' || ! Schema::hasTable('notification_event_rules')) {
            return 0;
        }

        $eventCodes = self::eventCodesForWhatsAppCode($whatsappCode);
        if ($eventCodes === []) {
            return 0;
        }

        $query = NotificationEventRule::query()
            ->whereIn('event_code', $eventCodes)
            ->whereNotNull('whatsapp_template')
            ->where('whatsapp_template', '!=', '');

        if (Schema::hasColumn('notification_event_rules', 'branch_id')) {
            $query->whereNull('branch_id');
        }

        if ($tenantId !== null) {
            $query->where('tenant_id', $tenantId);
        } else {
            $query->whereNull('tenant_id');
        }

        return $query->update(['whatsapp_template' => $messageBody]);
    }

    /**
     * Render title, body, and WhatsApp message for an event using branch/tenant overrides
     * (and falling back to `whatsapp_templates` when no event-specific WhatsApp template is customized).
     *
     * @param  array<string, scalar|null>  $vars
     * @return array{title: string, body: string, whatsapp: string, severity: string, href: string, rule: array<string, mixed>}
     */
    public function render(string $eventCode, array $vars, ?int $tenantId, ?int $branchId = null): array
    {
        $resolved = $this->resolve($tenantId, $eventCode, $branchId);
        if (! $resolved) {
            $title = (string) ($vars['title'] ?? 'إشعار من النظام');
            $body = (string) ($vars['body'] ?? '');
            return [
                'title' => $title,
                'body' => $body,
                'whatsapp' => trim($title . "\n" . $body),
                'severity' => 'info',
                'href' => '/admin',
                'rule' => [
                    'code' => $eventCode,
                    'is_active' => true,
                    'in_app_enabled' => true,
                    'device_enabled' => true,
                    'whatsapp_enabled' => false,
                    'whatsapp_attach_pdf' => false,
                ],
            ];
        }

        $waTemplate = (string) $resolved['whatsapp_template'];

        return [
            'title' => $this->interpolate((string) $resolved['title_template'], $vars),
            'body' => $this->interpolate((string) $resolved['body_template'], $vars),
            'whatsapp' => $this->pruneEmptyLabelLines($this->interpolate($waTemplate, $vars)),
            'severity' => (string) $resolved['severity'],
            'href' => (string) ($resolved['default_href'] ?? '/admin'),
            'rule' => $resolved,
        ];
    }

    /**
     * @param  array<string, mixed>  $def
     * @return array<string, mixed>
     */
    private function mergeRule(
        array $def,
        ?NotificationEventRule $rule,
        ?string $activeWhatsAppLibraryBody = null,
        ?int $requestedBranchId = null,
        bool $isBranchOverride = false,
    ): array {
        $channels = $def['default_channels'];
        $severity = $rule?->severity ?: $def['default_severity'];
        if (! in_array($severity, ['info', 'warning', 'critical'], true)) {
            $severity = (string) $def['default_severity'];
        }

        $hasRuleWa = (bool) ($rule && $rule->whatsapp_template !== null && trim($rule->whatsapp_template) !== '');
        $hasLibraryWa = $activeWhatsAppLibraryBody !== null && trim($activeWhatsAppLibraryBody) !== '';
        $waTemplate = $hasRuleWa
            ? (string) $rule->whatsapp_template
            : ($hasLibraryWa ? (string) $activeWhatsAppLibraryBody : (string) $def['default_whatsapp_template']);
        $waSource = $hasRuleWa ? 'event_rule' : ($hasLibraryWa ? 'whatsapp_library' : 'default');
        $invoiceDocType = self::invoiceDocTypeFor((string) $def['code']);

        return [
            'code' => $def['code'],
            'category' => $def['category'],
            'category_label' => self::CATEGORIES[$def['category']] ?? $def['category'],
            'name' => $def['name'],
            'description' => $def['description'],
            'audience' => $def['audience'],
            'severity' => $severity,
            'default_severity' => $def['default_severity'],
            'branch_id' => $requestedBranchId,
            'is_branch_override' => $isBranchOverride,
            'is_active' => $rule ? (bool) $rule->is_active : true,
            'in_app_enabled' => $rule ? (bool) $rule->in_app_enabled : (bool) ($channels['in_app'] ?? false),
            'device_enabled' => $rule ? (bool) $rule->device_enabled : (bool) ($channels['device'] ?? false),
            'whatsapp_enabled' => $rule ? (bool) $rule->whatsapp_enabled : (bool) ($channels['whatsapp'] ?? false),
            'whatsapp_attach_pdf' => $invoiceDocType !== null
                ? ($rule && isset($rule->whatsapp_attach_pdf)
                    ? (bool) $rule->whatsapp_attach_pdf
                    : self::defaultAttachPdfFor((string) $def['code']))
                : false,
            'default_channels' => $channels,
            'whatsapp_template_code' => $def['whatsapp_template_code'],
            'whatsapp_template_source' => $waSource,
            'invoice_doc_type' => $invoiceDocType,
            'default_href' => $def['default_href'],
            'title_template' => ($rule && $rule->title_template !== null && $rule->title_template !== '')
                ? (string) $rule->title_template
                : (string) $def['default_title_template'],
            'body_template' => ($rule && $rule->body_template !== null && $rule->body_template !== '')
                ? (string) $rule->body_template
                : (string) $def['default_body_template'],
            'whatsapp_template' => $waTemplate,
            'has_custom_whatsapp_template' => $hasRuleWa,
            'default_title_template' => $def['default_title_template'],
            'default_body_template' => $def['default_body_template'],
            'default_whatsapp_template' => $def['default_whatsapp_template'],
            'is_customized' => (bool) $rule || $hasLibraryWa,
            'variables' => $def['variables'],
        ];
    }

    /**
     * @param  array<string, scalar|null>  $vars
     */
    private function interpolate(string $template, array $vars): string
    {
        if ($template === '') {
            return '';
        }
        $replacements = [];
        foreach ($vars as $key => $value) {
            $replacements['{' . $key . '}'] = (string) ($value ?? '');
        }
        return trim(strtr($template, $replacements));
    }

    private function pruneEmptyLabelLines(string $text): string
    {
        $lines = preg_split("/\r\n|\n|\r/", $text) ?: [];
        $cleaned = [];
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed !== '' && preg_match('/[:：]\s*$/u', $trimmed) && mb_strlen($trimmed) <= 45) {
                continue;
            }
            $cleaned[] = rtrim($line);
        }
        $result = implode("\n", $cleaned);
        return trim((string) preg_replace("/\n{3,}/", "\n\n", $result));
    }
}
