<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\CashierShift;
use App\Models\ChartOfAccount;
use App\Models\Coupon;
use App\Models\Customer;
use App\Models\DeliveryAgent;
use App\Models\Employee;
use App\Models\FiscalYear;
use App\Models\LoyaltyPoint;
use App\Models\MaintenanceTicket;
use App\Models\PageSection;
use App\Models\PriceQuotation;
use App\Models\PriceQuotationItem;
use App\Models\Product;
use App\Models\Promotion;
use App\Models\Role;
use App\Models\Safe;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SystemPage;
use App\Models\Tenant;
use App\Models\Theme;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WhatsAppTemplate;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Fills the existing tenant with rich synthetic demo data + local placeholder images.
 * Does NOT change existing user passwords or delete the live tenant/users.
 */
class MuqtarinDemoFillSeeder extends Seeder
{
    private int $tenantId;

    private int $managerId;

    private int $cashierId;

    public function run(): void
    {
        Model::unguard();

        $tenant = Tenant::query()->orderBy('id')->first();
        if (!$tenant) {
            $this->command?->error('No tenant found. Aborting demo fill.');
            return;
        }

        $this->tenantId = (int) $tenant->id;
        app()->instance('current_tenant_id', $this->tenantId);

        $manager = User::query()->where('tenant_id', $this->tenantId)->where('user_type', 'admin')->first()
            ?? User::query()->where('email', 'manager@casher.app')->first();
        $cashier = User::query()->where('tenant_id', $this->tenantId)->where('user_type', 'cashier')->first()
            ?? User::query()->where('email', 'cashier@casher.app')->first();

        $this->managerId = (int) ($manager?->id ?? 2);
        $this->cashierId = (int) ($cashier?->id ?? 3);

        // Align tenant brand defaults without wiping operational identity
        $tenant->forceFill([
            'name' => $tenant->name ?: 'سوبر ماركت الهدى',
            'currency' => $tenant->currency ?: 'SAR',
            'theme_settings' => array_merge([
                'systemNameAr' => 'مقترن كاشير',
                'systemNameEn' => 'MUQTARIN-Cashier',
                'copyright' => 'جميع الحقوق محفوظة © MUQTARIN-Cashier 2026',
                'primaryColor' => '#0F4C3A',
                'secondaryColor' => '#DCFCE7',
                'backgroundColor' => '#F8FAFC',
                'textColor' => '#1F2937',
                'fontFamily' => 'Tajawal',
                'borderRadius' => '8px',
                'logoLarge' => '/demo/logos/logo-01.jpg',
                'logoSquare' => '/demo/logos/logo-02.jpg',
            ], is_array($tenant->theme_settings) ? $tenant->theme_settings : []),
        ])->save();

        $this->seedThemes();
        $this->seedPageCatalog();
        $this->seedWarehouses();
        $products = $this->seedProducts();
        $customers = $this->seedCustomers();
        $this->seedEmployees();
        $this->seedTreasury();
        $this->seedAccounting();
        $this->seedPromotionsAndCoupons();
        $this->seedLoyalty($customers);
        $this->seedSales($products, $customers);
        $this->seedDelivery();
        $this->seedMaintenance();
        $this->seedWhatsApp();
        $this->seedQuotations($customers, $products);

        $this->command?->info('MUQTARIN demo fill complete for tenant #'.$this->tenantId);
        Model::reguard();
    }

    private function img(string $rel): string
    {
        return '/demo/'.$rel;
    }

