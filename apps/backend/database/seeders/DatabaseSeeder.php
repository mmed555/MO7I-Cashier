<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call(SubscriptionPlanSeeder::class);

        $starterPlanId = \App\Models\SubscriptionPlan::where('slug', 'starter')->value('id');
        $enterprisePlanId = \App\Models\SubscriptionPlan::where('slug', 'enterprise')->value('id');

        // ──────────────────── Tenants ────────────────────
        $tenant1 = \App\Models\Tenant::create([
            'name' => 'متجر الكاشير الأول',
            'subdomain' => 'store',
            'plan_id' => $starterPlanId,
            'subscription_plan' => 'basic',
            'is_active' => true,
            'theme_settings' => [
                'systemNameAr'   => 'متجر الكاشير الأول',
                'systemNameEn'   => 'First Casher Store',
                'copyright'      => 'جميع الحقوق محفوظة © متجر الكاشير الأول 2026',
                'primaryColor'   => '#008e5c',
                'secondaryColor' => '#e8f5e9',
                'backgroundColor'=> '#ffffff',
                'textColor'      => '#1f2937',
                'borderRadius'   => '12px',
                'buttonEffect'   => 'Flat',
                'alertStyle'     => 'Soft Bordered',
                'successColor'   => '#10b981',
                'dangerColor'    => '#ef4444',
                'warningColor'   => '#f59e0b',
                'infoColor'      => '#3b82f6',
            ]
        ]);

        \App\Models\Tenant::create([
            'name' => 'هايبر ماركت التوفير',
            'subdomain' => 'tawfeer',
            'plan_id' => $enterprisePlanId,
            'subscription_plan' => 'premium',
            'is_active' => true,
            'theme_settings' => [
                'systemNameAr'   => 'هايبر ماركت التوفير',
                'systemNameEn'   => 'Tawfeer Hypermarket',
                'copyright'      => 'جميع الحقوق محفوظة © هايبر التوفير 2026',
                'primaryColor'   => '#3b82f6',
                'secondaryColor' => '#eff6ff',
                'backgroundColor'=> '#f9fafb',
                'textColor'      => '#111827',
                'borderRadius'   => '8px',
                'buttonEffect'   => 'Gradient',
                'alertStyle'     => 'Glassmorphism',
                'successColor'   => '#059669',
                'dangerColor'    => '#dc2626',
                'warningColor'   => '#d97706',
                'infoColor'      => '#2563eb',
            ]
        ]);

        \App\Models\Product::create(['tenant_id' => $tenant1->id, 'name' => 'تفاح طازج', 'price' => 15.00, 'description' => 'تفاح طازج ومقرمش', 'category' => 'Fruits']);
        \App\Models\Product::create(['tenant_id' => $tenant1->id, 'name' => 'حليب كامل الدسم', 'price' => 25.00, 'description' => 'حليب طازج يوميا', 'category' => 'Dairy']);

        // ──────────────────── Page Sections ────────────────────
        $secMain = \App\Models\PageSection::create(['section_key' => 'main',      'name_ar' => 'الرئيسية والإحصائيات', 'name_en' => 'Main & Analytics',      'icon_class' => 'LayoutDashboard', 'color' => '#6366f1', 'sort_order' => 1]);
        $secSales = \App\Models\PageSection::create(['section_key' => 'sales',    'name_ar' => 'المبيعات والكاشير',    'name_en' => 'Sales & Cashier',        'icon_class' => 'ShoppingCart',    'color' => '#10b981', 'sort_order' => 2]);
        $secInv   = \App\Models\PageSection::create(['section_key' => 'inventory','name_ar' => 'المخازن والمنتجات',    'name_en' => 'Inventory & Products',   'icon_class' => 'Package',         'color' => '#f59e0b', 'sort_order' => 3]);
        $secRep   = \App\Models\PageSection::create(['section_key' => 'reports',  'name_ar' => 'التقارير والتحليلات', 'name_en' => 'Reports & Analytics',    'icon_class' => 'BarChart3',       'color' => '#3b82f6', 'sort_order' => 4]);
        $secStore = \App\Models\PageSection::create(['section_key' => 'storefront','name_ar' => 'صفحات المتجر والعملاء','name_en' => 'Storefront Pages',     'icon_class' => 'Store',           'color' => '#ec4899', 'sort_order' => 5]);
        $secAuth  = \App\Models\PageSection::create(['section_key' => 'auth',     'name_ar' => 'صفحات الحساب والدخول', 'name_en' => 'Auth & Account Pages',  'icon_class' => 'UserCircle',      'color' => '#8b5cf6', 'sort_order' => 6]);
        $secInfo  = \App\Models\PageSection::create(['section_key' => 'info',     'name_ar' => 'صفحات المعلومات القانونية','name_en' => 'Info & Legal Pages', 'icon_class' => 'FileText',        'color' => '#64748b', 'sort_order' => 7]);

        // ──────────────────── System Pages (Cashier/Admin) ────────────────────
        $dashboard = \App\Models\SystemPage::create([
            'section_id' => $secMain->id, 'page_key' => 'dashboard',
            'name_ar' => 'لوحة التحكم والإحصائيات', 'name_en' => 'Dashboard',
            'route_path' => '/dashboard', 'icon_class' => 'LayoutDashboard',
            'sort_order' => 1, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        $dashboard->actions()->createMany([
            ['action_key' => 'view_revenue', 'name_ar' => 'عرض الإيرادات', 'name_en' => 'View Revenue'],
            ['action_key' => 'view_charts',  'name_ar' => 'عرض المخططات البيانية', 'name_en' => 'View Charts'],
        ]);

        $sales = \App\Models\SystemPage::create([
            'section_id' => $secSales->id, 'page_key' => 'sales_management',
            'name_ar' => 'إدارة المبيعات والكاشير', 'name_en' => 'Sales & Cashier',
            'route_path' => null, 'icon_class' => 'ShoppingCart',
            'sort_order' => 1, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);

        $invoice = \App\Models\SystemPage::create([
            'parent_id' => $sales->id, 'section_id' => $secSales->id, 'page_key' => 'sales_invoice',
            'name_ar' => 'فاتورة المبيعات', 'name_en' => 'Sales Invoice',
            'route_path' => '/sales/invoice', 'icon_class' => 'ReceiptText',
            'sort_order' => 1, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        $invoice->actions()->createMany([
            ['action_key' => 'edit_price',     'name_ar' => 'تعديل سعر الوحدة',     'name_en' => 'Edit Unit Price'],
            ['action_key' => 'give_discount',  'name_ar' => 'منح خصم إضافي',        'name_en' => 'Give Extra Discount'],
            ['action_key' => 'delete_invoice', 'name_ar' => 'حذف وإلغاء الفاتورة', 'name_en' => 'Delete/Void Invoice'],
        ]);

        $returns = \App\Models\SystemPage::create([
            'parent_id' => $sales->id, 'section_id' => $secSales->id, 'page_key' => 'sales_returns',
            'name_ar' => 'مرتجع المبيعات', 'name_en' => 'Sales Returns',
            'route_path' => '/sales/returns', 'icon_class' => 'Undo2',
            'sort_order' => 2, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        $returns->actions()->createMany([
            ['action_key' => 'approve_return', 'name_ar' => 'اعتماد مرتجع نقدي', 'name_en' => 'Approve Cash Return'],
        ]);

        $inventory = \App\Models\SystemPage::create([
            'section_id' => $secInv->id, 'page_key' => 'inventory_management',
            'name_ar' => 'إدارة المخازن والمنتجات', 'name_en' => 'Inventory & Products',
            'route_path' => null, 'icon_class' => 'Package',
            'sort_order' => 1, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);

        $products = \App\Models\SystemPage::create([
            'parent_id' => $inventory->id, 'section_id' => $secInv->id, 'page_key' => 'products_list',
            'name_ar' => 'قائمة وأسعار المنتجات', 'name_en' => 'Products List',
            'route_path' => '/products', 'icon_class' => 'List',
            'sort_order' => 1, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        $products->actions()->createMany([
            ['action_key' => 'add_product', 'name_ar' => 'إضافة منتج جديد',   'name_en' => 'Add New Product'],
            ['action_key' => 'edit_cost',   'name_ar' => 'تعديل تكلفة الشراء', 'name_en' => 'Edit Product Cost'],
        ]);

        $reports = \App\Models\SystemPage::create([
            'section_id' => $secRep->id, 'page_key' => 'reports_management',
            'name_ar' => 'التقارير الإدارية والمالية', 'name_en' => 'Reports & Analytics',
            'route_path' => null, 'icon_class' => 'BarChart3',
            'sort_order' => 1, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);

        $daily_report = \App\Models\SystemPage::create([
            'parent_id' => $reports->id, 'section_id' => $secRep->id, 'page_key' => 'reports_daily_cash',
            'name_ar' => 'تقرير الكاشير اليومي', 'name_en' => 'Daily Cashier Report',
            'route_path' => '/reports/daily-cash', 'icon_class' => 'TrendingUp',
            'sort_order' => 1, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        $daily_report->actions()->createMany([
            ['action_key' => 'view_profit', 'name_ar' => 'عرض هامش الربح', 'name_en' => 'View Profit Margin'],
        ]);

        // ──────────────────── Storefront Pages ────────────────────
        \App\Models\SystemPage::create([
            'section_id' => $secStore->id, 'page_key' => 'storefront_home',
            'name_ar' => 'الصفحة الرئيسية للمتجر', 'name_en' => 'Store Home',
            'route_path' => '/', 'icon_class' => 'Home',
            'sort_order' => 1, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secStore->id, 'page_key' => 'storefront_shop',
            'name_ar' => 'صفحة التسوق والمنتجات', 'name_en' => 'Shop & Products',
            'route_path' => '/shop', 'icon_class' => 'ShoppingBag',
            'sort_order' => 2, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secStore->id, 'page_key' => 'storefront_cart',
            'name_ar' => 'سلة التسوق', 'name_en' => 'Shopping Cart',
            'route_path' => '/cart', 'icon_class' => 'ShoppingCart',
            'sort_order' => 3, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secStore->id, 'page_key' => 'storefront_checkout',
            'name_ar' => 'إتمام الطلب والدفع', 'name_en' => 'Checkout & Payment',
            'route_path' => '/checkout', 'icon_class' => 'CreditCard',
            'sort_order' => 4, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secStore->id, 'page_key' => 'storefront_wishlist',
            'name_ar' => 'قائمة الرغبات', 'name_en' => 'Wishlist',
            'route_path' => '/wishlist', 'icon_class' => 'Heart',
            'sort_order' => 5, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secStore->id, 'page_key' => 'storefront_compare',
            'name_ar' => 'مقارنة المنتجات', 'name_en' => 'Product Compare',
            'route_path' => '/compare', 'icon_class' => 'GitCompare',
            'sort_order' => 6, 'is_menu_item' => false, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secStore->id, 'page_key' => 'storefront_about',
            'name_ar' => 'من نحن', 'name_en' => 'About Us',
            'route_path' => '/about', 'icon_class' => 'Info',
            'sort_order' => 7, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secStore->id, 'page_key' => 'storefront_contact',
            'name_ar' => 'تواصل معنا', 'name_en' => 'Contact Us',
            'route_path' => '/contact', 'icon_class' => 'Phone',
            'sort_order' => 8, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);

        // ──────────────────── Auth & Account Pages ────────────────────
        \App\Models\SystemPage::create([
            'section_id' => $secAuth->id, 'page_key' => 'auth_login',
            'name_ar' => 'تسجيل الدخول', 'name_en' => 'Login',
            'route_path' => '/login', 'icon_class' => 'LogIn',
            'sort_order' => 1, 'is_menu_item' => false, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secAuth->id, 'page_key' => 'auth_register',
            'name_ar' => 'إنشاء حساب جديد', 'name_en' => 'Register',
            'route_path' => '/register', 'icon_class' => 'UserPlus',
            'sort_order' => 2, 'is_menu_item' => false, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secAuth->id, 'page_key' => 'account_profile',
            'name_ar' => 'صفحة الحساب الشخصي', 'name_en' => 'My Account',
            'route_path' => '/account', 'icon_class' => 'User',
            'sort_order' => 3, 'is_menu_item' => false, 'is_active' => true, 'status' => 'active',
        ]);

        // ──────────────────── Info & Legal Pages ────────────────────
        \App\Models\SystemPage::create([
            'section_id' => $secInfo->id, 'page_key' => 'page_privacy',
            'name_ar' => 'سياسة الخصوصية', 'name_en' => 'Privacy Policy',
            'route_path' => '/privacy', 'icon_class' => 'Shield',
            'sort_order' => 1, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secInfo->id, 'page_key' => 'page_terms',
            'name_ar' => 'الشروط والأحكام', 'name_en' => 'Terms & Conditions',
            'route_path' => '/terms', 'icon_class' => 'FileText',
            'sort_order' => 2, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);
        \App\Models\SystemPage::create([
            'section_id' => $secInfo->id, 'page_key' => 'page_return_policy',
            'name_ar' => 'سياسة الاسترجاع والاستبدال', 'name_en' => 'Return Policy',
            'route_path' => '/return-policy', 'icon_class' => 'RefreshCcw',
            'sort_order' => 3, 'is_menu_item' => true, 'is_active' => true, 'status' => 'active',
        ]);

        // Coarse action matrix (no-op if default roles 2–4 are missing)
        $this->call(ActionPermissionSeeder::class);

        // Default Arabic spotlight guided tours
        $this->call(GuidedToursSeeder::class);

        // Default system invoice & receipt print templates
        $this->call(InvoiceTemplatePresetSeeder::class);
    }
}
