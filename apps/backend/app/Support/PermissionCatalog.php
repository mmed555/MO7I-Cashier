<?php

declare(strict_types=1);

namespace App\Support;

final class PermissionCatalog
{
    /**
     * Canonical list of action definitions with metadata (single source of truth).
     *
     * @var array<int, array<string, mixed>>
     */
    public const DEFINITIONS = [
        [
            'code' => 'void_item_after_print',
            'name_ar' => 'إلغاء صنف بعد الطباعة',
            'name_en' => 'Void Line Item After Print',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'إلغاء بند أو صنف من الفاتورة بعد إرسالها للطباعة أو تجهيزها',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'reprint_receipt',
            'name_ar' => 'إعادة طباعة إيصال بيع',
            'name_en' => 'Reprint Receipt',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'إعادة طباعة نسخة طبق الأصل من فاتورة مبيعات سابقة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'open_cash_drawer_manual',
            'name_ar' => 'فتح درج النقدية يدوياً',
            'name_en' => 'Open Cash Drawer Manually',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'فتح درج النقود دون تسجيل عملية بيع نقدية',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'apply_custom_discount',
            'name_ar' => 'تطبيق خصم يدوي مخصص',
            'name_en' => 'Apply Custom Discount',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'تطبيق نسبة أو مبلغ خصم يدوي استثنائي على الفاتورة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'view_cost_price',
            'name_ar' => 'معاينة سعر التكلفة والأرباح',
            'name_en' => 'View Cost Price and Margins',
            'category' => 'inventory',
            'category_ar' => 'المخزون والتسعير',
            'description' => 'إظهار أسعار الشراء وهوامش ربح المنتجات في الشاشات ونقاط البيع',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'edit_completed_invoice',
            'name_ar' => 'تعديل فاتورة مكتملة ومغلقة',
            'name_en' => 'Edit Completed Invoice',
            'category' => 'sales',
            'category_ar' => 'المبيعات والفواتير',
            'description' => 'تعديل أصناف أو مبالغ فاتورة مبيعات تم إغلاقها وترحيلها',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'override_credit_limit',
            'name_ar' => 'تجاوز الحد الائتماني للعميل',
            'name_en' => 'Override Customer Credit Limit',
            'category' => 'customers',
            'category_ar' => 'العملاء وحسابات الآجل',
            'description' => 'إتمام عملية بيع بالآجل لعميل تخطى الحد الأقصى للمديونية المسموحة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'delete_transaction',
            'name_ar' => 'حذف حركة مالية أو معاملة',
            'name_en' => 'Delete Transaction',
            'category' => 'treasury',
            'category_ar' => 'الخزينة والمالية',
            'description' => 'حذف قيد أو سند قبض/صرف مالي من سجلات الخزينة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'change_sale_price',
            'name_ar' => 'تغيير سعر بيع الصنف',
            'name_en' => 'Change Unit Sale Price',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'تعديل السعر الافتراضي المحدد للمنتج أثناء جلسة البيع',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor'],
        ],
        [
            'code' => 'void_invoice',
            'name_ar' => 'إلغاء فاتورة مبيعات بالكامل',
            'name_en' => 'Void Entire Sales Invoice',
            'category' => 'sales',
            'category_ar' => 'المبيعات والفواتير',
            'description' => 'إلغاء فاتورة مبيعات نشطة ورد الكميات للمخزن',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor'],
        ],
        [
            'code' => 'inventory_create_transfer',
            'name_ar' => 'إنشاء طلب تحويل مخزني',
            'name_en' => 'Create Stock Transfer',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'إنشاء طلبات تحويل الأصناف بين المستودعات والفروع دون صلاحية الاعتماد المالي',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'inventory_approve_transfer',
            'name_ar' => 'اعتماد واستلام ورفض التحويلات المخزنية',
            'name_en' => 'Approve/Receive/Reject Stock Transfer',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'الموافقة النهائية على أذون التحويل وترحيل الأرصدة بين المستودعات أو رفضها',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'inventory_create_audit',
            'name_ar' => 'بدء جلسة جرد وتحديث العدّ',
            'name_en' => 'Create & Count Stock Audit',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'إنشاء جلسات الجرد الفعلي وإدخال أو مسح الكميات المعدودة ميدانياً',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'inventory_approve_audit',
            'name_ar' => 'اعتماد وتسوية الجرد مالياً',
            'name_en' => 'Approve & Reconcile Stock Audit',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'اعتماد الفروقات وتعديل أرصدة المخزن وترحيل القيود المحاسبية للجرد',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'inventory_zero_audit',
            'name_ar' => 'تصفير الأصناف غير المجرودة أثناء الجرد',
            'name_en' => 'Zero Uncounted Audit Items',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'السماح بتصفير أرصدة الأصناف التي لم يتم عدّها عند إغلاق جلسة الجرد',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'inventory_record_waste',
            'name_ar' => 'تسجيل واعتماد وعكس الهالك والتالف',
            'name_en' => 'Record/Approve/Reverse Waste',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'إنشاء سندات الهالك أو اعتمادها وخصمها من المخزون أو عكسها',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'inventory_manage_batches',
            'name_ar' => 'إدارة الدُفعات وتواريخ الصلاحية والجرد الدوري',
            'name_en' => 'Manage Batches & Cycle Counts',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'إضافة وتعديل دفعات التشغيل وتواريخ الصلاحية وجداول الجرد الدوري ABC',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'hr_manage_employees',
            'name_ar' => 'إدارة الموظفين والملفات الوظيفية',
            'name_en' => 'Manage Employees',
            'category' => 'hr',
            'category_ar' => 'الموارد البشرية والرواتب',
            'description' => 'إضافة وتعديل وحذف الموظفين وتعيين الأدوار وربط حسابات الدخول',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'hr_manage_attendance',
            'name_ar' => 'إدارة الحضور والانصراف والتعديلات اليدوية',
            'name_en' => 'Manage Attendance Logs',
            'category' => 'hr',
            'category_ar' => 'الموارد البشرية والرواتب',
            'description' => 'تسجيل الحضور والانصراف والتعديلات اليدوية ومراجعة ساعات التأخير والإضافي',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'hr_manage_advances',
            'name_ar' => 'إدارة واعتماد وصرف السلف المالية',
            'name_en' => 'Manage & Disburse Advances',
            'category' => 'hr',
            'category_ar' => 'الموارد البشرية والرواتب',
            'description' => 'الموافقة على طلبات السلف وصرفها من الخزينة ورفض الطلبات',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'hr_manage_payroll',
            'name_ar' => 'توليد واعتماد وصرف مسير الرواتب',
            'name_en' => 'Manage & Pay Payroll',
            'category' => 'hr',
            'category_ar' => 'الموارد البشرية والرواتب',
            'description' => 'توليد الرواتب الشهرية وتعديل البدلات والخصومات واعتماد وصرف الصافي من الخزينة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'reports_view_financial',
            'name_ar' => 'عرض التقارير المالية والأرباح والضرائب',
            'name_en' => 'View Financial Reports',
            'category' => 'reports',
            'category_ar' => 'التقارير والتحليلات',
            'description' => 'الاطلاع على تقارير المبيعات والأرباح والخسائر والميزانية والإقرارات الضريبية',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'settings_manage_roles',
            'name_ar' => 'إدارة الأدوار ومصفوفة الصلاحيات',
            'name_en' => 'Manage Roles & Permissions',
            'category' => 'settings',
            'category_ar' => 'الإعدادات والأمان',
            'description' => 'إنشاء وتعديل الأدوار وضبط صلاحيات الإجراءات ومراجعة تنبيهات الاحتيال',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'storefront.themes',
            'name_ar' => 'إدارة ثيمات ومظهر المتجر الإلكتروني',
            'name_en' => 'Manage Storefront Themes',
            'category' => 'storefront',
            'category_ar' => 'المتجر الإلكتروني',
            'description' => 'تعديل تصميم وقوالب المتجر الإلكتروني والألوان والهوية البصرية',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'sales_create_invoice',
            'name_ar' => 'إنشاء فاتورة مبيعات إدارية',
            'name_en' => 'Create Back-Office Sales Invoice',
            'category' => 'sales',
            'category_ar' => 'المبيعات والفواتير',
            'description' => 'إنشاء فواتير مبيعات جديدة من شاشة الإدارة خارج جلسة الكاشير السريع',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'sales_process_return',
            'name_ar' => 'تسجيل مرتجع مبيعات',
            'name_en' => 'Process Sales Return',
            'category' => 'sales',
            'category_ar' => 'المبيعات والفواتير',
            'description' => 'إنشاء فواتير مرتجع مبيعات ورد الكميات للمخزون',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية', 'Cashier', 'كاشير مبيعات'],
        ],
        [
            'code' => 'customers_manage',
            'name_ar' => 'إدارة العملاء وحذف الحسابات وصرف الأرصدة',
            'name_en' => 'Manage Customers',
            'category' => 'customers',
            'category_ar' => 'العملاء وحسابات الآجل',
            'description' => 'حذف العملاء وصرف الأرصدة الدائنة وتأجيل السداد وعرض تحليلات العملاء والمدفوعات الشهرية',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'treasury_manage',
            'name_ar' => 'إدارة الخزائن والسندات والتحويلات المالية',
            'name_en' => 'Manage Treasury & Safes',
            'category' => 'treasury',
            'category_ar' => 'الخزينة والمالية',
            'description' => 'إنشاء وتعديل الخزائن وإدارة السندات والتحويلات والمصروفات وسجلات فتح الدرج وطلبات الفكة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'accounting_view',
            'name_ar' => 'عرض شجرة الحسابات والقيود والقوائم المالية',
            'name_en' => 'View Accounting & Financial Statements',
            'category' => 'accounting',
            'category_ar' => 'المحاسبة العامة',
            'description' => 'الاطلاع على دليل الحسابات ودفتر اليومية وميزان المراجعة والميزانية وقائمة الدخل والزكاة',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'accounting_post',
            'name_ar' => 'إنشاء وترحيل القيود وإقفال الفترات المالية',
            'name_en' => 'Post Accounting Entries & Lock Periods',
            'category' => 'accounting',
            'category_ar' => 'المحاسبة العامة',
            'description' => 'إنشاء وتعديل وحذف الحسابات وترحيل القيود اليومية والزكاة وإغلاق السنوات المالية',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'purchases_manage',
            'name_ar' => 'إدارة المشتريات والموردين والدفعات',
            'name_en' => 'Manage Purchases & Suppliers',
            'category' => 'purchases',
            'category_ar' => 'المشتريات والموردين',
            'description' => 'إدارة دليل الموردين وفواتير الشراء ومرتجعات الموردين وسندات صرف الموردين',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'settings_general',
            'name_ar' => 'إدارة إعدادات المتجر والفوترة وقوالب الفواتير',
            'name_en' => 'Manage General Store Settings',
            'category' => 'settings',
            'category_ar' => 'الإعدادات والأمان',
            'description' => 'تعديل إعدادات المتجر وباقة الاشتراك وإكمال التهيئة وإدارة قوالب الفواتير والطباعة',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'delivery_manage',
            'name_ar' => 'إدارة التوصيل والمناديب والتسويات',
            'name_en' => 'Manage Delivery & Couriers',
            'category' => 'delivery',
            'category_ar' => 'التوصيل والمناديب',
            'description' => 'إدارة المناديب وتوجيه طلبات التوصيل وتسوية عهد النقدية والخزائن',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'marketing_manage',
            'name_ar' => 'إدارة العروض والكوبونات والولاء وعروض الأسعار',
            'name_en' => 'Manage Promotions, Coupons & Loyalty',
            'category' => 'marketing',
            'category_ar' => 'العروض والتسويق',
            'description' => 'إنشاء وتعديل العروض الترويجية والكوبونات وتعديل نقاط الولاء وإدارة عروض الأسعار',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'maintenance_manage',
            'name_ar' => 'إدارة تذاكر الصيانة والضمانات',
            'name_en' => 'Manage Maintenance & Warranties',
            'category' => 'maintenance',
            'category_ar' => 'الصيانة والضمان',
            'description' => 'إدارة تذاكر الإصلاح وقطع الغيار وسياسات وشهادات الضمان والمطالبات',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'kds_manage',
            'name_ar' => 'تشغيل وإدارة شاشة المطبخ (KDS)',
            'name_en' => 'Operate Kitchen Display System',
            'category' => 'operations',
            'category_ar' => 'التشغيل والمطبخ',
            'description' => 'عرض وإدارة طلبات شاشة المطبخ وتحديث حالة الأصناف والطلبات',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية', 'Cashier', 'كاشير مبيعات'],
        ],
        [
            'code' => 'digital_services_manage',
            'name_ar' => 'إدارة المحافظ الرقمية وخدمات الشحن',
            'name_en' => 'Manage Digital Wallets & Services',
            'category' => 'operations',
            'category_ar' => 'الخدمات الرقمية',
            'description' => 'إضافة وتعديل المحافظ الرقمية وشحنها وتحويل أرصدتها وإدارة خدمات الشحن والمدفوعات',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
    ];

    /**
     * Real middleware enforcement status per action code.
     *
     * @var array<string, string>
     */
    public const ENFORCEMENT_MAP = [
        'void_item_after_print' => 'enforced',
        'reprint_receipt' => 'enforced',
        'open_cash_drawer_manual' => 'enforced',
        'apply_custom_discount' => 'enforced',
        'view_cost_price' => 'enforced',
        'edit_completed_invoice' => 'enforced',
        'override_credit_limit' => 'enforced',
        'delete_transaction' => 'enforced',
        'change_sale_price' => 'partial',
        'void_invoice' => 'partial',
        'inventory_create_transfer' => 'enforced',
        'inventory_approve_transfer' => 'enforced',
        'inventory_create_audit' => 'enforced',
        'inventory_approve_audit' => 'enforced',
        'inventory_zero_audit' => 'enforced',
        'inventory_record_waste' => 'enforced',
        'inventory_manage_batches' => 'enforced',
        'hr_manage_employees' => 'enforced',
        'hr_manage_attendance' => 'enforced',
        'hr_manage_advances' => 'enforced',
        'hr_manage_payroll' => 'enforced',
        'reports_view_financial' => 'enforced',
        'settings_manage_roles' => 'enforced',
        'storefront.themes' => 'enforced',
        'sales_create_invoice' => 'partial',
        'sales_process_return' => 'enforced',
        'customers_manage' => 'enforced',
        'treasury_manage' => 'enforced',
        'accounting_view' => 'enforced',
        'accounting_post' => 'enforced',
        'purchases_manage' => 'enforced',
        'settings_general' => 'enforced',
        'delivery_manage' => 'enforced',
        'marketing_manage' => 'enforced',
        'maintenance_manage' => 'enforced',
        'kds_manage' => 'enforced',
        'digital_services_manage' => 'enforced',
    ];

    /**
     * @return array<string, string>
     */
    public static function arabicNames(): array
    {
        $names = [];
        foreach (self::DEFINITIONS as $def) {
            $names[$def['code']] = $def['name_ar'];
        }

        return $names;
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function find(string $code): ?array
    {
        foreach (self::DEFINITIONS as $def) {
            if ($def['code'] === $code) {
                return $def;
            }
        }

        return null;
    }

    /**
     * @return array<int, string>
     */
    public static function codes(): array
    {
        return array_column(self::DEFINITIONS, 'code');
    }

    public static function enforcement(string $code): string
    {
        return self::ENFORCEMENT_MAP[$code] ?? 'planned';
    }
}
