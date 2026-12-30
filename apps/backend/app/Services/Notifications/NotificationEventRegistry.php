<?php

declare(strict_types=1);

namespace App\Services\Notifications;

use App\Models\NotificationEventRule;
use App\Models\WhatsAppTemplate;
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

    /**
     * Merge catalog defaults with per-tenant saved rules from `notification_event_rules`.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listResolved(?int $tenantId): array
    {
        $rulesByCode = [];
        if (Schema::hasTable('notification_event_rules')) {
            $query = NotificationEventRule::query();
            if ($tenantId !== null) {
                $query->where('tenant_id', $tenantId);
            } else {
                $query->whereNull('tenant_id');
            }
            foreach ($query->get() as $rule) {
                $rulesByCode[$rule->event_code] = $rule;
            }
        }

        $result = [];
        foreach (self::catalog() as $code => $def) {
            $result[] = $this->mergeRule($def, $rulesByCode[$code] ?? null);
        }

        return $result;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function resolve(?int $tenantId, string $eventCode): ?array
    {
        $def = self::find($eventCode);
        if (! $def) {
            return null;
        }

        $rule = null;
        if (Schema::hasTable('notification_event_rules')) {
            $query = NotificationEventRule::query()->where('event_code', $eventCode);
            if ($tenantId !== null) {
                $query->where('tenant_id', $tenantId);
            } else {
                $query->whereNull('tenant_id');
            }
            $rule = $query->first();
        }

        return $this->mergeRule($def, $rule);
    }

    /**
     * Render title, body, and WhatsApp message for an event using tenant overrides
     * (and falling back to `whatsapp_templates` when no event-specific WhatsApp template is customized).
     *
     * @param  array<string, scalar|null>  $vars
     * @return array{title: string, body: string, whatsapp: string, severity: string, href: string, rule: array<string, mixed>}
     */
    public function render(string $eventCode, array $vars, ?int $tenantId): array
    {
        $resolved = $this->resolve($tenantId, $eventCode);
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
                ],
            ];
        }

        $waTemplate = (string) $resolved['whatsapp_template'];
        if (
            empty($resolved['has_custom_whatsapp_template'])
            && ! empty($resolved['whatsapp_template_code'])
            && Schema::hasTable('whatsapp_templates')
        ) {
            $legacyWa = WhatsAppTemplate::withoutGlobalScopes()
                ->when($tenantId !== null, fn ($q) => $q->where('tenant_id', $tenantId))
                ->where('code', (string) $resolved['whatsapp_template_code'])
                ->where('is_active', true)
                ->first();
            if ($legacyWa && trim((string) $legacyWa->message_body) !== '') {
                $waTemplate = (string) $legacyWa->message_body;
            }
        }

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
    private function mergeRule(array $def, ?NotificationEventRule $rule): array
    {
        $channels = $def['default_channels'];
        $severity = $rule?->severity ?: $def['default_severity'];
        if (! in_array($severity, ['info', 'warning', 'critical'], true)) {
            $severity = (string) $def['default_severity'];
        }

        return [
            'code' => $def['code'],
            'category' => $def['category'],
            'category_label' => self::CATEGORIES[$def['category']] ?? $def['category'],
            'name' => $def['name'],
            'description' => $def['description'],
            'audience' => $def['audience'],
            'severity' => $severity,
            'default_severity' => $def['default_severity'],
            'is_active' => $rule ? (bool) $rule->is_active : true,
            'in_app_enabled' => $rule ? (bool) $rule->in_app_enabled : (bool) ($channels['in_app'] ?? false),
            'device_enabled' => $rule ? (bool) $rule->device_enabled : (bool) ($channels['device'] ?? false),
            'whatsapp_enabled' => $rule ? (bool) $rule->whatsapp_enabled : (bool) ($channels['whatsapp'] ?? false),
            'default_channels' => $channels,
            'whatsapp_template_code' => $def['whatsapp_template_code'],
            'default_href' => $def['default_href'],
            'title_template' => ($rule && $rule->title_template !== null && $rule->title_template !== '')
                ? (string) $rule->title_template
                : (string) $def['default_title_template'],
            'body_template' => ($rule && $rule->body_template !== null && $rule->body_template !== '')
                ? (string) $rule->body_template
                : (string) $def['default_body_template'],
            'whatsapp_template' => ($rule && $rule->whatsapp_template !== null && $rule->whatsapp_template !== '')
                ? (string) $rule->whatsapp_template
                : (string) $def['default_whatsapp_template'],
            'has_custom_whatsapp_template' => (bool) ($rule && $rule->whatsapp_template !== null && trim($rule->whatsapp_template) !== ''),
            'default_title_template' => $def['default_title_template'],
            'default_body_template' => $def['default_body_template'],
            'default_whatsapp_template' => $def['default_whatsapp_template'],
            'is_customized' => (bool) $rule,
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
