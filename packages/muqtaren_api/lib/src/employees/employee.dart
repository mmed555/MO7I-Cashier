import '../json_helpers.dart';

/// Tenant employee from `GET /api/employees` / `{id}`.
class Employee {
  const Employee({
    required this.id,
    required this.name,
    required this.status,
    this.code,
    this.phone,
    this.jobTitle,
    this.department,
    this.username,
    this.hireDate,
    this.baseSalary,
    this.roleName,
    this.notes,
  });

  final int id;
  final String name;
  final String? code;
  final String? phone;
  final String? jobTitle;
  final String? department;
  final String? username;
  final String status;
  final String? hireDate;
  final double? baseSalary;
  final String? roleName;
  final String? notes;

  bool get isActive => status == 'active';

  factory Employee.fromJson(Map<String, dynamic> json) {
    String? roleName;
    final role = json['role'];
    if (role is Map) {
      roleName = (role['name_ar'] ?? role['name'] ?? role['name_en'])?.toString();
    }

    return Employee(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'موظف').toString(),
      code: json['code']?.toString(),
      phone: json['phone']?.toString(),
      jobTitle: (json['job_title'] ?? json['jobTitle'])?.toString(),
      department: json['department']?.toString(),
      username: json['username']?.toString(),
      status: (json['status'] ?? 'active').toString(),
      hireDate: (json['hire_date'] ?? json['hireDate'])?.toString(),
      baseSalary: asDouble(json['base_salary']) ?? asDouble(json['baseSalary']),
      roleName: roleName,
      notes: json['notes']?.toString(),
    );
  }
}