    private function seedThemes(): void
    {
        if (!Schema::hasTable('themes')) {
            return;
        }

        Theme::query()->firstOrCreate(
            ['name' => 'MUQTARIN Pine'],
            [
                'is_default' => true,
                'properties' => [
                    'primaryColor' => '#0F4C3A',
                    'secondaryColor' => '#DCFCE7',
                    'backgroundColor' => '#F8FAFC',
                    'textColor' => '#1F2937',
                    'fontFamily' => 'Tajawal',
                    'borderRadius' => '8px',
                    'successColor' => '#22C55E',
                    'warningColor' => '#F6C667',
                    'dangerColor' => '#ef4444',
                    'infoColor' => '#3b82f6',
                    'logoSquare' => $this->img('logos/logo-01.jpg'),
                    'bannerHome' => $this->img('banners/banner-01.jpg'),
                ],
            ]
        );

        Theme::query()->firstOrCreate(
            ['name' => 'MUQTARIN Emerald Accent'],
            [
                'is_default' => false,
                'properties' => [
                    'primaryColor' => '#166534',
                    'secondaryColor' => '#ECFDF5',
                    'backgroundColor' => '#FFFFFF',
                    'textColor' => '#1F2937',
                    'fontFamily' => 'Tajawal',
                    'borderRadius' => '12px',
                    'logoSquare' => $this->img('logos/logo-02.jpg'),
                    'bannerHome' => $this->img('banners/banner-02.jpg'),
                ],
            ]
        );
    }

    private function seedPageCatalog(): void
    {
        if (!Schema::hasTable('page_sections')) {
            return;
        }

        $sections = [
            ['section_key' => 'main', 'name_ar' => 'الرئيسية', 'name_en' => 'Main', 'icon_class' => 'LayoutDashboard', 'color' => '#0F4C3A', 'sort_order' => 1],
            ['section_key' => 'sales', 'name_ar' => 'المبيعات', 'name_en' => 'Sales', 'icon_class' => 'ShoppingCart', 'color' => '#22C55E', 'sort_order' => 2],
            ['section_key' => 'inventory', 'name_ar' => 'المخزون', 'name_en' => 'Inventory', 'icon_class' => 'Package', 'color' => '#F6C667', 'sort_order' => 3],
        ];

        foreach ($sections as $section) {
            $sec = PageSection::query()->firstOrCreate(
                ['section_key' => $section['section_key']],
                $section
            );

            if (Schema::hasTable('system_pages')) {
                SystemPage::query()->firstOrCreate(
                    ['page_key' => $section['section_key'].'_home'],
                    [
                        'section_id' => $sec->id,
                        'name_ar' => $section['name_ar'],
                        'name_en' => $section['name_en'],
                        'route_path' => '/'.$section['section_key'],
                        'icon_class' => $section['icon_class'],
                        'sort_order' => 1,
                        'is_menu_item' => true,
                        'is_active' => true,
                        'status' => 'active',
                    ]
                );
            }
        }
    }

    private function seedWarehouses(): void
    {
        $rows = [
            ['code' => 'WH-MAIN', 'name' => 'المخزن الرئيسي', 'address' => 'الرياض - حي الصناعية', 'phone' => '0500001001', 'status' => 'active'],
            ['code' => 'WH-COLD', 'name' => 'مخزن التبريد', 'address' => 'الرياض - منطقة التبريد', 'phone' => '0500001002', 'status' => 'active'],
            ['code' => 'WH-BRANCH', 'name' => 'مخزن الفرع الشمالي', 'address' => 'الرياض - النسيم', 'phone' => '0500001003', 'status' => 'active'],
        ];

        foreach ($rows as $row) {
            Warehouse::withoutGlobalScopes()->updateOrCreate(
                ['tenant_id' => $this->tenantId, 'code' => $row['code']],
                array_merge($row, ['tenant_id' => $this->tenantId, 'notes' => 'بيانات تجريبية MUQTARIN'])
            );
        }
    }

