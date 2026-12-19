import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

Map<String, dynamic> _top(Object? decoded) {
  if (decoded is Map<String, dynamic>) return decoded;
  if (decoded is Map) return Map<String, dynamic>.from(decoded);
  return {};
}

Map<String, dynamic> _requireMap(Object? decoded, String message) {
  final map = unwrapObject(decoded);
  if (map == null) {
    throw MuqtarenApiException(statusCode: 500, message: message);
  }
  return map;
}

List<Map<String, dynamic>> _mapList(Object? raw) {
  if (raw is! List) return const [];
  final out = <Map<String, dynamic>>[];
  for (final row in raw) {
    if (row is Map<String, dynamic>) {
      out.add(row);
    } else if (row is Map) {
      out.add(Map<String, dynamic>.from(row));
    }
  }
  return out;
}

String? _text(Object? value) {
  if (value == null) return null;
  final text = value.toString().trim();
  return text.isEmpty ? null : text;
}

String? _relation(Object? raw) {
  final text = relationText(raw, fallback: '');
  return text.isEmpty ? null : text;
}

String _name(Map<String, dynamic> json, String field, {String fallback = ''}) {
  final direct = _text(json[field]);
  if (direct != null) return direct;
  return relationText(json['customer'], fallback: fallback);
}

/// Statuses [MaintenanceTicket::canTransitionTo] allows from [current].
List<String> nextMaintenanceStatuses(String current) {
  const closed = {'delivered', 'cancelled', 'unrepairable'};
  if (closed.contains(current)) return const [];
  const forward = <String, List<String>>{
    'received': ['diagnosing', 'quoted', 'in_progress'],
    'diagnosing': ['quoted', 'approved', 'in_progress'],
    'quoted': ['approved', 'in_progress'],
    'approved': ['in_progress', 'ready_for_pickup'],
    'in_progress': ['ready_for_pickup'],
    'ready_for_pickup': ['delivered', 'in_progress'],
  };
  return <String>[
    ...(forward[current] ?? const <String>[]),
    'cancelled',
    'unrepairable',
  ];
}

class MaintenanceStats {
  const MaintenanceStats({
    this.total = 0,
    this.received = 0,
    this.diagnosing = 0,
    this.quoted = 0,
    this.approved = 0,
    this.inProgress = 0,
    this.readyForPickup = 0,
    this.delivered = 0,
    this.unrepairable = 0,
    this.cancelled = 0,
    this.totalRevenue = 0,
  });

  final int total;
  final int received;
  final int diagnosing;
  final int quoted;
  final int approved;
  final int inProgress;
  final int readyForPickup;
  final int delivered;
  final int unrepairable;
  final int cancelled;
  final double totalRevenue;

  factory MaintenanceStats.fromJson(Map<String, dynamic> json) {
    return MaintenanceStats(
      total: asInt(json['total']) ?? 0,
      received: asInt(json['received']) ?? 0,
      diagnosing: asInt(json['diagnosing']) ?? 0,
      quoted: asInt(json['quoted']) ?? 0,
      approved: asInt(json['approved']) ?? 0,
      inProgress: asInt(json['in_progress']) ?? 0,
      readyForPickup: asInt(json['ready_for_pickup']) ?? 0,
      delivered: asInt(json['delivered']) ?? 0,
      unrepairable: asInt(json['unrepairable']) ?? 0,
      cancelled: asInt(json['cancelled']) ?? 0,
      totalRevenue: asDouble(json['total_revenue']) ?? 0,
    );
  }
}

class MaintenancePart {
  const MaintenancePart({
    required this.id,
    required this.partName,
    required this.quantity,
    this.unitPrice = 0,
    this.unitCost = 0,
    this.subtotalPrice = 0,
    this.notes,
  });

  final int id;
  final String partName;
  final double quantity;
  final double unitPrice;
  final double unitCost;
  final double subtotalPrice;
  final String? notes;

  factory MaintenancePart.fromJson(Map<String, dynamic> json) {
    final qty = asDouble(json['quantity']) ?? 0;
    final price = asDouble(json['unit_price']) ?? 0;
    return MaintenancePart(
      id: asInt(json['id']) ?? 0,
      partName: (json['part_name'] ?? 'قطعة').toString(),
      quantity: qty,
      unitPrice: price,
      unitCost: asDouble(json['unit_cost']) ?? 0,
      subtotalPrice: asDouble(json['subtotal_price']) ?? (qty * price),
      notes: _text(json['notes']),
    );
  }
}

