import 'package:muqtaren_api/muqtaren_api.dart';

String maintenanceStatusLabel(String status) {
  return switch (status) {
    'received' => 'تم الاستلام',
    'diagnosing' => 'قيد الفحص',
    'quoted' => 'عرض السعر',
    'approved' => 'تمت الموافقة',
    'in_progress' => 'جاري الإصلاح',
    'ready_for_pickup' => 'جاهز للاستلام',
    'delivered' => 'تم التسليم',
    'unrepairable' => 'تعذر الإصلاح',
    'cancelled' => 'ملغاة',
    _ => status,
  };
}

String maintenanceDeviceLabel(String type) {
  return switch (type) {
    'smartphone' => 'هاتف',
    'tablet' => 'جهاز لوحي',
    'laptop' => 'لابتوب',
    'desktop' => 'كمبيوتر',
    'printer' => 'طابعة',
    'pos_terminal' => 'جهاز كاشير',
    'appliance' => 'جهاز منزلي',
    'other' => 'أخرى',
    _ => type,
  };
}

String maintenancePriorityLabel(String priority) {
  return switch (priority) {
    'low' => 'منخفض',
    'normal' => 'عادي',
    'high' => 'مرتفع',
    'urgent' => 'عاجل',
    _ => priority,
  };
}

String warrantyStatusLabel(String status) {
  return switch (status) {
    'active' => 'ساري',
    'expired' => 'منتهي',
    'voided' => 'ملغى',
    'claimed' => 'مطالب به',
    _ => status,
  };
}

String warrantyCoverageLabel(String coverage) {
  return switch (coverage) {
    'full' => 'تغطية كاملة',
    'parts_only' => 'قطع فقط',
    'labor_only' => 'أجور فقط',
    _ => coverage,
  };
}

String maintenancePaymentLabel(String status) {
  return switch (status) {
    'paid' => 'مدفوع',
    'partial' => 'مدفوع جزئياً',
    'unpaid' => 'غير مدفوع',
    _ => status,
  };
}

/// Next workflow buttons, using the same transitions as the Laravel model.
List<String> maintenanceStatusActions(String current) {
  return nextMaintenanceStatuses(current);
}
