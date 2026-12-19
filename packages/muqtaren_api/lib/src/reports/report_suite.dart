import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

/// Laravel report suites already exposed under `/api/reports/*`.
const reportSuitePaths = <String, String>{
  'sales': '/reports/sales',
  'purchases': '/reports/purchases',
  'inventory': '/reports/inventory',
  'treasury': '/reports/treasury',
  'customers': '/reports/customers',
  'suppliers': '/reports/suppliers',
  'employees': '/reports/employees',
  'couriers': '/reports/couriers',
  'promotions': '/reports/promotions',
  'pnl': '/reports/pnl',
};

const _labels = <String, String>{
  'summary': 'الملخص',
  'stats': 'الإحصاء',
  'attendance_stats': 'الحضور',
  'aging_analysis': 'أعمار الديون',
  'revenues': 'الإيرادات',
  'expenses': 'المصروفات',
  'totals': 'الإجماليات',
  'total_invoices_count': 'عدد الفواتير',
  'total_gross_sales': 'إجمالي المبيعات',
  'total_discounts': 'الخصومات',
  'total_tax': 'الضريبة',
  'total_delivery_fees': 'رسوم التوصيل',
  'total_net_sales': 'صافي المبيعات',
  'total_cogs': 'تكلفة البضاعة',
  'total_gross_profit': 'مجمل الربح',
  'gross_profit_margin_percent': 'هامش الربح %',
  'average_invoice_value': 'متوسط الفاتورة',
  'total_customers_count': 'عدد العملاء',
  'active_customers_count': 'العملاء النشطون',
  'total_receivables_balance': 'إجمالي الذمم',
  'total_credit_limits': 'حدود الائتمان',
  'total_loyalty_points_balance': 'نقاط الولاء',
  'current_0_30': 'مستحق 0–30',
  'aging_31_60': 'مستحق 31–60',
  'aging_61_90': 'مستحق 61–90',
  'over_90': 'أكثر من 90 يوماً',
  'total_employees': 'عدد الموظفين',
  'active_employees': 'الموظفون النشطون',
  'total_attendance_days': 'أيام الحضور',
  'total_late_minutes': 'دقائق التأخير',
  'total_advances_balance': 'رصيد السلف',
  'total_net_payroll': 'صافي الرواتب',
  'present_count': 'حضور',
  'absent_count': 'غياب',
  'late_count': 'تأخير',
  'excused_count': 'بعذر',
  'total_products_count': 'عدد الأصناف',
  'total_inventory_cost_value': 'تكلفة المخزون',
  'total_inventory_retail_value': 'قيمة البيع',
  'potential_profit_value': 'الربح المحتمل',
  'low_stock_count': 'نواقص',
  'out_of_stock_count': 'نافد',
  'gross_sales': 'إجمالي المبيعات',
  'sales_returns': 'المرتجعات',
  'net_sales': 'صافي المبيعات',
  'delivery_revenue': 'إيراد التوصيل',
  'total_revenues': 'إجمالي الإيرادات',
  'net_profit': 'صافي الربح',
  'payment_methods_breakdown': 'طرق الدفع',
  'cashier_performance': 'أداء الكاشير',
  'hourly_trend': 'الاتجاه بالساعة',
  'top_products': 'أعلى الأصناف',
  'top_suppliers': 'أعلى الموردين',
  'recent_invoices': 'أحدث الفواتير',
  'top_debtors': 'أعلى المدينين',
  'top_spenders': 'أعلى المشترين',
  'payroll_breakdown': 'تفصيل الرواتب',
  'payment_status_breakdown': 'حالة السداد',
  'current_balance': 'الرصيد',
  'total_spent': 'إجمالي الشراء',
  'total_amount': 'المبلغ',
  'invoices_count': 'عدد الفواتير',
  'total': 'الإجمالي',
  'count': 'العدد',
};

String reportFieldLabel(String key) => _labels[key] ?? key.replaceAll('_', ' ');

String formatReportValue(String key, num value) {
  if (key.contains('count') || key.endsWith('_minutes') || key == 'hour') {
    return value.round().toString();
  }
  if (value is int) return value.toString();
  if (value == value.roundToDouble() &&
      !key.contains('percent') &&
      value.abs() >= 1000) {
    return value.toStringAsFixed(0);
  }
  return value.toStringAsFixed(2);
}

class ReportMetric {
  const ReportMetric({required this.label, required this.value});

  final String label;
  final String value;
}

class ReportRow {
  const ReportRow({required this.title, required this.detail});

  final String title;
  final String detail;
}

class ReportTable {
  const ReportTable({required this.title, required this.rows});

  final String title;
  final List<ReportRow> rows;
}