    /** @return array<int, Product> */
    private function seedProducts(): array
    {
        $catalog = [
            ['name' => 'تفاح أحمر طازج', 'category' => 'فواكه', 'price' => 18.5, 'unit' => 'كجم', 'stock' => 120],
            ['name' => 'موز بلدي', 'category' => 'فواكه', 'price' => 12.0, 'unit' => 'كجم', 'stock' => 90],
            ['name' => 'حليب كامل الدسم 1 لتر', 'category' => 'ألبان', 'price' => 9.5, 'unit' => 'عبوة', 'stock' => 200],
            ['name' => 'زبادي طبيعي', 'category' => 'ألبان', 'price' => 4.5, 'unit' => 'علبة', 'stock' => 180],
            ['name' => 'خبز توست أسمر', 'category' => 'مخبوزات', 'price' => 7.0, 'unit' => 'كيس', 'stock' => 75],
            ['name' => 'كرواسون زبدة', 'category' => 'مخبوزات', 'price' => 5.5, 'unit' => 'قطعة', 'stock' => 60],
            ['name' => 'أرز بسمتي 5 كجم', 'category' => 'بقالة', 'price' => 48.0, 'unit' => 'كيس', 'stock' => 55],
            ['name' => 'سكر أبيض 1 كجم', 'category' => 'بقالة', 'price' => 6.0, 'unit' => 'كيس', 'stock' => 140],
            ['name' => 'زيت ذرة 1.8 لتر', 'category' => 'بقالة', 'price' => 29.0, 'unit' => 'زجاجة', 'stock' => 80],
            ['name' => 'شاي أحمر 100 فتلة', 'category' => 'مشروبات', 'price' => 22.0, 'unit' => 'علبة', 'stock' => 95],
            ['name' => 'مياه معدنية 600 مل', 'category' => 'مشروبات', 'price' => 1.5, 'unit' => 'زجاجة', 'stock' => 400],
            ['name' => 'عصير برتقال طازج', 'category' => 'مشروبات', 'price' => 11.0, 'unit' => 'زجاجة', 'stock' => 70],
            ['name' => 'دجاج طازج كامل', 'category' => 'لحوم', 'price' => 32.0, 'unit' => 'كجم', 'stock' => 40],
            ['name' => 'لحم بقري مفروم', 'category' => 'لحوم', 'price' => 55.0, 'unit' => 'كجم', 'stock' => 35],
            ['name' => 'منظف أرضيات', 'category' => 'منظفات', 'price' => 14.0, 'unit' => 'زجاجة', 'stock' => 66],
            ['name' => 'صابون غسيل يد', 'category' => 'منظفات', 'price' => 8.0, 'unit' => 'قطعة', 'stock' => 110],
            ['name' => 'بطاطس نصف طازجة', 'category' => 'خضروات', 'price' => 5.0, 'unit' => 'كجم', 'stock' => 150],
            ['name' => 'طماطم طازجة', 'category' => 'خضروات', 'price' => 6.5, 'unit' => 'كجم', 'stock' => 130],
            ['name' => 'شامبو عناية يومية', 'category' => 'العناية', 'price' => 27.0, 'unit' => 'زجاجة', 'stock' => 48],
            ['name' => 'معجون أسنان', 'category' => 'العناية', 'price' => 9.0, 'unit' => 'أنبوب', 'stock' => 85],
            ['name' => 'شوكولاتة بالحليب', 'category' => 'حلويات', 'price' => 6.0, 'unit' => 'قطعة', 'stock' => 160],
            ['name' => 'بسكويت شاي', 'category' => 'حلويات', 'price' => 4.0, 'unit' => 'علبة', 'stock' => 120],
            ['name' => 'جبنة شيدر شرائح', 'category' => 'ألبان', 'price' => 16.0, 'unit' => 'علبة', 'stock' => 70],
            ['name' => 'بيض بلدي 30 بيضة', 'category' => 'ألبان', 'price' => 24.0, 'unit' => 'كرتونة', 'stock' => 50],
        ];

        $out = [];
        foreach ($catalog as $i => $row) {
            $n = $i + 1;
            $product = Product::withoutGlobalScopes()->updateOrCreate(
                [
                    'tenant_id' => $this->tenantId,
                    'barcode' => sprintf('6280001%05d', $n),
                ],
                [
                    'tenant_id' => $this->tenantId,
                    'name' => $row['name'],
                    'description' => 'صنف تجريبي لمتجر مقترن كاشير — '.$row['category'],
                    'category' => $row['category'],
                    'price' => $row['price'],
                    'sale_price' => $row['price'],
                    'selling_price' => $row['price'],
                    'wholesale_price' => round($row['price'] * 0.88, 2),
                    'purchase_price' => round($row['price'] * 0.72, 2),
                    'stock_quantity' => $row['stock'],
                    'min_stock_level' => 10,
                    'unit' => $row['unit'],
                    'is_scale_item' => in_array($row['unit'], ['كجم'], true),
                    'is_taxable' => true,
                    'image' => $this->img(sprintf('products/product-%02d.jpg', $n)),
                ]
            );
            $out[] = $product;
        }

        return $out;
    }