class MaintenanceTicket {
  const MaintenanceTicket({
    required this.id,
    required this.ticketNumber,
    required this.customerName,
    required this.customerPhone,
    required this.brand,
    required this.model,
    required this.reportedFault,
    required this.status,
    this.deviceType = 'smartphone',
    this.priority = 'normal',
    this.serialNumber,
    this.diagnosisNotes,
    this.technicianName,
    this.costEstimate = 0,
    this.laborCost = 0,
    this.partsCost = 0,
    this.totalPrice = 0,
    this.paidAmount = 0,
    this.paymentStatus = 'unpaid',
    this.warrantyDurationDays = 0,
    this.warrantyExpiresAt,
    this.notes,
    this.parts = const [],
  });

  final int id;
  final String ticketNumber;
  final String customerName;
  final String customerPhone;
  final String brand;
  final String model;
  final String reportedFault;
  final String status;
  final String deviceType;
  final String priority;
  final String? serialNumber;
  final String? diagnosisNotes;
  final String? technicianName;
  final double costEstimate;
  final double laborCost;
  final double partsCost;
  final double totalPrice;
  final double paidAmount;
  final String paymentStatus;
  final int warrantyDurationDays;
  final String? warrantyExpiresAt;
  final String? notes;
  final List<MaintenancePart> parts;

  factory MaintenanceTicket.fromJson(Map<String, dynamic> json) {
    final partRows = _mapList(json['parts_used'] ?? json['partsUsed']);
    return MaintenanceTicket(
      id: asInt(json['id']) ?? 0,
      ticketNumber: (json['ticket_number'] ?? '').toString(),
      customerName: _name(json, 'customer_name', fallback: 'عميل'),
      customerPhone:
          _text(json['customer_phone']) ??
          _text(
            json['customer'] is Map ? (json['customer'] as Map)['phone'] : null,
          ) ??
          '',
      brand: (json['brand'] ?? '').toString(),
      model: (json['model'] ?? '').toString(),
      reportedFault: (json['reported_fault'] ?? '').toString(),
      status: (json['status'] ?? 'received').toString(),
      deviceType: (json['device_type'] ?? 'smartphone').toString(),
      priority: (json['priority'] ?? 'normal').toString(),
      serialNumber: _text(json['serial_number']),
      diagnosisNotes: _text(json['diagnosis_notes']),
      technicianName:
          _text(json['technician_name']) ?? _relation(json['technician']),
      costEstimate: asDouble(json['cost_estimate']) ?? 0,
      laborCost: asDouble(json['labor_cost']) ?? 0,
      partsCost: asDouble(json['parts_cost']) ?? 0,
      totalPrice: asDouble(json['total_price']) ?? 0,
      paidAmount: asDouble(json['paid_amount']) ?? 0,
      paymentStatus: (json['payment_status'] ?? 'unpaid').toString(),
      warrantyDurationDays: asInt(json['warranty_duration_days']) ?? 0,
      warrantyExpiresAt: _text(json['warranty_expires_at']),
      notes: _text(json['notes']),
      parts: partRows.map(MaintenancePart.fromJson).toList(),
    );
  }
}

class MaintenanceTicketDraft {
  const MaintenanceTicketDraft({
    required this.customerName,
    required this.customerPhone,
    required this.brand,
    required this.model,
    required this.reportedFault,
    this.deviceType = 'smartphone',
    this.priority = 'normal',
    this.serialNumber,
    this.costEstimate,
    this.laborCost,
    this.warrantyDurationDays,
    this.notes,
  });

  final String customerName;
  final String customerPhone;
  final String brand;
  final String model;
  final String reportedFault;
  final String deviceType;
  final String priority;
  final String? serialNumber;
  final double? costEstimate;
  final double? laborCost;
  final int? warrantyDurationDays;
  final String? notes;

  Map<String, dynamic> toJson() => {
    'customer_name': customerName.trim(),
    'customer_phone': customerPhone.trim(),
    'brand': brand.trim(),
    'model': model.trim(),
    'reported_fault': reportedFault.trim(),
    'device_type': deviceType,
    'priority': priority,
    if (serialNumber != null && serialNumber!.trim().isNotEmpty)
      'serial_number': serialNumber!.trim(),
    if (costEstimate != null) 'cost_estimate': costEstimate,
    if (laborCost != null) 'labor_cost': laborCost,
    if (warrantyDurationDays != null)
      'warranty_duration_days': warrantyDurationDays,
    if (notes != null && notes!.trim().isNotEmpty) 'notes': notes!.trim(),
  };
}