class ReportSuiteView {
  const ReportSuiteView({
    required this.key,
    required this.metrics,
    required this.tables,
  });

  final String key;
  final List<ReportMetric> metrics;
  final List<ReportTable> tables;
}

bool _skipMetricKey(String key) => key == 'id' || key.endsWith('_id');

bool _metricBag(String key, Map<String, dynamic> map) {
  if (key == 'summary' ||
      key == 'stats' ||
      key == 'totals' ||
      key.endsWith('_stats') ||
      key == 'aging_analysis' ||
      key == 'revenues' ||
      key == 'expenses' ||
      key == 'cogs' ||
      key == 'profit') {
    return true;
  }
  if (map.isEmpty) return false;
  for (final value in map.values) {
    if (value is! num && value is! String) return false;
    if (value is String && num.tryParse(value) == null) return false;
  }
  return true;
}

ReportSuiteView parseReportSuite(String key, Object? decoded) {
  final root = jsonMap(decoded);
  final data = root['data'] is Map ? jsonMap(root['data']) : root;
  final metrics = <ReportMetric>[];
  final tables = <ReportTable>[];

  void takeNumbers(Map<String, dynamic> map) {
    for (final entry in map.entries) {
      if (_skipMetricKey(entry.key)) continue;
      final value = entry.value;
      num? number;
      if (value is num) {
        number = value;
      } else if (value is String) {
        number = num.tryParse(value);
      }
      if (number == null) continue;
      metrics.add(
        ReportMetric(
          label: reportFieldLabel(entry.key),
          value: formatReportValue(entry.key, number),
        ),
      );
    }
  }

  for (final entry in data.entries) {
    final value = entry.value;
    if (value is Map && _metricBag(entry.key, jsonMap(value))) {
      takeNumbers(jsonMap(value));
    } else if (value is List) {
      final rows = _rows(value);
      if (rows.isNotEmpty) {
        tables.add(ReportTable(title: reportFieldLabel(entry.key), rows: rows));
      }
    }
  }

  if (metrics.isEmpty) takeNumbers(data);
  return ReportSuiteView(key: key, metrics: metrics, tables: tables);
}

const _titleKeys = [
  'name',
  'employee_name',
  'customer_name',
  'supplier_name',
  'warehouse_name',
  'product_name',
  'invoice_number',
  'hour_label',
  'month',
  'title',
  'code',
];

List<ReportRow> _rows(List<Object?> raw) {
  final rows = <ReportRow>[];
  for (final item in raw) {
    if (item is! Map) continue;
    final map = jsonMap(item);
    rows.add(ReportRow(title: _title(map), detail: _detail(map)));
    if (rows.length == 20) break;
  }
  return rows;
}

String _title(Map<String, dynamic> map) {
  for (final key in _titleKeys) {
    final value = map[key];
    if (value != null && value.toString().trim().isNotEmpty) {
      return value.toString();
    }
  }
  return 'سجل';
}

String _detail(Map<String, dynamic> map) {
  final parts = <String>[];
  for (final entry in map.entries) {
    if (_skipMetricKey(entry.key) || _titleKeys.contains(entry.key)) continue;
    final value = entry.value;
    if (value is num) {
      parts.add(
        '${reportFieldLabel(entry.key)}: ${formatReportValue(entry.key, value)}',
      );
    }
    if (parts.length == 2) break;
  }
  return parts.isEmpty ? '' : parts.join(' · ');
}

abstract class ReportsSuiteApi {
  Future<ReportSuiteView> suite(String key, {String? fromDate, String? toDate});
}

class ReportsSuiteClient implements ReportsSuiteApi {
  ReportsSuiteClient({required this.http});

  ReportsSuiteClient.fromSession({
    required String baseUrl,
    required String token,
    required int tenantId,
    Duration timeout = const Duration(seconds: 12),
  }) : http = MuqtarenHttpClient(
         baseUrl: baseUrl,
         token: token,
         tenantId: tenantId,
         timeout: timeout,
       );

  final MuqtarenHttpClient http;

  @override
  Future<ReportSuiteView> suite(
    String key, {
    String? fromDate,
    String? toDate,
  }) async {
    final path = reportSuitePaths[key];
    if (path == null) {
      throw MuqtarenApiException(
        statusCode: 404,
        message: 'مجموعة التقارير غير معروفة',
      );
    }
    final query = <String, String>{};
    if (fromDate != null && fromDate.isNotEmpty) query['from_date'] = fromDate;
    if (toDate != null && toDate.isNotEmpty) query['to_date'] = toDate;
    final decoded = await http.getJson(
      path,
      query: query.isEmpty ? null : query,
    );
    return parseReportSuite(key, decoded);
  }
}