    /** @return array<int, Customer> */
    private function seedCustomers(): array
    {
        $rows = [
            ['code' => 'C-2001', 'name' => 'أحمد علي التجريبي', 'phone' => '0501111001', 'points' => 420],
            ['code' => 'C-2002', 'name' => 'سارة محمود', 'phone' => '0501111002', 'points' => 180],
            ['code' => 'C-2003', 'name' => 'محمود حسن', 'phone' => '0501111003', 'points' => 90],
            ['code' => 'C-2004', 'name' => 'شركة الأمل للتوريدات', 'phone' => '0501111004', 'points' => 760],
            ['code' => 'C-2005', 'name' => 'نورة العتيبي', 'phone' => '0501111005', 'points' => 55],
            ['code' => 'C-2006', 'name' => 'خالد الشمري', 'phone' => '0501111006', 'points' => 210],
            ['code' => 'C-2007', 'name' => 'فاطمة الزahrاء', 'phone' => '0501111007', 'points' => 33],
            ['code' => 'C-2008', 'name' => 'عميل نقدي يومي', 'phone' => '0501111008', 'points' => 0],
        ];

        // Fix accidental Arabic typo in name if any
        $rows[6]['name'] = 'فاطمة الزهراء';

        $out = [];
        foreach ($rows as $i => $row) {
            $out[] = Customer::withoutGlobalScopes()->updateOrCreate(
                ['tenant_id' => $this->tenantId, 'code' => $row['code']],
                [
                    'tenant_id' => $this->tenantId,
                    'name' => $row['name'],
                    'phone_1' => $row['phone'],
                    'address' => 'حي تجريبي '.($i + 1).' — الرياض',
                    'national_id' => sprintf('1%012d', 100000000000 + $i),
                    'opening_balance' => 0,
                    'balance_type' => 'debit',
                    'current_balance' => $i % 3 === 0 ? 150.00 * ($i + 1) : 0,
                    'credit_limit' => 3000,
                    'credit_status' => 'active',
                    'loyalty_points' => $row['points'],
                    'is_active' => true,
                    'notes' => 'عميل تجريبي MUQTARIN',
                    'id_card_image_path' => $this->img(sprintf('avatars/avatar-%02d.jpg', ($i % 6) + 1)),
                ]
            );
        }

        return $out;
    }

