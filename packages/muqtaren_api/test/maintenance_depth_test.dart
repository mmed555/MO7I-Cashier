import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:test/test.dart';

http.Response jsonResponse(Object body, int status) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    status,
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

MuqtarenHttpClient clientFor(MockClient mock) {
  return MuqtarenHttpClient(
    baseUrl: 'http://127.0.0.1:8000/api',
    token: 'tok',
    tenantId: 7,
    httpClient: mock,
  );
}

Map<String, Object?> ticketJson({
  String status = 'received',
  List<Map<String, Object?>> parts = const [],
}) {
  return {
    'id': 9,
    'ticket_number': 'MT-9',
    'customer_name': 'أحمد',
    'customer_phone': '01000000000',
    'device_type': 'smartphone',
    'brand': 'Samsung',
    'model': 'A54',
    'serial_number': 'IMEI-9',
    'reported_fault': 'الشاشة لا تعمل',
    'status': status,
    'priority': 'high',
    'cost_estimate': '150.00',
    'labor_cost': '80.00',
    'parts_cost': '50.00',
    'total_price': '130.00',
    'paid_amount': '0',
    'payment_status': 'unpaid',
    'warranty_duration_days': 30,
    'parts_used': parts,
  };
}

void main() {
  test('status transitions match the Laravel ticket workflow', () {
    expect(nextMaintenanceStatuses('received'), [
      'diagnosing',
      'quoted',
      'in_progress',
      'cancelled',
      'unrepairable',
    ]);
    expect(
      nextMaintenanceStatuses('ready_for_pickup'),
      containsAll(['delivered', 'cancelled']),
    );
    expect(nextMaintenanceStatuses('delivered'), isEmpty);
    expect(nextMaintenanceStatuses('cancelled'), isEmpty);

    final ticket = MaintenanceTicket.fromJson({
      'id': 1,
      'ticket_number': 'MT-1',
      'customer': {'id': 3, 'name': 'ليلى', 'phone': '011'},
      'brand': 'Apple',
      'model': 'iPhone',
      'reported_fault': 'بطارية',
      'status': 'diagnosing',
      'partsUsed': [
        {'id': 4, 'part_name': 'بطارية', 'quantity': '1', 'unit_price': 200},
      ],
    });
    expect(ticket.customerName, 'ليلى');
    expect(ticket.customerPhone, '011');
    expect(ticket.parts.single.partName, 'بطارية');
    expect(ticket.parts.single.subtotalPrice, 200);

    final fromTicket = WarrantyCheck.fromEnvelope({
      'found': true,
      'is_valid': false,
      'status': 'expired',
      'days_remaining': 0,
      'message': 'الضمان منتهي',
      'data': {
        'source': 'maintenance_ticket',
        'ticket_number': 'MT-3',
        'device': 'Samsung A54',
        'serial_number': 'IMEI',
        'customer_name': 'ليلى',
        'warranty_expires_at': '2020-01-01',
      },
    });
    expect(fromTicket.warrantyId, isNull);
    expect(fromTicket.productName, 'Samsung A54');
    expect(fromTicket.ticketNumber, 'MT-3');
    expect(fromTicket.isValid, isFalse);

    final missing = WarrantyCheck.fromEnvelope({
      'found': false,
      'is_valid': false,
      'message': 'لم يتم العثور على ضمان',
      'data': null,
    });
    expect(missing.found, isFalse);
    expect(missing.warrantyId, isNull);
  });

  test(
    'maintenance and warranty writes use the existing Laravel routes',
    () async {
      final mock = MockClient((request) async {
        expect(request.headers['Authorization'], 'Bearer tok');
        expect(request.headers['X-Tenant-ID'], '7');
        final path = request.url.path;
        final method = request.method;

        if (path.endsWith('/maintenance-tickets/stats') && method == 'GET') {
          return jsonResponse({
            'success': true,
            'data': {
              'total': 2,
              'received': 1,
              'in_progress': 1,
              'total_revenue': '40.50',
            },
          }, 200);
        }
        if (path.endsWith('/maintenance-tickets') && method == 'GET') {
          expect(request.url.queryParameters['search'], 'MT');
          expect(request.url.queryParameters['status'], 'received');
          return jsonResponse({
            'success': true,
            'data': [ticketJson()],
            'count': 1,
          }, 200);
        }
        if (path.endsWith('/maintenance-tickets') && method == 'POST') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['customer_name'], 'سارة');
          expect(body['customer_phone'], '01011111111');
          expect(body['brand'], 'Xiaomi');
          expect(body['model'], 'Note');
          expect(body['reported_fault'], 'لا يشحن');
          expect(body['device_type'], 'smartphone');
          expect(body['priority'], 'urgent');
          return jsonResponse({
            'success': true,
            'message': 'تم استلام الجهاز',
            'data': {
              ...ticketJson(),
              'customer_name': 'سارة',
              'ticket_number': 'MT-20',
              'priority': 'urgent',
            },
          }, 201);
        }
        if (path.endsWith('/maintenance-tickets/9/status') &&
            method == 'POST') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          if (body['status'] == 'delivered') {
            return jsonResponse({
              'success': false,
              'message': 'لا يمكن الانتقال من حالة (received) إلى حالة (delivered) مباشرة.',
            }, 422);
          }
          expect(body['status'], 'diagnosing');
          return jsonResponse({
            'success': true,
            'data': ticketJson(status: 'diagnosing'),
          }, 200);
        }
        if (path.endsWith('/maintenance-tickets/9/parts') && method == 'POST') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['part_name'], 'شاشة');
          expect(body['quantity'], 1);
          expect(body['unit_price'], 50);
          return jsonResponse({
            'success': true,
            'data': {
              'part': {
                'id': 3,
                'part_name': 'شاشة',
                'quantity': 1,
                'unit_price': 50,
                'subtotal_price': 50,
              },
              'ticket': ticketJson(
                parts: [
                  {
                    'id': 3,
                    'part_name': 'شاشة',
                    'quantity': 1,
                    'unit_price': 50,
                    'subtotal_price': 50,
                  },
                ],
              ),
            },
          }, 201);
        }
        if (path.endsWith('/maintenance-tickets/9/parts/3') &&
            method == 'DELETE') {
          return jsonResponse({'success': true, 'data': ticketJson()}, 200);
        }
        if (path.endsWith('/maintenance-tickets/9') && method == 'GET') {
          return jsonResponse({'success': true, 'data': ticketJson()}, 200);
        }
        if (path.endsWith('/warranties/check') && method == 'GET') {
          expect(request.url.queryParameters['query'], 'IMEI-9');
          return jsonResponse({
            'success': true,
            'found': true,
            'is_valid': true,
            'status': 'active',
            'days_remaining': 12,
            'message': 'الضمان سارٍ وصالح (متبقي 12 يوم)',
            'data': {
              'id': 4,
              'serial_number': 'IMEI-9',
              'product_name': 'شاشة',
              'status': 'active',
              'customer_name': 'أحمد',
              'end_date': '2027-01-01',
            },
          }, 200);
        }
        if (path.endsWith('/warranties/policies') && method == 'GET') {
          return jsonResponse({
            'success': true,
            'data': [
              {
                'id': 1,
                'name': 'أساسي',
                'duration_days': 30,
                'coverage_type': 'full',
                'is_active': true,
                'warranties_count': 2,
              },
            ],
          }, 200);
        }
        if (path.endsWith('/warranties/policies') && method == 'POST') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['name'], 'ذهبي');
          expect(body['duration_days'], 90);
          expect(body['coverage_type'], 'parts_only');
          expect(body['is_active'], true);
          return jsonResponse({
            'success': true,
            'data': {
              'id': 2,
              'name': 'ذهبي',
              'duration_days': 90,
              'coverage_type': 'parts_only',
              'is_active': true,
            },
          }, 201);
        }
        if (path.endsWith('/warranties/4/claim') && method == 'POST') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['defect_description'], 'لا يعمل');
          expect(body['create_maintenance_ticket'], true);
          return jsonResponse({
            'success': true,
            'message': 'تم تسجيل مطالبة الضمان بنجاح',
            'data': {
              'warranty': {
                'id': 4,
                'serial_number': 'IMEI-9',
                'product_name': 'شاشة',
                'status': 'active',
                'claims_count': 1,
              },
              'ticket': {'id': 11, 'ticket_number': 'MT-11'},
            },
          }, 200);
        }
        if (path.endsWith('/warranties') && method == 'GET') {
          return jsonResponse({
            'success': true,
            'data': [
              {
                'id': 4,
                'serial_number': 'IMEI-9',
                'product': {'id': 8, 'name': 'شاشة'},
                'status': 'active',
                'customer_name': 'أحمد',
                'claims_count': 0,
              },
            ],
          }, 200);
        }
        if (path.endsWith('/warranties') && method == 'POST') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['serial_number'], 'IMEI-2');
          expect(body['product_name'], 'بطارية');
          expect(body['start_date'], '2026-12-18');
          expect(body['duration_days'], 30);
          return jsonResponse({
            'success': true,
            'data': {
              'id': 6,
              'serial_number': 'IMEI-2',
              'product_name': 'بطارية',
              'status': 'active',
              'start_date': '2026-12-18',
            },
          }, 201);
        }
        return jsonResponse({'message': 'unexpected $method $path'}, 500);
      });

      final api = MaintenanceClient(http: clientFor(mock));
      final stats = await api.stats();
      expect(stats.total, 2);
      expect(stats.inProgress, 1);
      expect(stats.totalRevenue, 40.5);

      final rows = await api.listTickets(search: 'MT', status: 'received');
      expect(rows.single.ticketNumber, 'MT-9');
      expect(rows.single.priority, 'high');
      expect(rows.single.totalPrice, 130);

      final created = await api.createTicket(
        const MaintenanceTicketDraft(
          customerName: 'سارة',
          customerPhone: '01011111111',
          brand: 'Xiaomi',
          model: 'Note',
          reportedFault: 'لا يشحن',
          priority: 'urgent',
        ),
      );
      expect(created.ticketNumber, 'MT-20');

      final shown = await api.getTicket(9);
      expect(shown.serialNumber, 'IMEI-9');

      final diagnosing = await api.updateTicketStatus(9, status: 'diagnosing');
      expect(diagnosing.status, 'diagnosing');
      expect(
        () => api.updateTicketStatus(9, status: 'delivered'),
        throwsA(
          isA<MuqtarenApiException>().having(
            (error) => error.message,
            'message',
            contains('لا يمكن الانتقال'),
          ),
        ),
      );

      final withPart = await api.addPart(
        9,
        const MaintenancePartDraft(
          partName: 'شاشة',
          quantity: 1,
          unitPrice: 50,
        ),
      );
      expect(withPart.parts.single.partName, 'شاشة');
      final cleared = await api.removePart(9, 3);
      expect(cleared.parts, isEmpty);

      final check = await api.checkWarranty('IMEI-9');
      expect(check.found, isTrue);
      expect(check.isValid, isTrue);
      expect(check.warrantyId, 4);
      expect(check.daysRemaining, 12);
      expect(check.productName, 'شاشة');
      expect(() => api.checkWarranty('  '), throwsA(isA<MuqtarenApiException>()));

      final warranties = await api.listWarranties();
      expect(warranties.single.productName, 'شاشة');
      final certificate = await api.createWarranty(
        const WarrantyDraft(
          serialNumber: 'IMEI-2',
          productName: 'بطارية',
          startDate: '2026-12-18',
          durationDays: 30,
        ),
      );
      expect(certificate.id, 6);

      final claim = await api.claimWarranty(4, defectDescription: 'لا يعمل');
      expect(claim.warranty.claimsCount, 1);
      expect(claim.ticketNumber, 'MT-11');

      final policies = await api.listPolicies();
      expect(policies.single.name, 'أساسي');
      expect(policies.single.warrantiesCount, 2);
      final policy = await api.createPolicy(
        const WarrantyPolicyDraft(
          name: 'ذهبي',
          durationDays: 90,
          coverageType: 'parts_only',
        ),
      );
      expect(policy.coverageType, 'parts_only');
    },
  );
}
