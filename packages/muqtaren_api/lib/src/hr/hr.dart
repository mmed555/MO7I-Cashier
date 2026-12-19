import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

String? _text(Object? value) {
  if (value == null) return null;
  final text = value.toString().trim();
  return text.isEmpty ? null : text;
}

String? _employeeName(Map<String, dynamic> json) {
  final direct = _text(json['employee_name']);
  if (direct != null) return direct;
  return _text(relationText(json['employee']));
}

class AttendanceLogEntry {
  const AttendanceLogEntry({
    required this.id,
    required this.employeeId,
    required this.date,
    required this.status,
    this.employeeName,
    this.clockIn,
    this.clockOut,
    this.lateMinutes = 0,
    this.overtimeMinutes = 0,
    this.workHours = 0,
    this.notes,
  });

  final int id;
  final int employeeId;
  final String? employeeName;
  final String date;
  final String? clockIn;
  final String? clockOut;
  final String status;
  final int lateMinutes;
  final int overtimeMinutes;
  final double workHours;
  final String? notes;

  factory AttendanceLogEntry.fromJson(Map<String, dynamic> json) {
    return AttendanceLogEntry(
      id: asInt(json['id']) ?? 0,
      employeeId: asInt(json['employee_id']) ?? asInt(json['employeeId']) ?? 0,
      employeeName: _employeeName(json),
      date: (json['date'] ?? '').toString(),
      clockIn: _text(json['clock_in'] ?? json['clockIn']),
      clockOut: _text(json['clock_out'] ?? json['clockOut']),
      status: (json['status'] ?? 'present').toString(),
      lateMinutes:
          asInt(json['late_minutes']) ?? asInt(json['lateMinutes']) ?? 0,
      overtimeMinutes:
          asInt(json['overtime_minutes']) ??
          asInt(json['overtimeMinutes']) ??
          0,
      workHours:
          asDouble(json['work_hours']) ?? asDouble(json['workHours']) ?? 0,
      notes: _text(json['notes']),
    );
  }
}

class AttendanceSummary {
  const AttendanceSummary({
    this.month = 0,
    this.year = 0,
    this.totalRecords = 0,
    this.presentCount = 0,
    this.lateCount = 0,
    this.absentCount = 0,
    this.totalLateMinutes = 0,
    this.totalOvertimeMinutes = 0,
    this.totalWorkHours = 0,
  });

  final int month;
  final int year;
  final int totalRecords;
  final int presentCount;
  final int lateCount;
  final int absentCount;
  final int totalLateMinutes;
  final int totalOvertimeMinutes;
  final double totalWorkHours;

  factory AttendanceSummary.fromJson(Map<String, dynamic> json) {
    final stats = jsonMap(json['stats']);
    return AttendanceSummary(
      month: asInt(json['month']) ?? 0,
      year: asInt(json['year']) ?? 0,
      totalRecords: asInt(stats['total_records']) ?? 0,
      presentCount: asInt(stats['present_count']) ?? 0,
      lateCount: asInt(stats['late_count']) ?? 0,
      absentCount: asInt(stats['absent_count']) ?? 0,
      totalLateMinutes: asInt(stats['total_late_minutes']) ?? 0,
      totalOvertimeMinutes: asInt(stats['total_overtime_minutes']) ?? 0,
      totalWorkHours: asDouble(stats['total_work_hours']) ?? 0,
    );
  }
}

class EmployeeAdvanceRecord {
  const EmployeeAdvanceRecord({
    required this.id,
    required this.employeeId,
    required this.amount,
    required this.status,
    this.employeeName,
    this.advanceNumber,
    this.deductionMonth,
    this.safeId,
    this.notes,
  });

  final int id;
  final int employeeId;
  final String? employeeName;
  final String? advanceNumber;
  final double amount;
  final String? deductionMonth;
  final String status;
  final int? safeId;
  final String? notes;

  bool get canDisburse => status == 'pending';
  bool get canReject => status == 'pending';

  factory EmployeeAdvanceRecord.fromJson(Map<String, dynamic> json) {
    return EmployeeAdvanceRecord(
      id: asInt(json['id']) ?? 0,
      employeeId: asInt(json['employee_id']) ?? 0,
      employeeName: _employeeName(json),
      advanceNumber: _text(json['advance_number']),
      amount: asDouble(json['amount']) ?? 0,
      deductionMonth: _text(json['deduction_month']),
      status: (json['status'] ?? 'pending').toString(),
      safeId: asInt(json['safe_id']),
      notes: _text(json['notes']),
    );
  }
}

class PayrollRecordEntry {
  const PayrollRecordEntry({
    required this.id,
    required this.employeeId,
    required this.month,
    required this.year,
    required this.netSalary,
    required this.paymentStatus,
    this.employeeName,
    this.payrollNumber,
    this.baseSalary = 0,
    this.allowances = 0,
    this.overtimeAmount = 0,
    this.deductions = 0,
    this.latePenalties = 0,
    this.advancesDeducted = 0,
  });