    private function seedEmployees(): void
    {
        $roleId = Role::query()->value('id');

        $rows = [
            ['code' => 'EMP-01', 'name' => 'كاشير الصباح', 'job' => 'كاشير', 'user_id' => $this->cashierId],
            ['code' => 'EMP-02', 'name' => 'محمد أحمد', 'job' => 'كاشير مبيعات', 'user_id' => null],
            ['code' => 'EMP-03', 'name' => 'ليان العتيبي', 'job' => 'مشرفة صالة', 'user_id' => null],
            ['code' => 'EMP-04', 'name' => 'عبدالله السبيعي', 'job' => 'أمين مخزن', 'user_id' => null],
            ['code' => 'EMP-05', 'name' => 'هند القحطاني', 'job' => 'محاسبة', 'user_id' => null],
        ];

        foreach ($rows as $i => $row) {
            Employee::withoutGlobalScopes()->updateOrCreate(
                ['tenant_id' => $this->tenantId, 'code' => $row['code']],
                [
                    'tenant_id' => $this->tenantId,
                    'name' => $row['name'],
                    'username' => Str::slug($row['code']),
                    'phone' => sprintf('0502222%03d', $i + 1),
                    'address' => 'سكن موظفين تجريبي',
                    'national_id' => sprintf('2%012d', 200000000000 + $i),
                    'hire_date' => Carbon::now()->subMonths(6 - $i)->toDateString(),
                    'base_salary' => 3500 + ($i * 250),
                    'role_id' => $roleId,
                    'user_id' => $row['user_id'],
                    'status' => 'active',
                    'department' => 'التشغيل',
                    'job_title' => $row['job'],
                    'notes' => 'موظف تجريبي — PIN غير مفعّل في هذه التعبئة',
                ]
            );
        }
    }

    private function seedTreasury(): void
    {
        if (Safe::query()->exists()) {
            return;
        }
        $this->call(TreasurySeeder::class);

        // Ensure currency aligns with tenant
        if (Schema::hasColumn('safes', 'currency_code')) {
            Safe::query()->update(['currency_code' => Tenant::find($this->tenantId)?->currency ?: 'SAR']);
        }
    }

    private function seedAccounting(): void
    {
        if (ChartOfAccount::query()->exists()) {
            return;
        }
        $this->call(AccountingSeeder::class);
    }

    private function seedPromotionsAndCoupons(): void
    {
        Promotion::withoutGlobalScopes()->updateOrCreate(
            ['tenant_id' => $this->tenantId, 'name' => 'خصم نهاية الأسبوع'],
            [
                'tenant_id' => $this->tenantId,
                'type' => 'percentage',
                'rules_payload' => ['percent' => 10, 'categories' => ['مشروبات', 'حلويات']],
                'start_date' => Carbon::now()->subDays(3),
                'end_date' => Carbon::now()->addDays(20),
                'min_purchase_amount' => 50,
                'is_active' => true,
                'priority' => 1,
                'description' => 'عرض تجريبي 10% على أصناف مختارة',
            ]
        );

        Promotion::withoutGlobalScopes()->updateOrCreate(
            ['tenant_id' => $this->tenantId, 'name' => 'اشترِ 2 واحصل على خصم'],
            [
                'tenant_id' => $this->tenantId,
                'type' => 'bxgy',
                'rules_payload' => ['buy' => 2, 'get_discount' => 5],
                'start_date' => Carbon::now()->subDays(1),
                'end_date' => Carbon::now()->addDays(30),
                'min_purchase_amount' => 0,
                'is_active' => true,
                'priority' => 2,
                'description' => 'ترويج تجريبي BXGY',
            ]
        );

        foreach ([
            ['code' => 'WELCOME10', 'type' => 'percentage', 'value' => 10, 'min' => 30],
            ['code' => 'SAVE20', 'type' => 'fixed', 'value' => 20, 'min' => 100],
            ['code' => 'VIP50', 'type' => 'fixed', 'value' => 50, 'min' => 250],
        ] as $c) {
            Coupon::withoutGlobalScopes()->updateOrCreate(
                ['tenant_id' => $this->tenantId, 'code' => $c['code']],
                [
                    'tenant_id' => $this->tenantId,
                    'discount_type' => $c['type'],
                    'discount_value' => $c['value'],
                    'min_spend' => $c['min'],
                    'max_discount' => 100,
                    'usage_limit' => 200,
                    'times_used' => random_int(0, 12),
                    'expires_at' => Carbon::now()->addMonths(2),
                    'is_active' => true,
                    'notes' => 'كوبون تجريبي',
                ]
            );
        }
    }

