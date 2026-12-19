<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\GuidedTour;
use App\Models\GuidedTourStep;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

final class DefaultGuidedTours
{
    /**
     * Canonical default guided tours for MUQTARIN-Cashier.
     *
     * @return list<array<string, mixed>>
     */
    public static function definitions(): array
    {
        return [
            [
                'tour_key' => 'admin_dashboard',
                'title' => 'جولة لوحة التحكم الرئيسية',
                'description' => 'تعرّف على مؤشرات اليوم، القائمة الجانبية والبحث السريع، تنبيهات النواقص، ونقطة الانطلاق للبيع.',
                'route_pattern' => '/admin',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => true,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 1,
                'steps' => [
                    [
                        'step_key' => 'dashboard_kpis',
                        'step_order' => 1,
                        'title' => 'مؤشرات الأداء اليومية',
                        'description' => 'تعرض هذه البطاقات ملخص مبيعات اليوم، عدد الفواتير، الأصناف النشطة، وتنبيهات المخزون لحظياً.',
                        'why_it_matters' => 'تمنحك صورة فورية عن وضع المتجر دون الحاجة لفتح التقارير التفصيلية.',
                        'action_hint' => 'راجع الأرقام كل صباح لمتابعة المبيعات والتنبيهات العاجلة.',
                        'target_selector' => 'dashboard-kpis',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'sidebar_quick_search',
                        'step_order' => 2,
                        'title' => 'البحث السريع والقائمة الجانبية (Ctrl+K)',
                        'description' => 'من القائمة الجانبية تصل لجميع أقسام النظام، ويمكنك كتابة اسم أي شاشة في البحث السريع أو الضغط على Ctrl+K.',
                        'why_it_matters' => 'توفّر وقتك وتنقلك لأي شاشة خلال ثانيتين مهما كبر عدد الأقسام.',
                        'action_hint' => 'جرّب البحث بكلمة «كاشير» أو «أصناف» للوصول الفوري.',
                        'target_selector' => 'sidebar-search',
                        'placement' => 'end',
                        'is_interactive' => true,
                        'mobile_container_hint' => 'sidebar',
                    ],
                    [
                        'step_key' => 'dashboard_quick_actions',
                        'step_order' => 3,
                        'title' => 'البدء السريع للعمليات اليومية',
                        'description' => 'اختصارات مباشرة لأهم العمليات المتكررة: الكاشير، الأصناف، المخازن، المشتريات، والخزينة.',
                        'why_it_matters' => 'تقلّل عدد النقرات اليومية وتجمع مهام المتجر في مكان واحد.',
                        'action_hint' => 'ابدأ بإضافة أصنافك أو افتح شاشة الكاشير لتجربة أول فاتورة.',
                        'target_selector' => 'dashboard-quick-actions',
                        'placement' => 'top',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'dashboard_low_stock',
                        'step_order' => 4,
                        'title' => 'تنبيهات النواقص وآخر الفواتير',
                        'description' => 'يراقب النظام الأصناف التي وصلت للحد الأدنى تلقائياً ويعرضها هنا إلى جانب آخر المبيعات.',
                        'why_it_matters' => 'يمنع نفاد الأصناف الأكثر مبيعاً ويحافظ على استمرار المبيعات.',
                        'action_hint' => 'تابع النواقص وأنشئ فاتورة شراء عند انخفاض الكمية.',
                        'target_selector' => 'dashboard-low-stock',
                        'placement' => 'top',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'header_help_center',
                        'step_order' => 5,
                        'title' => 'مركز المساعدة والجولات',
                        'description' => 'يمكنك إعادة تشغيل أي جولة تفاعلية أو تصفح الدليل المصور في أي وقت من هذا الزر.',
                        'why_it_matters' => 'يبقي الشرح متاحاً لك وللموظفين الجدد بضغطة زر في كل شاشة.',
                        'action_hint' => 'اضغط على زر «المساعدة والجولات» كلما أردت شرح الشاشة الحالية.',
                        'target_selector' => 'header-help-trigger',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_pos',
                'title' => 'جولة شاشة الكاشير (POS)',
                'description' => 'أتقن البيع السريع: مسح الباركود، إدارة السلة والخصم، تعليق الفاتورة، والتحصيل وطباعة الإيصال.',
                'route_pattern' => '/admin/pos',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => true,
                'target_roles' => ['admin', 'owner', 'manager', 'cashier', 'super_admin'],
                'required_action' => null,
                'sort_order' => 2,
                'steps' => [
                    [
                        'step_key' => 'pos_search_barcode',
                        'step_order' => 1,
                        'title' => 'البحث ومسح الباركود الفوري',
                        'description' => 'امسح الباركود مباشرة بقارئ الباركود أو اكتب جزءاً من اسم الصنف ثم اضغط Enter لإضافته للسلة فوراً.',
                        'why_it_matters' => 'يسرّع خدمة العملاء في أوقات الذروة ويمنع أخطاء اختيار الصنف.',
                        'action_hint' => 'جرّب كتابة اسم صنف أو مسح باركود لإضافته إلى السلة.',
                        'target_selector' => 'pos-search-input',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                    [
                        'step_key' => 'pos_products_grid',
                        'step_order' => 2,
                        'title' => 'شبكة الأصناف والتصنيفات',
                        'description' => 'استعرض الأصناف حسب التصنيف واضغط على أي صنف لإضافته للسلة مع دعم الوحدات المتعددة (حبة/كرتون).',
                        'why_it_matters' => 'مفيد للأصناف السريعة أو التي لا تحمل باركوداً مطبوعاً.',
                        'action_hint' => 'اختر تصنيفاً أو اضغط على بطاقة صنف لإضافته.',
                        'target_selector' => 'pos-products-grid',
                        'placement' => 'start',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'pos_cart_panel',
                        'step_order' => 3,
                        'title' => 'سلة البيع وتعديل الكميات والخصم',
                        'description' => 'عدّل الكميات، طبّق خصماً (حسب صلاحيتك)، أو اربط الفاتورة بعميل مسجل قبل التحصيل.',
                        'why_it_matters' => 'يحسب الضريبة والإجمالي الصافي بدقة وفق إعدادات متجرك.',
                        'action_hint' => 'تحقق من الأصناف والإجمالي في السلة قبل الدفع.',
                        'target_selector' => 'pos-cart-panel',
                        'placement' => 'end',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'pos_hold_invoice',
                        'step_order' => 4,
                        'title' => 'تعليق الفاتورة واستدعاؤها',
                        'description' => 'إذا تراجع العميل مؤقتاً لإحضار صنف إضافي، علّق الفاتورة وخدم العميل التالي ثم استعدها لاحقاً.',
                        'why_it_matters' => 'يمنع تكدس الطابور ويحفظ محتويات السلة دون إلغائها.',
                        'action_hint' => 'استخدم زر التعليق لحفظ السلة مؤقتاً عند الحاجة.',
                        'target_selector' => 'pos-hold-btn',
                        'placement' => 'top',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'pos_checkout_btn',
                        'step_order' => 5,
                        'title' => 'التحصيل والدفع وطباعة الإيصال',
                        'description' => 'افتح نافذة الدفع لاختيار طريقة السداد (نقدي، شبكة، مختلط، أو آجل) وإصدار الفاتورة وطباعة الإيصال الحراري.',
                        'why_it_matters' => 'يخصم المخزون تلقائياً ويُسجّل الحركة في وردية الكاشير النشطة.',
                        'action_hint' => 'اضغط على زر التحصيل عند جاهزية السلة لإتمام البيع.',
                        'target_selector' => 'pos-checkout-btn',
                        'placement' => 'top',
                        'is_interactive' => false,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_products',
                'title' => 'جولة إدارة الأصناف والمنتجات',
                'description' => 'البحث والتصفية، إضافة صنف جديد، الاستيراد السريع من الكتالوج المعتمد، والباركود والتصنيفات.',
                'route_pattern' => '/admin/products',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 3,
                'steps' => [
                    [
                        'step_key' => 'products_add_new',
                        'step_order' => 1,
                        'title' => 'إضافة صنف جديد',
                        'description' => 'أنشئ منتجاً ببياناته الكاملة: الاسم، الباركود، سعر الشراء والبيع، والوحدات المتعددة.',
                        'why_it_matters' => 'كل صنف يُضاف هنا يظهر فوراً في شاشة الكاشير والمخزون.',
                        'action_hint' => 'اضغط «إضافة صنف جديد» لإدخال منتجات متجرك.',
                        'target_selector' => 'products-add-btn',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'products_catalog_import',
                        'step_order' => 2,
                        'title' => 'الاستيراد من الكتالوج المعتمد',
                        'description' => 'وفّر وقت الإدخال واستورد أصنافاً جاهزة بالاسم والصورة والباركود من الكتالوج العام.',
                        'why_it_matters' => 'يجهّز مئات الأصناف خلال دقائق بدلاً من كتابتها يدوياً.',
                        'action_hint' => 'جرّب البحث في الكتالوج واستيراد الأصناف المطابقة لنشاطك.',
                        'target_selector' => 'products-catalog-import-btn',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                    [
                        'step_key' => 'products_subnav',
                        'step_order' => 3,
                        'title' => 'التصنيفات والباركود وتواريخ الصلاحية',
                        'description' => 'تنقّل بسرعة إلى إدارة التصنيفات، طباعة ملصقات الباركود، وحركة الأصناف وتواريخ الانتهاء.',
                        'why_it_matters' => 'ينظّم العرض في الكاشير ويساعدك على طباعة الباركود ومراقبة الصلاحيات.',
                        'action_hint' => 'رتّب تصنيفات متجرك لتسهيل البيع في الكاشير.',
                        'target_selector' => 'products-subnav',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'products_search_filters',
                        'step_order' => 4,
                        'title' => 'البحث والتصفية المتقدمة',
                        'description' => 'ابحث بالاسم أو الباركود أو العلامة التجارية، وصفِّ الأصناف حسب حالة المخزون (متوفر / منخفض / نافد).',
                        'why_it_matters' => 'يجعلك تصل لأي صنف وتكتشف الأصناف النافدة فوراً.',
                        'action_hint' => 'استخدم شريط البحث أو أزرار التصفية لمراجعة أصنافك.',
                        'target_selector' => 'products-search-bar',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_purchases',
                'title' => 'جولة المشتريات والموردين',
                'description' => 'تسجيل فواتير الشراء لزيادة المخزون، إدارة الموردين، ومتابعة سداد المستحقات.',
                'route_pattern' => '/admin/purchases',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 4,
                'steps' => [
                    [
                        'step_key' => 'purchases_new_invoice',
                        'step_order' => 1,
                        'title' => 'إنشاء فاتورة شراء جديدة',
                        'description' => 'سجّل مشترياتك من الموردين ليتم تحديث كميات المخزون ومتوسط التكلفة تلقائياً.',
                        'why_it_matters' => 'يضمن دقة حساب الأرباح وأرصدة المخازن دون تعديل يدوي.',
                        'action_hint' => 'اضغط «فاتورة شراء جديدة» عند استلام بضاعة من المورد.',
                        'target_selector' => 'purchases-new-btn',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'purchases_suppliers_links',
                        'step_order' => 2,
                        'title' => 'إدارة الموردين والمدفوعات والمرتجعات',
                        'description' => 'انتقل مباشرة لدليل الموردين، سداد الدفعات الآجلة، أو تسجيل مرتجعات المشتريات.',
                        'why_it_matters' => 'يحفظ حسابات الموردين منظّمة وواضحة لكل دفعة وفاتورة.',
                        'action_hint' => 'أضف مورديك الأساسيين لتسريع إدخال فواتير الشراء.',
                        'target_selector' => 'purchases-actions-bar',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'purchases_invoices_list',
                        'step_order' => 3,
                        'title' => 'سجل فواتير الشراء وحالات السداد',
                        'description' => 'ابحث برقم الفاتورة أو اسم المورد، وصفِّ الفواتير حسب حالة الدفع (مدفوعة، جزئية، آجلة) ومعاينتها وطباعتها.',
                        'why_it_matters' => 'يساعدك على متابعة الالتزامات المستحقة للموردين بدقة.',
                        'action_hint' => 'استخدم أزرار الحالة لمراجعة الفواتير الآجلة أولاً بأول.',
                        'target_selector' => 'purchases-search-filter',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_inventory',
                'title' => 'جولة المخازن والجرد',
                'description' => 'متابعة أرصدة المخازن والنواقص، تسوية الكميات والتحويلات، وتنفيذ الجرد الفعلي.',
                'route_pattern' => '/admin/inventory',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 5,
                'steps' => [
                    [
                        'step_key' => 'inventory_actions',
                        'step_order' => 1,
                        'title' => 'التسوية السريعة والجرد المخزني',
                        'description' => 'نفّذ تسوية مخزنية مباشرة (إضافة/صرف/تعديل) أو ابدأ جلسة جرد مخزني فعلي لمطابقة الأرصدة.',
                        'why_it_matters' => 'يكشف الفروقات والتوالف مبكراً ويحافظ على دقة المخزون.',
                        'action_hint' => 'استخدم زر الجرد الدوري لمطابقة الكميات الفعلية بالنظام.',
                        'target_selector' => 'inventory-actions',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'inventory_kpis',
                        'step_order' => 2,
                        'title' => 'ملخص أرصدة المخازن والنواقص',
                        'description' => 'يعرض عدد المخازن النشطة، إجمالي الكميات، الأصناف المنخفضة، وقيمة المخزون الحالية.',
                        'why_it_matters' => 'يمنحك نظرة مالية وتشغيلية سريعة على رأس المال المخزّن.',
                        'action_hint' => 'راقب مؤشر النواقص لتجنب توقف بيع الأصناف الأساسية.',
                        'target_selector' => 'inventory-kpis',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'inventory_table',
                        'step_order' => 3,
                        'title' => 'جدول أرصدة الأصناف والتنبيهات',
                        'description' => 'راجع رصيد كل صنف وتابع الحركات المخزنية والتنقل بين المستودعات.',
                        'why_it_matters' => 'يساعدك على اتخاذ قرارات التحويل وإعادة التوريد بثقة.',
                        'action_hint' => 'اختر أي صنف لمتابعة رصيده أو تعديله عند الحاجة.',
                        'target_selector' => 'inventory-table',
                        'placement' => 'top',
                        'is_interactive' => false,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_treasury',
                'title' => 'جولة الخزينة والسيولة',
                'description' => 'متابعة أرصدة الخزائن والسيولة، كشف الحركة، التحويلات بين الخزائن، وسندات القبض والصرف.',
                'route_pattern' => '/admin/treasury',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 6,
                'steps' => [
                    [
                        'step_key' => 'treasury_tabs',
                        'step_order' => 1,
                        'title' => 'أقسام الخزينة الرئيسية',
                        'description' => 'تنقّل بين قائمة الخزائن والأرصدة، سجل الحركات المالية، التحويلات الداخلية، وسندات الصرف والقبض.',
                        'why_it_matters' => 'يوحّد كل التدفقات النقدية داخل شاشة مالية واحدة.',
                        'action_hint' => 'اضغط على تبويب «سجل الحركات» لمراجعة كل داخل وخارج.',
                        'target_selector' => 'treasury-tabs',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                    [
                        'step_key' => 'treasury_new_safe',
                        'step_order' => 2,
                        'title' => 'إضافة خزينة أو حساب بنكي',
                        'description' => 'أنشئ خزائن منفصلة (درج كاشير، خزينة رئيسية، حساب بنكي، محفظة إلكترونية) لمتابعة كل رصيد على حدة.',
                        'why_it_matters' => 'يمنع تداخل النقدية مع مدفوعات الشبكة والتحويلات.',
                        'action_hint' => 'أضف حسابات الدفع الفعلية في متجرك لتتبع السيولة بدقة.',
                        'target_selector' => 'treasury-new-safe-btn',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_shift_closing',
                'title' => 'جولة إغلاق الوردية (Z-Report)',
                'description' => 'العدّ الأعمى للفئات النقدية، تسوية درج الكاشير، ترحيل العهدة للخزينة، وطباعة تقرير Z-Report.',
                'route_pattern' => '/admin/treasury/shift-closing',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 7,
                'steps' => [
                    [
                        'step_key' => 'shift_denominations',
                        'step_order' => 1,
                        'title' => 'العدّ الأعمى للفئات النقدية',
                        'description' => 'أدخل عدد الأوراق والعملات المعدنية الموجودة فعلياً في الدرج ليحسب النظام الإجمالي تلقائياً.',
                        'why_it_matters' => 'يكشف أي عجز أو زيادة نقدية بدقة وشفافية كاملة.',
                        'action_hint' => 'عدّ النقدية الفعلية في الدرج وأدخل عدد كل فئة هنا.',
                        'target_selector' => 'shift-denominations-card',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                    [
                        'step_key' => 'shift_settlement_form',
                        'step_order' => 2,
                        'title' => 'تسوية الدرج والترحيل للخزينة',
                        'description' => 'حدد درج الوردية والخزينة المستلمة والإجراء المالي عند وجود فرق، ثم اعتمد الإغلاق.',
                        'why_it_matters' => 'يغلق الوردية محاسبياً ويرحّل المبلغ للخزينة تلقائياً.',
                        'action_hint' => 'راجع الملاحظات ثم اضغط اعتماد إغلاق الوردية.',
                        'target_selector' => 'shift-settlement-card',
                        'placement' => 'top',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'shift_print_zreport',
                        'step_order' => 3,
                        'title' => 'طباعة تقرير الإغلاق (Z-Report)',
                        'description' => 'اطبع نسخة رسمية من تقرير إغلاق الوردية للاحتفاظ بها أو تسليمها للإدارة.',
                        'why_it_matters' => 'يوثّق إجمالي المبيعات والنقدي والشبكة والفروقات لكل وردية.',
                        'action_hint' => 'اضغط طباعة بعد إتمام العدّ والإغلاق.',
                        'target_selector' => 'shift-print-btn',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_sales',
                'title' => 'جولة سجل المبيعات والمرتجعات',
                'description' => 'استعراض الفواتير، البحث والطباعة، الفواتير المعلّقة، وإدارة المرتجعات وفاحص الأسعار.',
                'route_pattern' => '/admin/sales',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'cashier', 'super_admin'],
                'required_action' => null,
                'sort_order' => 8,
                'steps' => [
                    [
                        'step_key' => 'sales_quick_nav',
                        'step_order' => 1,
                        'title' => 'بوابات المبيعات والمرتجعات',
                        'description' => 'انتقل مباشرة إلى فواتير الوردية، الفواتير المعلّقة، مرتجعات المبيعات، أو فاحص الأسعار.',
                        'why_it_matters' => 'يجمع كل عمليات ما بعد البيع في شريط وصول سريع.',
                        'action_hint' => 'افتح «المرتجعات» عند رغبة عميل في استبدال أو استرجاع صنف.',
                        'target_selector' => 'sales-quick-nav',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'sales_search_export',
                        'step_order' => 2,
                        'title' => 'البحث عن فاتورة والطباعة والتصدير',
                        'description' => 'ابحث برقم الفاتورة أو اسم العميل أو هاتفه، ويمكنك طباعة السجل أو تصديره لملف CSV.',
                        'why_it_matters' => 'يصل بك لأي فاتورة قديمة خلال ثوانٍ لإعادة طباعتها أو مراجعتها.',
                        'action_hint' => 'جرّب البحث برقم فاتورة أو اسم عميل.',
                        'target_selector' => 'sales-search-bar',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_customers',
                'title' => 'جولة العملاء والآجل',
                'description' => 'إضافة العملاء، متابعة أرصدة الآجل وكشوف الحساب، وتحصيل الدفعات.',
                'route_pattern' => '/admin/customers',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 9,
                'steps' => [
                    [
                        'step_key' => 'customers_add_btn',
                        'step_order' => 1,
                        'title' => 'إضافة عميل جديد والدفعات الشهرية',
                        'description' => 'سجّل بيانات العميل وحد الائتمان المسموح له، أو انتقل لشاشة الدفعات والتحصيلات الشهرية.',
                        'why_it_matters' => 'يمكّنك من البيع الآجل الآمن ومتابعة نقاط الولاء.',
                        'action_hint' => 'اضغط «عميل جديد» لتسجيل عملائك الدائمين.',
                        'target_selector' => 'customers-actions',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'customers_search',
                        'step_order' => 2,
                        'title' => 'البحث في العملاء وكشوف الحساب',
                        'description' => 'ابحث بالاسم أو الهاتف أو الكود لمتابعة رصيد الآجل وتنفيذ التحصيل المباشر من الجدول.',
                        'why_it_matters' => 'يُبقي التحصيلات والمديونيات تحت السيطرة في كل لحظة.',
                        'action_hint' => 'استخدم البحث للوصول السريع لملف أي عميل أو تحصيل دفعة.',
                        'target_selector' => 'customers-search-bar',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_reports',
                'title' => 'جولة التقارير والأرباح (P&L)',
                'description' => 'تحديد الفترة الزمنية، استعراض تقرير الأرباح والخسائر، وتحليلات المبيعات والمخزون والخزينة.',
                'route_pattern' => '/admin/reports',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 10,
                'steps' => [
                    [
                        'step_key' => 'reports_tabs',
                        'step_order' => 1,
                        'title' => 'أنواع التقارير والتحليلات',
                        'description' => 'بدّل بين تقرير الأرباح والخسائر (P&L)، المبيعات، المشتريات، المخزون، الخزينة، والعملاء والموردين.',
                        'why_it_matters' => 'يعرض لك الربح الصافي الحقيقي وليس إجمالي المبيعات فقط.',
                        'action_hint' => 'اختر تبويب «الأرباح والخسائر» لمراجعة صافي أرباح المتجر.',
                        'target_selector' => 'reports-tabs',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                    [
                        'step_key' => 'reports_date_filter',
                        'step_order' => 2,
                        'title' => 'اختيار الفترة الزمنية والتصدير',
                        'description' => 'حدد نطاق التاريخ (اليوم، الأسبوع، الشهر، أو فترة مخصصة) مع إمكانية الطباعة والتصدير.',
                        'why_it_matters' => 'يساعدك على مقارنة الأداء بين الفترات والمواسم بدقة.',
                        'action_hint' => 'اختر الفترة المطلوبة لتحديث جميع الرسوم والأرقام فوراً.',
                        'target_selector' => 'reports-date-filter',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_nova',
                'title' => 'جولة مساعد صقر الذكي (AI)',
                'description' => 'طرح الأسئلة بالعربية عن مبيعاتك ومخزونك، الأوامر الصوتية، وتنبيهات إعادة الطلب التنبؤية.',
                'route_pattern' => '/admin/nova',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 11,
                'steps' => [
                    [
                        'step_key' => 'nova_tabs',
                        'step_order' => 1,
                        'title' => 'قدرات مساعد صقر الذكي',
                        'description' => 'تنقّل بين المحادثة الذكية، الأوامر الصوتية للكاشير، وقراءة الفواتير، والتوريد التنبؤي.',
                        'why_it_matters' => 'يحوّل بيانات متجرك إلى إجابات وتوصيات فورية باللغة العربية.',
                        'action_hint' => 'استكشف تبويب «التوريد التنبؤي» لمعرفة الأصناف المقترح شراؤها.',
                        'target_selector' => 'nova-tabs',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                    [
                        'step_key' => 'nova_chat_input',
                        'step_order' => 2,
                        'title' => 'اسأل صقر بلغتك الطبيعية',
                        'description' => 'اكتب سؤالك مباشرة مثل: «ما هي مبيعات اليوم؟» أو «ما هي الأصناف الأكثر ربحاً هذا الأسبوع؟».',
                        'why_it_matters' => 'يوفر عليك البحث بين الجداول والتقارير للحصول على معلومة سريعة.',
                        'action_hint' => 'جرّب أحد الأسئلة المقترحة أو اكتب سؤالك واضغط إرسال.',
                        'target_selector' => 'nova-chat-input',
                        'placement' => 'top',
                        'is_interactive' => true,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_settings',
                'title' => 'جولة إعدادات المتجر والصلاحيات',
                'description' => 'ضبط هوية المتجر والضريبة والعملة، الطابعة الحرارية، وإدارة الأدوار وصلاحيات الموظفين.',
                'route_pattern' => '/admin/settings',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 12,
                'steps' => [
                    [
                        'step_key' => 'settings_store_identity',
                        'step_order' => 1,
                        'title' => 'هوية المتجر وبيانات الفاتورة',
                        'description' => 'عدّل اسم المتجر، الرقم الضريبي، السجل التجاري، العنوان، ورقم الهاتف الظاهرة على الفواتير.',
                        'why_it_matters' => 'يضمن ظهور بيانات رسمية صحيحة على جميع الإيصالات.',
                        'action_hint' => 'أكمل بياناتك الضريبية والعنوان ثم احفظ التغييرات.',
                        'target_selector' => 'settings-identity-section',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'settings_tax_currency',
                        'step_order' => 2,
                        'title' => 'العملة وضريبة القيمة المضافة',
                        'description' => 'تحكّم في عملة المتجر ونسبة الضريبة وطريقة احتسابها (شامل أو غير شامل) لتنعكس على كل الشاشات.',
                        'why_it_matters' => 'تضمن توافق الفواتير مع الأنظمة الضريبية في بلدك.',
                        'action_hint' => 'راجع النسبة ونمط الضريبة قبل بدء البيع الرسمي.',
                        'target_selector' => 'settings-tax-section',
                        'placement' => 'top',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'settings_save_btn',
                        'step_order' => 3,
                        'title' => 'حفظ الإعدادات وتطبيقها فوراً',
                        'description' => 'اضغط حفظ لتطبيق أي تعديل على الفواتير وشاشة الكاشير ومساعد صقر الذكي.',
                        'why_it_matters' => 'يحدّث إعدادات المتجر عبر جميع الأجهزة المتصلة فوراً.',
                        'action_hint' => 'لا تنسَ الضغط على زر الحفظ بعد تعديل أي خيار.',
                        'target_selector' => 'settings-save-btn',
                        'placement' => 'top',
                        'is_interactive' => false,
                    ],
                ],
            ],
            [
                'tour_key' => 'admin_delivery',
                'title' => 'جولة إدارة التوصيل وتوجيه المناديب',
                'description' => 'إسناد طلبات التوصيل للمناديب، متابعة الحالات (Kanban/جدول)، وتسوية تحصيلات النقدية.',
                'route_pattern' => '/admin/delivery',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => false,
                'target_roles' => ['admin', 'owner', 'manager', 'super_admin'],
                'required_action' => null,
                'sort_order' => 13,
                'steps' => [
                    [
                        'step_key' => 'delivery_header_actions',
                        'step_order' => 1,
                        'title' => 'التوجيه والتسوية السريعة',
                        'description' => 'أنشئ/حدّث طلبات التوصيل أو افتح نافذة تسوية عهدة المناديب لاستلام المبالغ المحصّلة (COD).',
                        'why_it_matters' => 'يضبط المبالغ النقدية عند المناديب ويرحّلها للخزينة بدقة.',
                        'action_hint' => 'استخدم زر التسوية بنهاية اليوم لمطابقة تحصيلات كل مندوب.',
                        'target_selector' => 'delivery-header-actions',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'delivery_filters_view',
                        'step_order' => 2,
                        'title' => 'البحث والتبديل بين لوحة الحالات والجدول',
                        'description' => 'ابحث برقم الطلب أو العميل وبدّل بين عرض المراحل (Kanban) وعرض الجدول التفصيلي.',
                        'why_it_matters' => 'يمنحك متابعة لحظية لكل طلب من التجهيز حتى التسليم.',
                        'action_hint' => 'اختر العرض الأنسب لمتابعة الطلبات الجارية.',
                        'target_selector' => 'delivery-filters-bar',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                ],
            ],
            [
                'tour_key' => 'delivery_driver',
                'title' => 'جولة بوابة كابتن التوصيل',
                'description' => 'استعراض الطلبات المسندة، بدء التوصيل بضغطة واحدة، وتأكيد التسليم وتحصيل النقدية.',
                'route_pattern' => '/delivery/driver',
                'version' => 1,
                'is_active' => true,
                'auto_launch' => true,
                'target_roles' => ['admin', 'owner', 'manager', 'driver', 'courier', 'cashier', 'super_admin'],
                'required_action' => null,
                'sort_order' => 14,
                'steps' => [
                    [
                        'step_key' => 'driver_header',
                        'step_order' => 1,
                        'title' => 'شريط الكابتن وتحديث الطلبات',
                        'description' => 'يعرض اسم المندوب النشط مع زر التحديث الفوري لجلب أحدث الطلبات المسندة إليك.',
                        'why_it_matters' => 'يضمن استلامك لكل طلب جديد فور إسناده من المتجر.',
                        'action_hint' => 'اضغط زر التحديث عند الانتهاء من كل توصيلة.',
                        'target_selector' => 'driver-header',
                        'placement' => 'bottom',
                        'is_interactive' => false,
                    ],
                    [
                        'step_key' => 'driver_tabs',
                        'step_order' => 2,
                        'title' => 'الطلبات الجارية والمكتملة',
                        'description' => 'بدّل بين مهام التوصيل الجارية حالياً وسجل الطلبات التي أتممت تسليمها اليوم.',
                        'why_it_matters' => 'يبقي تركيزك على الطلبات المتبقية مع مراجعة سريعة لتحصيلاتك.',
                        'action_hint' => 'افتح كل طلب جاري لتحديث حالته إلى «في الطريق» ثم «تم التسليم».',
                        'target_selector' => 'driver-tabs',
                        'placement' => 'bottom',
                        'is_interactive' => true,
                    ],
                ],
            ],
        ];
    }

    /**
     * Canonical public web path for a pre-generated ElevenLabs MP3 clip.
     */
    public static function defaultAudioUrl(string $tourKey, string $stepKey): string
    {
        return "/audio/tours/{$tourKey}/{$stepKey}.mp3";
    }

    /**
     * Build natural Arabic spoken narration text for a guided tour step.
     *
     * @param array<string, mixed> $step
     */
    public static function buildSpokenScript(array $step): string
    {
        $parts = [
            trim((string) ($step['title'] ?? '')),
            trim((string) ($step['description'] ?? '')),
        ];

        $actionHint = trim((string) ($step['action_hint'] ?? ''));
        if ($actionHint !== '') {
            $parts[] = $actionHint;
        }

        $text = implode('. ', array_filter($parts, static fn (string $p): bool => $p !== ''));

        $replacements = [
            '(Ctrl+K)' => 'باختصار كنترول كي',
            'Ctrl+K' => 'كنترول كي',
            '(POS)' => 'نقطة البيع',
            'POS' => 'نقطة البيع',
            '(Z-Report)' => 'تقرير الإغلاق اليومي',
            'Z-Report' => 'تقرير الإغلاق اليومي',
            '(P&L)' => 'الأرباح والخسائر',
            'P&L' => 'الأرباح والخسائر',
            '(Nova AI)' => 'صقر الذكي',
            'Nova AI' => 'صقر الذكي',
            '(COD)' => 'الدفع عند الاستلام',
            'COD' => 'الدفع عند الاستلام',
            '(Kanban/جدول)' => 'لوحة المراحل أو الجدول',
            '(Kanban)' => 'لوحة المراحل',
            'Kanban' => 'لوحة المراحل',
            'CSV' => 'سي إس في',
            'Enter' => 'إنتر',
            '«' => '',
            '»' => '',
            '..' => '.',
        ];

        $text = str_replace(array_keys($replacements), array_values($replacements), $text);
        $text = (string) preg_replace('/\s+/', ' ', $text);

        return trim($text);
    }

    /**
     * Seed default guided tours idempotently without overwriting existing SuperAdmin edits.
     */
    public static function seed(bool $overwriteExisting = false): int
    {
        if (! Schema::hasTable('guided_tours') || ! Schema::hasTable('guided_tour_steps')) {
            return 0;
        }

        $hasAudioColumn = Schema::hasColumn('guided_tour_steps', 'audio_url');
        $seeded = 0;

        DB::transaction(function () use ($overwriteExisting, $hasAudioColumn, &$seeded): void {
            foreach (self::definitions() as $def) {
                $steps = $def['steps'];
                unset($def['steps']);

                $existing = GuidedTour::where('tour_key', $def['tour_key'])->first();

                if ($existing && ! $overwriteExisting) {
                    if ($hasAudioColumn) {
                        foreach ($steps as $step) {
                            GuidedTourStep::query()
                                ->where('guided_tour_id', $existing->id)
                                ->where('step_key', $step['step_key'])
                                ->whereNull('audio_url')
                                ->update([
                                    'audio_url' => $step['audio_url'] ?? self::defaultAudioUrl($def['tour_key'], $step['step_key']),
                                ]);
                        }
                    }

                    continue;
                }

                $tour = $existing
                    ? tap($existing)->update($def)
                    : GuidedTour::create($def);

                if ($overwriteExisting) {
                    $tour->steps()->delete();
                }

                foreach ($steps as $step) {
                    $attributes = [
                        'step_order' => $step['step_order'],
                        'title' => $step['title'],
                        'description' => $step['description'],
                        'why_it_matters' => $step['why_it_matters'] ?? null,
                        'action_hint' => $step['action_hint'] ?? null,
                        'target_selector' => $step['target_selector'],
                        'placement' => $step['placement'] ?? 'auto',
                        'is_interactive' => (bool) ($step['is_interactive'] ?? false),
                        'required_action' => $step['required_action'] ?? null,
                        'mobile_container_hint' => $step['mobile_container_hint'] ?? null,
                    ];

                    if ($hasAudioColumn) {
                        $attributes['audio_url'] = $step['audio_url']
                            ?? self::defaultAudioUrl($def['tour_key'], $step['step_key']);
                    }

                    GuidedTourStep::updateOrCreate(
                        [
                            'guided_tour_id' => $tour->id,
                            'step_key' => $step['step_key'],
                        ],
                        $attributes
                    );
                }

                $seeded++;
            }
        });

        return $seeded;
    }

    /**
     * Backfill canonical MP3 audio URLs for any existing built-in tour steps whose audio_url is empty/null.
     * Safe & idempotent: never touches custom tours or steps that already have an audio_url.
     */
    public static function backfillMissingAudioUrls(): int
    {
        if (
            ! Schema::hasTable('guided_tours')
            || ! Schema::hasTable('guided_tour_steps')
            || ! Schema::hasColumn('guided_tour_steps', 'audio_url')
        ) {
            return 0;
        }

        $updated = 0;

        foreach (self::definitions() as $def) {
            $tourId = GuidedTour::query()
                ->where('tour_key', $def['tour_key'])
                ->value('id');

            if (! $tourId) {
                continue;
            }

            foreach ($def['steps'] as $step) {
                $audioUrl = $step['audio_url'] ?? self::defaultAudioUrl($def['tour_key'], $step['step_key']);
                $affected = GuidedTourStep::query()
                    ->where('guided_tour_id', $tourId)
                    ->where('step_key', $step['step_key'])
                    ->where(function ($q): void {
                        $q->whereNull('audio_url')->orWhere('audio_url', '');
                    })
                    ->update(['audio_url' => $audioUrl]);

                $updated += $affected;
            }
        }

        return $updated;
    }

    /**
     * Ensure default tours exist when table is empty, and backfill built-in audio URLs
     * for installations upgraded from versions seeded before audio_url was added.
     */
    public static function ensureSeeded(): void
    {
        if (! Schema::hasTable('guided_tours')) {
            return;
        }

        if (GuidedTour::query()->count() === 0) {
            self::seed(false);

            return;
        }

        if (
            Schema::hasTable('guided_tour_steps')
            && Schema::hasColumn('guided_tour_steps', 'audio_url')
            && GuidedTourStep::query()
                ->whereNotNull('audio_url')
                ->where('audio_url', '!=', '')
                ->doesntExist()
        ) {
            self::backfillMissingAudioUrls();
        }
    }
}