class MaintenancePartDraft {
  const MaintenancePartDraft({
    required this.partName,
    required this.quantity,
    this.unitPrice,
    this.unitCost,
    this.notes,
  });

  final String partName;
  final double quantity;
  final double? unitPrice;
  final double? unitCost;
  final String? notes;

  Map<String, dynamic> toJson() => {
    'part_name': partName.trim(),
    'quantity': quantity,
    if (unitPrice != null) 'unit_price': unitPrice,
    if (unitCost != null) 'unit_cost': unitCost,
    if (notes != null && notes!.trim().isNotEmpty) 'notes': notes!.trim(),
  };
}

class ProductWarrantyRecord {
  const ProductWarrantyRecord({
    required this.id,
    required this.serialNumber,
    required this.productName,
    required this.status,
    this.customerName,
    this.customerPhone,
    this.startDate,
    this.endDate,
    this.claimsCount = 0,
    this.invoiceBarcode,
  });

  final int id;
  final String serialNumber;
  final String productName;
  final String status;
  final String? customerName;
  final String? customerPhone;
  final String? startDate;
  final String? endDate;
  final int claimsCount;
  final String? invoiceBarcode;

  factory ProductWarrantyRecord.fromJson(Map<String, dynamic> json) {
    final product = json['product'];
    final productName =
        _text(json['product_name']) ??
        (product is Map ? _text(product['name']) : null) ??
        'صنف';
    return ProductWarrantyRecord(
      id: asInt(json['id']) ?? 0,
      serialNumber: (json['serial_number'] ?? '').toString(),
      productName: productName,
      status: (json['status'] ?? 'active').toString(),
      customerName: _text(json['customer_name']) ?? _relation(json['customer']),
      customerPhone: _text(json['customer_phone']),
      startDate: _text(json['start_date']),
      endDate: _text(json['end_date']),
      claimsCount: asInt(json['claims_count']) ?? 0,
      invoiceBarcode: _text(json['invoice_barcode']),
    );
  }
}

class WarrantyDraft {
  const WarrantyDraft({
    required this.serialNumber,
    required this.startDate,
    required this.productName,
    this.durationDays,
    this.customerName,
    this.customerPhone,
    this.invoiceBarcode,
    this.notes,
  });

  final String serialNumber;
  final String startDate;
  final String productName;
  final int? durationDays;
  final String? customerName;
  final String? customerPhone;
  final String? invoiceBarcode;
  final String? notes;

  Map<String, dynamic> toJson() => {
    'serial_number': serialNumber.trim(),
    'start_date': startDate,
    'product_name': productName.trim(),
    if (durationDays != null) 'duration_days': durationDays,
    if (customerName != null && customerName!.trim().isNotEmpty)
      'customer_name': customerName!.trim(),
    if (customerPhone != null && customerPhone!.trim().isNotEmpty)
      'customer_phone': customerPhone!.trim(),
    if (invoiceBarcode != null && invoiceBarcode!.trim().isNotEmpty)
      'invoice_barcode': invoiceBarcode!.trim(),
    if (notes != null && notes!.trim().isNotEmpty) 'notes': notes!.trim(),
  };
}

class WarrantyCheck {
  const WarrantyCheck({
    required this.found,
    required this.isValid,
    required this.message,
    this.status,
    this.daysRemaining = 0,
    this.warrantyId,
    this.serialNumber,
    this.productName,
    this.customerName,
    this.endDate,
    this.ticketNumber,
  });

  final bool found;
  final bool isValid;
  final String message;
  final String? status;
  final int daysRemaining;
  final int? warrantyId;
  final String? serialNumber;
  final String? productName;
  final String? customerName;
  final String? endDate;
  final String? ticketNumber;

  factory WarrantyCheck.fromEnvelope(Map<String, dynamic> json) {
    final raw = json['data'];
    final data = raw is Map ? Map<String, dynamic>.from(raw) : null;
    final source = data?['source']?.toString();
    final fromTicket = source == 'maintenance_ticket';
    final product = data?['product'];
    return WarrantyCheck(
      found: asBool(json['found']),
      isValid: asBool(json['is_valid'] ?? data?['is_valid']),
      message: (json['message'] ?? '').toString(),
      status: _text(json['status'] ?? data?['status']),
      daysRemaining: asInt(json['days_remaining']) ?? 0,
      warrantyId: fromTicket ? null : asInt(data?['id']),
      serialNumber: _text(data?['serial_number']),
      productName: fromTicket
          ? _text(data?['device'])
          : _text(data?['product_name']) ??
                (product is Map ? _text(product['name']) : null),
      customerName:
          _text(data?['customer_name']) ?? _relation(data?['customer']),
      endDate: _text(data?['end_date'] ?? data?['warranty_expires_at']),
      ticketNumber:
          _text(data?['ticket_number']) ??
          (data?['ticket'] is Map
              ? _text((data!['ticket'] as Map)['ticket_number'])
              : null),
    );
  }
}