    /** @param array<int, Customer> $customers */
    private function seedLoyalty(array $customers): void
    {
        if (!Schema::hasTable('loyalty_points')) {
            return;
        }

        foreach (array_slice($customers, 0, 5) as $i => $customer) {
            $earned = 100 + ($i * 40);
            $redeemed = 10 * $i;
            LoyaltyPoint::withoutGlobalScopes()->updateOrCreate(
                [
                    'tenant_id' => $this->tenantId,
                    'customer_id' => $customer->id,
                    'type' => 'seed_balance',
                ],
                [
                    'tenant_id' => $this->tenantId,
                    'customer_id' => $customer->id,
                    'type' => 'seed_balance',
                    'points_earned' => $earned,
                    'points_redeemed' => $redeemed,
                    'balance_after' => $earned - $redeemed,
                    'amount_spent' => 250 * ($i + 1),
                    'discount_received' => 5 * $i,
                    'notes' => 'رصيد ولاء تجريبي',
                ]
            );
        }
    }

    /**
     * @param array<int, Product> $products
     * @param array<int, Customer> $customers
     */
    private function seedSales(array $products, array $customers): void
    {
        if ($products === []) {
            return;
        }

        $shift = null;
        if (Schema::hasTable('cashier_shifts')) {
            $shift = CashierShift::query()->firstOrCreate(
                [
                    'user_id' => $this->cashierId,
                    'status' => 'active',
                ],
                [
                    'shift_number' => 'SH-'.Carbon::now()->format('Ymd').'-01',
                    'user_id' => $this->cashierId,
                    'cashier_name' => 'كاشير الصباح',
                    'branch_name' => 'الفرع الرئيسي',
                    'opening_balance' => 500,
                    'status' => 'active',
                    'opened_at' => Carbon::now()->subHours(3),
                    'notes' => 'وردية تجريبية مفتوحة',
                ]
            );
        }

        for ($i = 1; $i <= 8; $i++) {
            $invoiceNo = sprintf('INV-2026-%04d', 9000 + $i);
            $lines = collect($products)->random(min(3, count($products)));
            $subtotal = 0.0;
            $payloadLines = [];
            foreach ($lines as $p) {
                $qty = random_int(1, 4);
                $line = round(((float) $p->sale_price) * $qty, 2);
                $subtotal += $line;
                $payloadLines[] = [$p, $qty, $line];
            }
            $tax = round($subtotal * 0.15, 2);
            $total = $subtotal + $tax;
            $customer = $customers[($i - 1) % count($customers)];

            $invoice = SalesInvoice::withoutGlobalScopes()->updateOrCreate(
                ['tenant_id' => $this->tenantId, 'invoice_no' => $invoiceNo],
                [
                    'tenant_id' => $this->tenantId,
                    'invoice_type' => 'sale',
                    'status' => 'completed',
                    'source' => 'pos',
                    'payment_method' => $i % 2 === 0 ? 'card' : 'cash',
                    'shift_id' => $shift?->id,
                    'cashier_id' => $this->cashierId,
                    'customer_id' => $customer->id,
                    'client_name' => $customer->name,
                    'client_phone' => $customer->phone_1,
                    'branch_name' => 'الفرع الرئيسي',
                    'warehouse_name' => 'المخزن الرئيسي',
                    'subtotal' => $subtotal,
                    'discount_amount' => 0,
                    'tax_amount' => $tax,
                    'delivery_fee' => 0,
                    'total_net' => $total,
                    'paid_amount' => $total,
                    'remaining_amount' => 0,
                    'change_amount' => 0,
                    'total_cost' => round($subtotal * 0.7, 2),
                    'total_profit' => round($subtotal * 0.3, 2),
                    'print_count' => 1,
                    'notes' => 'فاتورة تجريبية MUQTARIN',
                    'created_at' => Carbon::now()->subHours(8 - $i),
                    'updated_at' => Carbon::now()->subHours(8 - $i),
                ]
            );

            if (Schema::hasTable('sales_invoice_items')) {
                SalesInvoiceItem::query()->where('invoice_id', $invoice->id)->delete();
                foreach ($payloadLines as [$p, $qty, $line]) {
                    $taxLine = round($line * 0.15, 2);
                    SalesInvoiceItem::query()->create([
                        'invoice_id' => $invoice->id,
                        'product_id' => $p->id,
                        'product_name' => $p->name,
                        'barcode' => $p->barcode,
                        'sku' => $p->barcode,
                        'unit_name' => $p->unit,
                        'conversion_factor' => 1,
                        'quantity' => $qty,
                        'unit_price' => $p->sale_price,
                        'discount_amount' => 0,
                        'tax_amount' => $taxLine,
                        'total_price' => round($line + $taxLine, 2),
                        'cost_price' => $p->purchase_price,
                        'profit_amount' => round(($line) - ((float) $p->purchase_price * $qty), 2),
                        'returned_quantity' => 0,
                        'warehouse_name' => 'المخزن الرئيسي',
                    ]);
                }
            }
        }
    }