  final int id;
  final int employeeId;
  final String? employeeName;
  final String? payrollNumber;
  final int month;
  final int year;
  final double baseSalary;
  final double allowances;
  final double overtimeAmount;
  final double deductions;
  final double latePenalties;
  final double advancesDeducted;
  final double netSalary;
  final String paymentStatus;

  bool get isPaid => paymentStatus == 'paid';
  bool get canApprove => paymentStatus == 'draft';

  factory PayrollRecordEntry.fromJson(Map<String, dynamic> json) {
    return PayrollRecordEntry(
      id: asInt(json['id']) ?? 0,
      employeeId: asInt(json['employee_id']) ?? 0,
      employeeName: _employeeName(json),
      payrollNumber: _text(json['payroll_number']),
      month: asInt(json['month']) ?? 0,
      year: asInt(json['year']) ?? 0,
      baseSalary: asDouble(json['base_salary']) ?? 0,
      allowances: asDouble(json['allowances']) ?? 0,
      overtimeAmount: asDouble(json['overtime_amount']) ?? 0,
      deductions: asDouble(json['deductions']) ?? 0,
      latePenalties: asDouble(json['late_penalties']) ?? 0,
      advancesDeducted: asDouble(json['advances_deducted']) ?? 0,
      netSalary: asDouble(json['net_salary']) ?? 0,
      paymentStatus: (json['payment_status'] ?? 'draft').toString(),
    );
  }
}

class PayrollStats {
  const PayrollStats({
    this.totalNetPayroll = 0,
    this.totalAdvancesDeducted = 0,
    this.paidCount = 0,
    this.pendingCount = 0,
  });

  final double totalNetPayroll;
  final double totalAdvancesDeducted;
  final int paidCount;
  final int pendingCount;

  factory PayrollStats.fromJson(Map<String, dynamic> json) {
    return PayrollStats(
      totalNetPayroll: asDouble(json['total_net_payroll']) ?? 0,
      totalAdvancesDeducted: asDouble(json['total_advances_deducted']) ?? 0,
      paidCount: asInt(json['paid_count']) ?? 0,
      pendingCount: asInt(json['pending_count']) ?? 0,
    );
  }
}

class PayrollList {
  const PayrollList({required this.records, this.stats = const PayrollStats()});

  final List<PayrollRecordEntry> records;
  final PayrollStats stats;
}

class AdvanceDraft {
  const AdvanceDraft({
    required this.employeeId,
    required this.safeId,
    required this.amount,
    required this.deductionMonth,
    this.notes,
  });

  final int employeeId;
  final int safeId;
  final double amount;
  final String deductionMonth;
  final String? notes;

  Map<String, Object?> toJson() {
    return {
      'employee_id': employeeId,
      'safe_id': safeId,
      'amount': amount,
      'deduction_month': deductionMonth,
      if (notes != null && notes!.trim().isNotEmpty) 'notes': notes!.trim(),
    };
  }
}

/// Attendance, advances, and payroll on the existing HR routes.
abstract class HrApi {
  Future<List<AttendanceLogEntry>> attendance({int? employeeId, String? date});
  Future<AttendanceSummary> attendanceSummary({int? month, int? year});
  Future<AttendanceLogEntry> clockIn({required int employeeId});
  Future<AttendanceLogEntry> clockOut({required int employeeId});
  Future<AttendanceLogEntry> storeManualAttendance({
    required int employeeId,
    required String date,
    required String status,
    String? notes,
  });
  Future<List<EmployeeAdvanceRecord>> advances();
  Future<EmployeeAdvanceRecord> requestAdvance(AdvanceDraft draft);
  Future<EmployeeAdvanceRecord> disburseAdvance(int id);
  Future<EmployeeAdvanceRecord> rejectAdvance(int id, {String? notes});
  Future<PayrollList> payroll({int? month, int? year});
  Future<List<PayrollRecordEntry>> generatePayroll({
    required int month,
    required int year,
  });
  Future<PayrollRecordEntry> approvePayroll(int id);
  Future<PayrollRecordEntry> payPayroll(int id, {required int safeId});
}

class HrClient implements HrApi {
  HrClient({required this.http});