class WarrantyClaimResult {
  const WarrantyClaimResult({
    required this.warranty,
    required this.message,
    this.ticketNumber,
  });

  final ProductWarrantyRecord warranty;
  final String message;
  final String? ticketNumber;
}

class WarrantyPolicyRecord {
  const WarrantyPolicyRecord({
    required this.id,
    required this.name,
    required this.durationDays,
    required this.coverageType,
    this.code,
    this.terms,
    this.isActive = true,
    this.warrantiesCount = 0,
  });

  final int id;
  final String name;
  final int durationDays;
  final String coverageType;
  final String? code;
  final String? terms;
  final bool isActive;
  final int warrantiesCount;

  factory WarrantyPolicyRecord.fromJson(Map<String, dynamic> json) {
    return WarrantyPolicyRecord(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? '').toString(),
      durationDays: asInt(json['duration_days']) ?? 0,
      coverageType: (json['coverage_type'] ?? 'full').toString(),
      code: _text(json['code']),
      terms: _text(json['terms_conditions']),
      isActive: asBool(json['is_active'], fallback: true),
      warrantiesCount: asInt(json['warranties_count']) ?? 0,
    );
  }
}

class WarrantyPolicyDraft {
  const WarrantyPolicyDraft({
    required this.name,
    required this.durationDays,
    required this.coverageType,
    this.code,
    this.terms,
    this.isActive = true,
  });

  final String name;
  final int durationDays;
  final String coverageType;
  final String? code;
  final String? terms;
  final bool isActive;

  Map<String, dynamic> toJson() => {
    'name': name.trim(),
    'duration_days': durationDays,
    'coverage_type': coverageType,
    'is_active': isActive,
    if (code != null && code!.trim().isNotEmpty) 'code': code!.trim(),
    if (terms != null && terms!.trim().isNotEmpty)
      'terms_conditions': terms!.trim(),
  };
}

abstract class MaintenanceApi {
  Future<MaintenanceStats> stats();
  Future<List<MaintenanceTicket>> listTickets({
    String? search,
    String? status,
    String? deviceType,
  });
  Future<MaintenanceTicket> getTicket(int id);
  Future<MaintenanceTicket> createTicket(MaintenanceTicketDraft draft);
  Future<MaintenanceTicket> updateTicketStatus(
    int id, {
    required String status,
    String? notes,
    String? diagnosisNotes,
  });
  Future<MaintenanceTicket> addPart(int ticketId, MaintenancePartDraft draft);
  Future<MaintenanceTicket> removePart(int ticketId, int partId);
  Future<WarrantyCheck> checkWarranty(String query);
  Future<List<ProductWarrantyRecord>> listWarranties({
    String? search,
    String? status,
  });
  Future<ProductWarrantyRecord> createWarranty(WarrantyDraft draft);
  Future<WarrantyClaimResult> claimWarranty(
    int id, {
    required String defectDescription,
    bool createTicket = true,
  });
  Future<List<WarrantyPolicyRecord>> listPolicies();
  Future<WarrantyPolicyRecord> createPolicy(WarrantyPolicyDraft draft);
}

MaintenanceTicket _ticketFromWrite(Object? decoded) {
  final top = _top(decoded);
  final data = top['data'];
  if (data is Map && data['ticket'] is Map) {
    return MaintenanceTicket.fromJson(
      Map<String, dynamic>.from(data['ticket'] as Map),
    );
  }
  return MaintenanceTicket.fromJson(
    _requireMap(decoded, 'Malformed maintenance ticket'),
  );
}

class MaintenanceClient implements MaintenanceApi {
  MaintenanceClient({required this.http});