    private function seedDelivery(): void
    {
        if (!Schema::hasTable('delivery_agents')) {
            return;
        }

        foreach ([
            ['name' => 'سائق تجريبي 1', 'phone' => '0503333001', 'vehicle_type' => 'motorcycle', 'plate_number' => 'RUH-1001'],
            ['name' => 'سائق تجريبي 2', 'phone' => '0503333002', 'vehicle_type' => 'car', 'plate_number' => 'RUH-1002'],
            ['name' => 'سائق تجريبي 3', 'phone' => '0503333003', 'vehicle_type' => 'van', 'plate_number' => 'RUH-1003'],
        ] as $i => $row) {
            DeliveryAgent::withoutGlobalScopes()->updateOrCreate(
                ['tenant_id' => $this->tenantId, 'phone' => $row['phone']],
                array_merge($row, [
                    'tenant_id' => $this->tenantId,
                    'commission_rate' => 8,
                    'status' => 'active',
                    'current_cash_balance' => 150 * ($i + 1),
                    'notes' => 'مندوب توصيل تجريبي',
                ])
            );
        }
    }

    private function seedMaintenance(): void
    {
        if (!Schema::hasTable('maintenance_tickets')) {
            return;
        }

        $cols = array_flip(Schema::getColumnListing('maintenance_tickets'));
        $devices = [
            ['device_type' => 'smartphone', 'brand' => 'Samsung', 'model' => 'Galaxy A54'],
            ['device_type' => 'laptop', 'brand' => 'Dell', 'model' => 'Inspiron 15'],
            ['device_type' => 'printer', 'brand' => 'HP', 'model' => 'LaserJet Pro'],
            ['device_type' => 'tablet', 'brand' => 'Apple', 'model' => 'iPad 10'],
        ];
        $statuses = ['received', 'diagnosing', 'repairing', 'ready'];

        for ($i = 1; $i <= 4; $i++) {
            $device = $devices[$i - 1];
            $data = [
                'tenant_id' => $this->tenantId,
                'ticket_number' => sprintf('MT-2026-%04d', 100 + $i),
                'customer_name' => 'عميل صيانة '.$i,
                'customer_phone' => sprintf('0504444%03d', $i),
                'device_type' => $device['device_type'],
                'brand' => $device['brand'],
                'model' => $device['model'],
                'serial_number' => 'SN-DEMO-'.$i,
                'reported_fault' => 'عطل تجريبي للعرض في مقترن كاشير',
                'status' => $statuses[$i - 1],
                'priority' => 'normal',
                'cost_estimate' => 120 * $i,
                'labor_cost' => 80 * $i,
                'parts_cost' => 40 * $i,
                'total_price' => 240 * $i,
                'paid_amount' => 0,
                'payment_status' => 'unpaid',
                'warranty_duration_days' => 90,
                'notes' => 'تذكرة صيانة تجريبية',
                'created_by' => $this->managerId,
                'created_at' => Carbon::now()->subDays(5 - $i),
                'updated_at' => Carbon::now()->subDays(5 - $i),
            ];

            $payload = array_intersect_key($data, $cols);
            DB::table('maintenance_tickets')->updateOrInsert(
                ['tenant_id' => $this->tenantId, 'ticket_number' => $payload['ticket_number']],
                $payload
            );
        }
    }

