import 'dart:async';
import 'dart:io';

import 'package:muqtaren_api/muqtaren_api.dart';

String formatQty(double value) {
  return value.toStringAsFixed(value % 1 == 0 ? 0 : 2);
}

String formatMoney(double value) => '${value.toStringAsFixed(2)} ج.م';

String movementTypeLabel(String type) {
  return switch (type) {
    'in' => 'وارد',
    'out' => 'صادر',
    'adjust' => 'تسوية',
    _ => type.isEmpty ? 'حركة' : type,
  };
}

String transferStatusLabel(String status) {
  return switch (status) {
    'pending' => 'بانتظار الموافقة',
    'approved' => 'معتمد',
    'received' => 'مستلم',
    'rejected' => 'مرفوض',
    _ => status,
  };
}

String auditStatusLabel(String status) {
  return switch (status) {
    'in_progress' => 'قيد الجرد',
    'completed' => 'مكتمل',
    _ => status,
  };
}

String auditTypeLabel(String type) {
  return switch (type) {
    'blind' => 'جرد أعمى',
    'guided' => 'جرد موجه',
    _ => type,
  };
}

String wasteReasonLabel(String reason) {
  return switch (reason) {
    'damaged' => 'تالف',
    'expired' => 'منتهي الصلاحية',
    'lost' => 'فاقد',
    'other' => 'أخرى',
    _ => reason,
  };
}

String disposalStatusLabel(String status) {
  return switch (status) {
    'pending' => 'قيد المعالجة',
    'disposed' => 'تم الإتلاف',
    'repaired' => 'تم الإصلاح',
    'written_off' => 'معدوم',
    _ => status,
  };
}

String urgencyLabel(String urgency) {
  return switch (urgency) {
    'critical' => 'حرج',
    'high' => 'مرتفع',
    'medium' => 'متوسط',
    _ => urgency,
  };
}

class AdminFailure {
  const AdminFailure({
    required this.message,
    this.offline = false,
    this.forbidden = false,
  });

  final String message;
  final bool offline;
  final bool forbidden;
}

AdminFailure explainAdminError(Object error) {
  if (error is SocketException) {
    return AdminFailure(message: error.message, offline: true);
  }
  if (error is TimeoutException) {
    return const AdminFailure(
      message: 'انتهت مهلة الاتصال بالخادم',
      offline: true,
    );
  }
  if (error is MuqtarenApiException) {
    return AdminFailure(
      message: error.isUnauthorized
          ? 'غير مصرح — تحقق من الجلسة وصلاحية مدير المتجر'
          : error.message,
      forbidden: error.isUnauthorized,
    );
  }
  final text = error.toString();
  final looksOffline = text.contains('SocketException') ||
      text.contains('Failed host lookup') ||
      text.contains('Connection refused') ||
      text.contains('ClientException');
  return AdminFailure(message: text, offline: looksOffline);
}

DateTime? parseExpiryDate(String? raw) {
  if (raw == null) return null;
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return null;
  return DateTime.tryParse(trimmed);
}

/// Calendar-day bucket for expiry lists. [soonDays] defaults to 30.
enum ExpiryBucket { expired, soon, later }

ExpiryBucket expiryBucket(DateTime expiry, DateTime now, {int soonDays = 30}) {
  final expiryDay = DateTime(expiry.year, expiry.month, expiry.day);
  final today = DateTime(now.year, now.month, now.day);
  if (expiryDay.isBefore(today)) return ExpiryBucket.expired;
  final limit = today.add(Duration(days: soonDays));
  if (!expiryDay.isAfter(limit)) return ExpiryBucket.soon;
  return ExpiryBucket.later;
}

String expiryBucketLabel(ExpiryBucket bucket) {
  return switch (bucket) {
    ExpiryBucket.expired => 'منتهية',
    ExpiryBucket.soon => 'خلال 30 يوماً',
    ExpiryBucket.later => 'لاحقاً',
  };
}

List<CatalogProduct> productsWithExpiry(List<CatalogProduct> products) {
  final dated = products
      .where((product) => parseExpiryDate(product.expiryDate) != null)
      .toList();
  dated.sort((a, b) {
    final left = parseExpiryDate(a.expiryDate)!;
    final right = parseExpiryDate(b.expiryDate)!;
    return left.compareTo(right);
  });
  return dated;
}