  MaintenanceClient.fromSession({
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
  Future<MaintenanceStats> stats() async {
    final decoded = await http.getJson('/maintenance-tickets/stats');
    return MaintenanceStats.fromJson(
      _requireMap(decoded, 'Malformed maintenance stats'),
    );
  }

  @override
  Future<List<MaintenanceTicket>> listTickets({
    String? search,
    String? status,
    String? deviceType,
  }) async {
    final query = <String, String>{};
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }
    if (status != null && status.isNotEmpty && status != 'all') {
      query['status'] = status;
    }
    if (deviceType != null && deviceType.isNotEmpty && deviceType != 'all') {
      query['device_type'] = deviceType;
    }
    final decoded = await http.getJson(
      '/maintenance-tickets',
      query: query.isEmpty ? null : query,
    );
    return unwrapObjectList(decoded).map(MaintenanceTicket.fromJson).toList();
  }

  @override
  Future<MaintenanceTicket> getTicket(int id) async {
    final decoded = await http.getJson('/maintenance-tickets/$id');
    return MaintenanceTicket.fromJson(
      _requireMap(decoded, 'Malformed maintenance ticket'),
    );
  }

  @override
  Future<MaintenanceTicket> createTicket(MaintenanceTicketDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/maintenance-tickets',
      jsonBody: draft.toJson(),
    );
    return _ticketFromWrite(decoded);
  }

  @override
  Future<MaintenanceTicket> updateTicketStatus(
    int id, {
    required String status,
    String? notes,
    String? diagnosisNotes,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/maintenance-tickets/$id/status',
      jsonBody: {
        'status': status,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
        if (diagnosisNotes != null && diagnosisNotes.trim().isNotEmpty)
          'diagnosis_notes': diagnosisNotes.trim(),
      },
    );
    return _ticketFromWrite(decoded);
  }

  @override
  Future<MaintenanceTicket> addPart(
    int ticketId,
    MaintenancePartDraft draft,
  ) async {
    final decoded = await http.sendJson(
      'POST',
      '/maintenance-tickets/$ticketId/parts',
      jsonBody: draft.toJson(),
    );
    return _ticketFromWrite(decoded);
  }

  @override
  Future<MaintenanceTicket> removePart(int ticketId, int partId) async {
    final decoded = await http.sendJson(
      'DELETE',
      '/maintenance-tickets/$ticketId/parts/$partId',
    );
    return _ticketFromWrite(decoded);
  }

  @override
  Future<WarrantyCheck> checkWarranty(String query) async {
    final value = query.trim();
    if (value.isEmpty) {
      throw MuqtarenApiException(
        statusCode: 422,
        message: 'يرجى إدخال الرقم التسلسلي أو باركود الفاتورة',
      );
    }
    final decoded = await http.getJson(
      '/warranties/check',
      query: {'query': value},
    );
    return WarrantyCheck.fromEnvelope(_top(decoded));
  }

  @override
  Future<List<ProductWarrantyRecord>> listWarranties({
    String? search,
    String? status,
  }) async {
    final query = <String, String>{};
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }
    if (status != null && status.isNotEmpty && status != 'all') {
      query['status'] = status;
    }
    final decoded = await http.getJson(
      '/warranties',
      query: query.isEmpty ? null : query,
    );
    return unwrapObjectList(decoded)
        .map(ProductWarrantyRecord.fromJson)
        .toList();
  }

  @override
  Future<ProductWarrantyRecord> createWarranty(WarrantyDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/warranties',
      jsonBody: draft.toJson(),
    );
    return ProductWarrantyRecord.fromJson(
      _requireMap(decoded, 'Malformed warranty'),
    );
  }

  @override
  Future<WarrantyClaimResult> claimWarranty(
    int id, {
    required String defectDescription,
    bool createTicket = true,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/warranties/$id/claim',
      jsonBody: {
        'defect_description': defectDescription.trim(),
        'create_maintenance_ticket': createTicket,
      },
    );
    final top = _top(decoded);
    final data = top['data'];
    final warrantyRaw = data is Map && data['warranty'] is Map
        ? Map<String, dynamic>.from(data['warranty'] as Map)
        : _requireMap(decoded, 'Malformed warranty claim');
    final ticket = data is Map ? data['ticket'] : null;
    return WarrantyClaimResult(
      warranty: ProductWarrantyRecord.fromJson(warrantyRaw),
      message: (top['message'] ?? 'تم تسجيل مطالبة الضمان').toString(),
      ticketNumber: ticket is Map ? _text(ticket['ticket_number']) : null,
    );
  }

  @override
  Future<List<WarrantyPolicyRecord>> listPolicies() async {
    final decoded = await http.getJson('/warranties/policies');
    return unwrapObjectList(decoded)
        .map(WarrantyPolicyRecord.fromJson)
        .toList();
  }

  @override
  Future<WarrantyPolicyRecord> createPolicy(WarrantyPolicyDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/warranties/policies',
      jsonBody: draft.toJson(),
    );
    return WarrantyPolicyRecord.fromJson(
      _requireMap(decoded, 'Malformed warranty policy'),
    );
  }
}