    private function seedWhatsApp(): void
    {
        if (!class_exists(WhatsAppTemplate::class) || !Schema::hasTable('whatsapp_templates')) {
            return;
        }

        foreach ([
            ['name' => 'ترحيب بالعميل', 'code' => 'welcome', 'body' => 'مرحباً {{name}}، أهلاً بك في مقترن كاشير.'],
            ['name' => 'تأكيد الطلب', 'code' => 'order_confirm', 'body' => 'تم استلام طلبك رقم {{order}} بنجاح.'],
            ['name' => 'تذكير ولاء', 'code' => 'loyalty_reminder', 'body' => 'رصيد نقاطك الحالي {{points}} نقطة.'],
        ] as $tpl) {
            WhatsAppTemplate::withoutGlobalScopes()->updateOrCreate(
                ['tenant_id' => $this->tenantId, 'code' => $tpl['code']],
                [
                    'tenant_id' => $this->tenantId,
                    'name' => $tpl['name'],
                    'code' => $tpl['code'],
                    'message_body' => $tpl['body'],
                    'media_type' => 'none',
                    'is_active' => true,
                    'category' => 'marketing',
                ]
            );
        }
    }

    /**
     * @param array<int, Customer> $customers
     * @param array<int, Product> $products
     */
    private function seedQuotations(array $customers, array $products): void
    {
        if (!Schema::hasTable('price_quotations') || $products === []) {
            return;
        }

        $customer = $customers[0];
        $quote = PriceQuotation::withoutGlobalScopes()->updateOrCreate(
            ['tenant_id' => $this->tenantId, 'quote_number' => 'QT-2026-0001'],
            [
                'tenant_id' => $this->tenantId,
                'customer_id' => $customer->id,
                'customer_name' => $customer->name,
                'customer_phone' => $customer->phone_1,
                'issue_date' => Carbon::now()->toDateString(),
                'valid_until' => Carbon::now()->addDays(14)->toDateString(),
                'status' => 'draft',
                'subtotal' => 0,
                'discount_amount' => 0,
                'tax_amount' => 0,
                'total_amount' => 0,
                'notes' => 'عرض سعر تجريبي',
                'created_by' => $this->managerId,
            ]
        );

        if (!Schema::hasTable('price_quotation_items')) {
            return;
        }

        PriceQuotationItem::query()->where('price_quotation_id', $quote->id)->delete();
        $subtotal = 0.0;
        foreach (array_slice($products, 0, 3) as $p) {
            $qty = 2;
            $line = round(((float) $p->sale_price) * $qty, 2);
            $taxLine = round($line * 0.15, 2);
            $subtotal += $line;
            PriceQuotationItem::query()->create([
                'price_quotation_id' => $quote->id,
                'product_id' => $p->id,
                'product_name' => $p->name,
                'unit_name' => $p->unit,
                'quantity' => $qty,
                'unit_price' => $p->sale_price,
                'discount_rate' => 0,
                'discount_amount' => 0,
                'tax_rate' => 15,
                'tax_amount' => $taxLine,
                'subtotal' => $line,
                'total_amount' => $line + $taxLine,
            ]);
        }
        $tax = round($subtotal * 0.15, 2);
        $quote->update([
            'subtotal' => $subtotal,
            'tax_amount' => $tax,
            'total_amount' => $subtotal + $tax,
        ]);
    }
}
