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
  test('bulk media posts zip and csv with dry_run and reads the report', () async {
    final mock = MockClient((request) async {
      expect(request.method, 'POST');
      expect(request.url.path, '/api/products/media/bulk-import');
      expect(request.headers['Authorization'], 'Bearer tok');
      expect(request.headers['X-Tenant-ID'], '4');
      expect(request.headers['content-type'], contains('multipart/form-data'));
      expect(request.body, contains('name="dry_run"'));
      expect(request.body, contains('true'));
      expect(request.body, contains('name="zip_file"'));
      expect(request.body, contains('filename="photos.zip"'));
      expect(request.body, contains('name="csv_file"'));
      expect(request.body, contains('filename="bind.csv"'));
      expect(request.body, contains('PK'));
      return jsonResponse({
        'status': 'success',
        'dry_run': true,
        'summary': {
          'total': 2,
          'matched_units': 1,
          'matched_products': 1,
          'unmatched': 0,
          'rejected': 0,
          'imported': 0,
        },
        'items': [
          {
            'source': '628100001024.jpg',
            'status': 'matched_unit',
            'target_type': 'unit',
            'product_id': 7,
            'product_name': 'بيبسي',
            'unit_id': 3,
            'unit_name': 'كرتونة',
            'url': null,
            'reason': null,
          },
        ],
      });
    });

    final client = ProductAdminClient(
      http: MuqtarenHttpClient(
        baseUrl: 'http://127.0.0.1:8000/api',
        token: 'tok',
        tenantId: 4,
        httpClient: mock,
      ),
    );

    final report = await client.bulkImportMedia(
      zipBytes: [0x50, 0x4B, 0x03, 0x04],
      zipFilename: r'C:\inbox\photos.zip',
      csvBytes: utf8.encode('sku,image\n'),
      csvFilename: '/tmp/bind.csv',
      dryRun: true,
    );

    expect(report.dryRun, isTrue);
    expect(report.summary.matchedUnits, 1);
    expect(report.summary.matchedProducts, 1);
    expect(report.items.single.productName, 'بيبسي');
    expect(report.items.single.unitName, 'كرتونة');
    expect(report.items.single.status, 'matched_unit');
  });

  test('bulk media refuses a request with no files and a bad extension', () {
    expect(
      () => bulkMediaParts(),
      throwsA(
        isA<MuqtarenApiException>().having(
          (error) => error.message,
          'message',
          contains('ZIP'),
        ),
      ),
    );
    expect(
      () => bulkMediaFilename('notes.txt', zip: true),
      throwsA(isA<MuqtarenApiException>()),
    );
    expect(bulkMediaFilename(r'C:\packs\photos.ZIP', zip: true), 'photos.ZIP');
    expect(bulkMediaCsvTemplate, startsWith('\uFEFF'));
    expect(bulkMediaCsvTemplate, contains('unit_barcode'));
  });
}
