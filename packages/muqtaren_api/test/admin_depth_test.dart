import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:test/test.dart';

http.Response jsonResponse(Object body, [int status = 200]) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    status,
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

void main() {
  test('customer ledger reads statement, dues, and dormant payloads', () async {
    final client = CustomersClient(
      http: MuqtarenHttpClient(
        baseUrl: 'http://127.0.0.1:8000/api',
        token: 'tok',
        tenantId: 4,
        httpClient: MockClient((request) async {
          if (request.url.path.endsWith('/statement')) {
            return jsonResponse({
              'status': 'success',
              'customer': {
                'id': 3,
                'name': 'محمود',
                'phone_1': '0100',
                'current_balance': 40,
              },
              'summary': {
                'opening_balance': 10,
                'total_debit': 50,
                'total_credit': 10,
                'current_balance': 40,
              },
              'ledger': [
                {
                  'id': 'inv-1',
                  'date': '2026-12-01 10:00',
                  'doc_no': 'INV-1',
                  'type': 'فاتورة مبيعات',
                  'type_key': 'invoice',
                  'description': 'مشتريات',
                  'debit': 50,
                  'credit': 0,
                  'running_balance': 50,
                },
              ],
            });
          }
          if (request.url.path.endsWith('/payments/monthly')) {
            return jsonResponse({
              'status': 'success',
              'data': {
                'today_day': 18,
                'today_date': '2026-12-18',
                'due_today': [
                  {
                    'id': 1,
                    'name': 'اليوم',
                    'phone_1': '011',
                    'current_balance': 15,
                  },
                ],
                'overdue': [
                  {
                    'id': 2,
                    'name': 'متأخر',
                    'phone_1': '012',
                    'current_balance': 30,
                  },
                ],
                'totals': {
                  'due_today_amount': 15,
                  'overdue_amount': 30,
                  'all_monthly_amount': 45,
                },
              },
            });
          }
          expect(request.url.queryParameters['days'], '60');
          return jsonResponse({
            'status': 'success',
            'days': 60,
            'count': 1,
            'data': [
              {
                'id': 9,
                'name': 'خامل',
                'phone_1': '013',
                'current_balance': 0,
                'sales_invoices_count': 3,
              },
            ],
          });
        }),
      ),
    );

    final statement = await client.statement(3);
    expect(statement.totalDebit, 50);
    expect(statement.ledger.single.docNo, 'INV-1');
    expect(statement.ledger.single.runningBalance, 50);
    expect(statement.customer?.name, 'محمود');

    final dues = await client.monthlyPayments();
    expect(dues.todayDay, 18);
    expect(dues.dueToday.single.name, 'اليوم');
    expect(dues.overdueAmount, 30);

    final dormant = await client.dormant(days: 60);
    expect(dormant.count, 1);
    expect(dormant.customers.single.name, 'خامل');
    expect(dormant.customers.single.salesInvoicesCount, 3);
  });

  test(
    'customer create posts phone_1 and collect reads the new balance',
    () async {
      late Map<String, Object?> created;
      final client = CustomersClient(
        http: MuqtarenHttpClient(
          baseUrl: 'http://127.0.0.1:8000/api',
          token: 'tok',
          tenantId: 4,
          httpClient: MockClient((request) async {
            if (request.method == 'POST' &&
                request.url.path.endsWith('/collect')) {
              expect(jsonDecode(request.body)['amount'], 25);
              return jsonResponse({
                'status': 'success',
                'message': 'تم التحصيل',
                'data': {'new_balance': 15},
              });
            }
            created = Map<String, Object?>.from(
              jsonDecode(request.body) as Map,
            );
            return jsonResponse({
              'status': 'success',
              'data': {
                'id': 8,
                'name': created['name'],
                'phone_1': created['phone_1'],
                'current_balance': 0,
              },
            }, 201);
          }),
        ),
      );

      final customer = await client.create(
        const CustomerDraft(name: 'ليلى', phone1: '010111', address: 'الحي'),
      );
      expect(created['phone_1'], '010111');
      expect(customer.id, 8);

      final collection = await client.collect(8, amount: 25);
      expect(collection.newBalance, 15);
      expect(collection.message, 'تم التحصيل');
    },
  );

  test(
    'attendance, advances, and payroll hit the existing HR routes',
    () async {
      String? advanceMonth;
      final client = HrClient(
        http: MuqtarenHttpClient(
          baseUrl: 'http://127.0.0.1:8000/api',
          token: 'tok',
          tenantId: 4,
          httpClient: MockClient((request) async {
            final path = request.url.path;
            if (path.endsWith('/attendance/summary')) {
              return jsonResponse({
                'success': true,
                'data': {
                  'month': 12,
                  'year': 2026,
                  'stats': {
                    'total_records': 4,
                    'present_count': 3,
                    'late_count': 1,
                    'absent_count': 0,
                    'total_late_minutes': 20,
                    'total_overtime_minutes': 30,
                    'total_work_hours': 24.5,
                  },
                },
              });
            }
            if (path.endsWith('/attendance/clock-in')) {
              expect(jsonDecode(request.body)['employee_id'], 2);
              return jsonResponse({
                'success': true,
                'data': {
                  'id': 11,
                  'employee_id': 2,
                  'date': '2026-12-18',
                  'status': 'late',
                  'late_minutes': 12,
                  'work_hours': 0,
                  'employee': {'id': 2, 'name': 'سارة'},
                },
              });
            }
            if (path.endsWith('/attendance')) {
              return jsonResponse({
                'success': true,
                'data': {
                  'data': [
                    {
                      'id': 1,
                      'employee_id': 2,
                      'date': '2026-12-18',
                      'status': 'present',
                      'work_hours': 8,
                      'employee': {'name': 'سارة'},
                    },
                  ],
                },
              });
            }
            if (path.endsWith('/employee-advances') &&
                request.method == 'POST') {
              advanceMonth =
                  jsonDecode(request.body)['deduction_month'] as String;
              return jsonResponse({
                'success': true,
                'data': {
                  'id': 5,
                  'employee_id': 2,
                  'advance_number': 'ADV-1',
                  'amount': 200,
                  'deduction_month': advanceMonth,
                  'status': 'pending',
                  'employee': {'name': 'سارة'},
                },
              }, 201);
            }
            if (path.endsWith('/payroll')) {
              return jsonResponse({
                'success': true,
                'data': {
                  'data': [
                    {
                      'id': 7,
                      'employee_id': 2,
                      'payroll_number': 'PAY-1',
                      'month': 12,
                      'year': 2026,
                      'base_salary': 3000,
                      'net_salary': 2800,
                      'payment_status': 'draft',
                      'employee': {'name': 'سارة'},
                    },
                  ],
                },
                'stats': {
                  'total_net_payroll': 2800,
                  'total_advances_deducted': 200,
                  'paid_count': 0,
                  'pending_count': 1,
                },
              });
            }
            return jsonResponse({'message': 'unexpected $path'}, 404);
          }),
        ),
      );

      final logs = await client.attendance();
      expect(logs.single.employeeName, 'سارة');
      final summary = await client.attendanceSummary(month: 12, year: 2026);
      expect(summary.lateCount, 1);
      expect(summary.totalWorkHours, 24.5);
      final clocked = await client.clockIn(employeeId: 2);
      expect(clocked.status, 'late');
      expect(attendanceStatusLabel(clocked.status), 'متأخر');

      final advance = await client.requestAdvance(
        const AdvanceDraft(
          employeeId: 2,
          safeId: 1,
          amount: 200,
          deductionMonth: '2026-12',
        ),
      );
      expect(advanceMonth, '2026-12');
      expect(advance.canDisburse, isTrue);

      final payroll = await client.payroll(month: 12, year: 2026);
      expect(payroll.stats.pendingCount, 1);
      expect(payroll.records.single.netSalary, 2800);
      expect(payroll.records.single.canApprove, isTrue);
    },
  );

  test('report suite reads sales summary and customer aging', () async {
    final client = ReportsSuiteClient(
      http: MuqtarenHttpClient(
        baseUrl: 'http://127.0.0.1:8000/api',
        token: 'tok',
        tenantId: 4,
        httpClient: MockClient((request) async {
          expect(request.url.path, '/api/reports/sales');
          expect(request.url.queryParameters['from_date'], '2026-12-01');
          return jsonResponse({
            'success': true,
            'data': {
              'summary': {
                'total_invoices_count': 4,
                'total_net_sales': 1500.5,
                'total_gross_profit': 400,
              },
              'top_products': [
                {'product_name': 'أرز', 'total': 90},
              ],
            },
          });
        }),
      ),
    );

    final view = await client.suite('sales', fromDate: '2026-12-01');
    expect(
      view.metrics.map((metric) => metric.label),
      containsAll(['عدد الفواتير', 'صافي المبيعات', 'مجمل الربح']),
    );
    expect(view.tables.single.rows.single.title, 'أرز');

    final parsed = parseReportSuite('customers', {
      'data': {
        'summary': {'total_receivables_balance': 80},
        'aging_analysis': {'current_0_30': 20, 'over_90': 5},
      },
    });
    expect(
      parsed.metrics.map((metric) => metric.label),
      containsAll(['إجمالي الذمم', 'مستحق 0–30', 'أكثر من 90 يوماً']),
    );
  });

  test('rbac toggle and store plan change use the landed routes', () async {
    Map<String, Object?>? toggle;
    final rbac = RbacClient(
      http: MuqtarenHttpClient(
        baseUrl: 'http://127.0.0.1:8000/api',
        token: 'tok',
        tenantId: 4,
        httpClient: MockClient((request) async {
          if (request.url.path.endsWith('/permissions')) {
            return jsonResponse({
              'success': true,
              'role': {'id': 3, 'name_ar': 'كاشير'},
              'data': [
                {
                  'action_code': 'reprint_receipt',
                  'action_name_ar': 'إعادة طباعة',
                  'category_ar': 'المبيعات',
                  'is_allowed': false,
                  'requires_supervisor_override': true,
                },
              ],
            });
          }
          if (request.method == 'POST' &&
              request.url.path.endsWith('/toggle')) {
            toggle = Map<String, Object?>.from(jsonDecode(request.body) as Map);
            return jsonResponse({'success': true});
          }
          return jsonResponse({
            'success': true,
            'data': [
              {
                'id': 3,
                'name_ar': 'كاشير',
                'name_en': 'Cashier',
                'is_system': false,
                'permissions_count': 2,
                'total_actions': 10,
              },
            ],
          });
        }),
      ),
    );

    final roles = await rbac.roles();
    expect(roles.single.nameAr, 'كاشير');
    expect(roles.single.isSystem, isFalse);
    final permissions = await rbac.permissions(3);
    expect(permissions.single.actionCode, 'reprint_receipt');
    await rbac.toggle(
      roleId: 3,
      actionCode: 'reprint_receipt',
      isAllowed: true,
    );
    expect(toggle?['role_id'], 3);
    expect(toggle?['is_allowed'], isTrue);

    int? planId;
    final settings = StoreSettingsClient(
      http: MuqtarenHttpClient(
        baseUrl: 'http://127.0.0.1:8000/api',
        token: 'tok',
        tenantId: 4,
        httpClient: MockClient((request) async {
          if (request.method == 'POST') {
            expect(request.url.path, '/api/store/subscription/change-plan');
            planId = jsonDecode(request.body)['plan_id'] as int;
          } else {
            expect(request.url.path, '/api/store/settings');
          }
          return jsonResponse({
            'status': 'success',
            'data': {
              'currency': 'SAR',
              'currency_symbol': 'ر.س',
              'vat_rate': 15,
              'vat_mode': 'exclusive',
              'store_name': 'متجر النور',
              'plan_id': planId ?? 1,
              'plan_name': planId == 2 ? 'نمو' : 'أساسي',
              'subscription_status': 'active',
              'limits': {'max_employees': 5},
              'available_plans': [
                {
                  'id': 1,
                  'name': 'أساسي',
                  'monthly_price': 99,
                  'currency': 'SAR',
                },
                {
                  'id': 2,
                  'name': 'نمو',
                  'monthly_price': 199,
                  'currency': 'SAR',
                },
              ],
            },
          });
        }),
      ),
    );

    final current = await settings.show();
    expect(current.storeName, 'متجر النور');
    expect(current.limits?.maxEmployees, 5);
    expect(current.availablePlans, hasLength(2));
    final changed = await settings.changePlan(planId: 2);
    expect(planId, 2);
    expect(changed.planName, 'نمو');
  });
}
