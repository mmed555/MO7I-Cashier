import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

class RbacRole {
  const RbacRole({
    required this.id,
    required this.nameAr,
    required this.nameEn,
    this.description,
    this.isActive = true,
    this.isSystem = false,
    this.permissionsCount = 0,
    this.totalActions = 0,
  });

  final int id;
  final String nameAr;
  final String nameEn;
  final String? description;
  final bool isActive;
  final bool isSystem;
  final int permissionsCount;
  final int totalActions;

  factory RbacRole.fromJson(Map<String, dynamic> json) {
    return RbacRole(
      id: asInt(json['id']) ?? 0,
      nameAr: (json['name_ar'] ?? json['name'] ?? 'دور').toString(),
      nameEn: (json['name_en'] ?? '').toString(),
      description: json['description']?.toString(),
      isActive: asBool(json['is_active'], fallback: true),
      isSystem: asBool(json['is_system']),
      permissionsCount: asInt(json['permissions_count']) ?? 0,
      totalActions: asInt(json['total_actions']) ?? 0,
    );
  }
}

class RbacPermission {
  const RbacPermission({
    required this.actionCode,
    required this.actionNameAr,
    required this.categoryAr,
    required this.isAllowed,
    this.description,
    this.requiresSupervisorOverride = false,
  });

  final String actionCode;
  final String actionNameAr;
  final String categoryAr;
  final String? description;
  final bool isAllowed;
  final bool requiresSupervisorOverride;

  RbacPermission copyWith({bool? isAllowed}) {
    return RbacPermission(
      actionCode: actionCode,
      actionNameAr: actionNameAr,
      categoryAr: categoryAr,
      isAllowed: isAllowed ?? this.isAllowed,
      description: description,
      requiresSupervisorOverride: requiresSupervisorOverride,
    );
  }

  factory RbacPermission.fromJson(Map<String, dynamic> json) {
    return RbacPermission(
      actionCode: (json['action_code'] ?? '').toString(),
      actionNameAr: (json['action_name_ar'] ?? json['action_code'] ?? 'إجراء')
          .toString(),
      categoryAr: (json['category_ar'] ?? json['category'] ?? 'عام').toString(),
      description: json['description']?.toString(),
      isAllowed: asBool(json['is_allowed']),
      requiresSupervisorOverride: asBool(json['requires_supervisor_override']),
    );
  }
}

class RoleDraft {
  const RoleDraft({
    required this.nameAr,
    required this.nameEn,
    this.description,
  });

  final String nameAr;
  final String nameEn;
  final String? description;

  Map<String, Object?> toJson() {
    return {
      'name_ar': nameAr.trim(),
      'name_en': nameEn.trim(),
      if (description != null && description!.trim().isNotEmpty)
        'description': description!.trim(),
      'is_active': true,
    };
  }
}

/// Roles and action permissions on `GET/POST /api/rbac/*`.
abstract class RbacApi {
  Future<List<RbacRole>> roles();
  Future<RbacRole> createRole(RoleDraft draft);
  Future<void> deleteRole(int id);
  Future<List<RbacPermission>> permissions(int roleId);
  Future<void> toggle({
    required int roleId,
    required String actionCode,
    required bool isAllowed,
  });
}

class RbacClient implements RbacApi {
  RbacClient({required this.http});

  RbacClient.fromSession({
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
  Future<List<RbacRole>> roles() async {
    final decoded = await http.getJson('/rbac/roles');
    return unwrapObjectList(decoded).map(RbacRole.fromJson).toList();
  }

  @override
  Future<RbacRole> createRole(RoleDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/rbac/roles',
      jsonBody: draft.toJson(),
    );
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed role payload',
      );
    }
    return RbacRole.fromJson(map);
  }

  @override
  Future<void> deleteRole(int id) async {
    await http.sendJson('DELETE', '/rbac/roles/$id');
  }

  @override
  Future<List<RbacPermission>> permissions(int roleId) async {
    final decoded = await http.getJson('/rbac/roles/$roleId/permissions');
    return unwrapObjectList(decoded).map(RbacPermission.fromJson).toList();
  }

  @override
  Future<void> toggle({
    required int roleId,
    required String actionCode,
    required bool isAllowed,
  }) async {
    await http.sendJson(
      'POST',
      '/rbac/toggle',
      jsonBody: {
        'role_id': roleId,
        'action_code': actionCode,
        'is_allowed': isAllowed,
      },
    );
  }
}