  HrClient.fromSession({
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
  Future<List<AttendanceLogEntry>> attendance({
    int? employeeId,
    String? date,
  }) async {
    final query = <String, String>{'per_page': '50'};
    if (employeeId != null) query['employee_id'] = '$employeeId';
    if (date != null && date.isNotEmpty) query['date'] = date;
    final decoded = await http.getJson('/attendance', query: query);
    return unwrapObjectList(decoded).map(AttendanceLogEntry.fromJson).toList();
  }

  @override
  Future<AttendanceSummary> attendanceSummary({int? month, int? year}) async {
    final query = <String, String>{};
    if (month != null) query['month'] = '$month';
    if (year != null) query['year'] = '$year';
    final decoded = await http.getJson('/attendance/summary', query: query);
    final data = jsonMap(jsonMap(decoded)['data']);
    return AttendanceSummary.fromJson(data.isEmpty ? jsonMap(decoded) : data);
  }

  @override
  Future<AttendanceLogEntry> clockIn({required int employeeId}) async {
    final decoded = await http.sendJson(
      'POST',
      '/attendance/clock-in',
      jsonBody: {'employee_id': employeeId},
    );
    return _logOrThrow(decoded);
  }

  @override
  Future<AttendanceLogEntry> clockOut({required int employeeId}) async {
    final decoded = await http.sendJson(
      'POST',
      '/attendance/clock-out',
      jsonBody: {'employee_id': employeeId},
    );
    return _logOrThrow(decoded);
  }

  @override
  Future<AttendanceLogEntry> storeManualAttendance({
    required int employeeId,
    required String date,
    required String status,
    String? notes,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/attendance/manual',
      jsonBody: {
        'employee_id': employeeId,
        'date': date,
        'status': status,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      },
    );
    return _logOrThrow(decoded);
  }

  @override
  Future<List<EmployeeAdvanceRecord>> advances() async {
    final decoded = await http.getJson(
      '/employee-advances',
      query: {'per_page': '50'},
    );
    return unwrapObjectList(decoded)
        .map(EmployeeAdvanceRecord.fromJson)
        .toList();
  }

  @override
  Future<EmployeeAdvanceRecord> requestAdvance(AdvanceDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/employee-advances',
      jsonBody: draft.toJson(),
    );
    return _advanceOrThrow(decoded);
  }

  @override
  Future<EmployeeAdvanceRecord> disburseAdvance(int id) async {
    final decoded = await http.sendJson(
      'POST',
      '/employee-advances/$id/disburse',
    );
    return _advanceOrThrow(decoded);
  }

  @override
  Future<EmployeeAdvanceRecord> rejectAdvance(int id, {String? notes}) async {
    final decoded = await http.sendJson(
      'POST',
      '/employee-advances/$id/reject',
      jsonBody: {
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      },
    );
    return _advanceOrThrow(decoded);
  }

  @override
  Future<PayrollList> payroll({int? month, int? year}) async {
    final query = <String, String>{'per_page': '50'};
    if (month != null) query['month'] = '$month';
    if (year != null) query['year'] = '$year';
    final decoded = await http.getJson('/payroll', query: query);
    final root = jsonMap(decoded);
    return PayrollList(
      records: unwrapObjectList(decoded)
          .map(PayrollRecordEntry.fromJson)
          .toList(),
      stats: PayrollStats.fromJson(jsonMap(root['stats'])),
    );
  }

  @override
  Future<List<PayrollRecordEntry>> generatePayroll({
    required int month,
    required int year,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/payroll/generate',
      jsonBody: {'month': month, 'year': year},
    );
    return unwrapObjectList(decoded).map(PayrollRecordEntry.fromJson).toList();
  }

  @override
  Future<PayrollRecordEntry> approvePayroll(int id) async {
    final decoded = await http.sendJson('POST', '/payroll/$id/approve');
    return _payrollOrThrow(decoded);
  }

  @override
  Future<PayrollRecordEntry> payPayroll(int id, {required int safeId}) async {
    final decoded = await http.sendJson(
      'POST',
      '/payroll/$id/pay',
      jsonBody: {'safe_id': safeId},
    );
    return _payrollOrThrow(decoded);
  }

  AttendanceLogEntry _logOrThrow(Object? decoded) {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed attendance payload',
      );
    }
    return AttendanceLogEntry.fromJson(map);
  }

  EmployeeAdvanceRecord _advanceOrThrow(Object? decoded) {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed advance payload',
      );
    }
    return EmployeeAdvanceRecord.fromJson(map);
  }

  PayrollRecordEntry _payrollOrThrow(Object? decoded) {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed payroll payload',
      );
    }
    return PayrollRecordEntry.fromJson(map);
  }
}

String attendanceStatusLabel(String status) {
  return switch (status) {
    'present' => 'حاضر',
    'late' => 'متأخر',
    'absent' => 'غائب',
    'excused' => 'بعذر',
    'half_day' => 'نصف يوم',
    _ => status,
  };
}

String advanceStatusLabel(String status) {
  return switch (status) {
    'pending' => 'قيد الموافقة',
    'disbursed' => 'مصروفة',
    'deducted' => 'مخصومة',
    'rejected' => 'مرفوضة',
    _ => status,
  };
}

String payrollStatusLabel(String status) {
  return switch (status) {
    'draft' => 'مسودة',
    'approved' => 'معتمد',
    'paid' => 'مصروف',
    _ => status,
  };
}
