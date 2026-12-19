import 'package:http/http.dart' as net;

import '../json_helpers.dart';
import 'muqtaren_http.dart';

/// Laravel `zip_file` max is 51200 KB.
const bulkMediaZipMaxBytes = 50 * 1024 * 1024;

/// Laravel `csv_file` max is 5120 KB.
const bulkMediaCsvMaxBytes = 5 * 1024 * 1024;

/// Same sample rows as the web bulk-media page, including the UTF-8 BOM.
const bulkMediaCsvTemplate =
    '\uFEFFsku,product_barcode,unit_barcode,unit_name,image,is_primary\n'
    'PEPSI-330,628100001001,628100001001,قطعة,628100001001.jpg,true\n'
    'PEPSI-330,628100001001,628100001024,كرتونة,PEPSI-330__كرتونة.webp,true\n'
    'WATER-500,628100002001,,,https://cdn.example.com/water-500.png,true\n';

/// `POST /api/products/media/bulk-import` — ZIP and/or CSV, with dry-run.
abstract class BulkMediaApi {
  Future<BulkMediaReport> bulkImportMedia({
    List<int>? zipBytes,
    String? zipFilename,
    List<int>? csvBytes,
    String? csvFilename,
    required bool dryRun,
  });
}

class BulkMediaSummary {
  const BulkMediaSummary({
    required this.total,
    required this.matchedUnits,
    required this.matchedProducts,
    required this.unmatched,
    required this.rejected,
    required this.imported,
  });

  final int total;
  final int matchedUnits;
  final int matchedProducts;
  final int unmatched;
  final int rejected;
  final int imported;

  factory BulkMediaSummary.fromJson(Map<String, dynamic> json) {
    return BulkMediaSummary(
      total: asInt(json['total']) ?? 0,
      matchedUnits: asInt(json['matched_units']) ?? asInt(json['matchedUnits']) ?? 0,
      matchedProducts:
          asInt(json['matched_products']) ?? asInt(json['matchedProducts']) ?? 0,
      unmatched: asInt(json['unmatched']) ?? 0,
      rejected: asInt(json['rejected']) ?? 0,
      imported: asInt(json['imported']) ?? 0,
    );
  }
}

class BulkMediaItem {
  const BulkMediaItem({
    required this.source,
    required this.status,
    this.targetType,
    this.productId,
    this.productName,
    this.unitId,
    this.unitName,
    this.url,
    this.reason,
  });

  final String source;
  final String status;
  final String? targetType;
  final int? productId;
  final String? productName;
  final int? unitId;
  final String? unitName;
  final String? url;
  final String? reason;

  factory BulkMediaItem.fromJson(Map<String, dynamic> json) {
    final target = json['target_type'] ?? json['targetType'];
    final reason = json['reason']?.toString();
    return BulkMediaItem(
      source: (json['source'] ?? '').toString(),
      status: (json['status'] ?? '').toString(),
      targetType: target?.toString(),
      productId: asInt(json['product_id']) ?? asInt(json['productId']),
      productName: json['product_name']?.toString() ?? json['productName']?.toString(),
      unitId: asInt(json['unit_id']) ?? asInt(json['unitId']),
      unitName: json['unit_name']?.toString() ?? json['unitName']?.toString(),
      url: json['url']?.toString(),
      reason: reason == null || reason.isEmpty ? null : reason,
    );
  }
}

class BulkMediaReport {
  const BulkMediaReport({
    required this.dryRun,
    required this.summary,
    required this.items,
  });

  final bool dryRun;
  final BulkMediaSummary summary;
  final List<BulkMediaItem> items;

  factory BulkMediaReport.fromJson(Map<String, dynamic> json) {
    if (json['status']?.toString() == 'error') {
      throw MuqtarenApiException(
        statusCode: 422,
        message: (json['message'] ?? 'تعذر معالجة ملفات الاستيراد').toString(),
      );
    }
    final rawItems = json['items'];
    final items = <BulkMediaItem>[];
    if (rawItems is List) {
      for (final row in rawItems) {
        if (row is Map) items.add(BulkMediaItem.fromJson(jsonMap(row)));
      }
    }
    return BulkMediaReport(
      dryRun: asBool(json['dry_run'] ?? json['dryRun']),
      summary: BulkMediaSummary.fromJson(jsonMap(json['summary'])),
      items: items,
    );
  }
}

/// Basename plus an allowed extension. Rejects path segments.
String bulkMediaFilename(String raw, {required bool zip}) {
  var name = raw.trim();
  final slash = name.lastIndexOf(RegExp(r'[/\\]'));
  if (slash >= 0) name = name.substring(slash + 1);
  if (name.isEmpty || name == '.' || name == '..' || name.contains('..')) {
    throw MuqtarenApiException(statusCode: 422, message: 'اسم الملف غير صالح');
  }
  final dot = name.lastIndexOf('.');
  final ext = dot < 0 ? '' : name.substring(dot + 1).toLowerCase();
  final allowed = zip ? const {'zip'} : const {'csv', 'txt'};
  if (!allowed.contains(ext)) {
    throw MuqtarenApiException(
      statusCode: 422,
      message: zip ? 'يُقبل أرشيف ZIP فقط' : 'يُقبل ملف CSV فقط',
    );
  }
  return name;
}

/// Shared by [ProductAdminClient]. Kept here so the wire rules stay with the DTO.
List<MuqtarenUploadPart> bulkMediaParts({
  List<int>? zipBytes,
  String? zipFilename,
  List<int>? csvBytes,
  String? csvFilename,
}) {
  final files = <MuqtarenUploadPart>[];
  final zipName = zipFilename?.trim() ?? '';
  if (zipBytes != null || zipName.isNotEmpty) {
    if (zipBytes == null || zipName.isEmpty) {
      throw MuqtarenApiException(statusCode: 422, message: 'أرشيف ZIP غير مكتمل');
    }
    if (zipBytes.isEmpty) {
      throw MuqtarenApiException(statusCode: 422, message: 'أرشيف ZIP فارغ');
    }
    if (zipBytes.length > bulkMediaZipMaxBytes) {
      throw MuqtarenApiException(
        statusCode: 422,
        message: 'أرشيف ZIP أكبر من 50 ميغابايت',
      );
    }
    files.add(
      MuqtarenUploadPart(
        field: 'zip_file',
        filename: bulkMediaFilename(zipName, zip: true),
        bytes: zipBytes,
        contentType: net.MediaType('application', 'zip'),
      ),
    );
  }

  final csvName = csvFilename?.trim() ?? '';
  if (csvBytes != null || csvName.isNotEmpty) {
    if (csvBytes == null || csvName.isEmpty) {
      throw MuqtarenApiException(statusCode: 422, message: 'ملف CSV غير مكتمل');
    }
    if (csvBytes.isEmpty) {
      throw MuqtarenApiException(statusCode: 422, message: 'ملف CSV فارغ');
    }
    if (csvBytes.length > bulkMediaCsvMaxBytes) {
      throw MuqtarenApiException(
        statusCode: 422,
        message: 'ملف CSV أكبر من 5 ميغابايت',
      );
    }
    files.add(
      MuqtarenUploadPart(
        field: 'csv_file',
        filename: bulkMediaFilename(csvName, zip: false),
        bytes: csvBytes,
        contentType: net.MediaType('text', 'csv'),
      ),
    );
  }

  if (files.isEmpty) {
    throw MuqtarenApiException(
      statusCode: 422,
      message: 'يرجى إرفاق أرشيف ZIP أو ملف CSV للاستيراد.',
    );
  }
  return files;
}
