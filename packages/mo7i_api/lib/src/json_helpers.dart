Map<String, dynamic> jsonMap(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return Map<String, dynamic>.from(value);
  return <String, dynamic>{};
}

int? asInt(Object? value) {
  if (value == null) return null;
  if (value is int) return value;
  if (value is num) return value.toInt();
  return int.tryParse(value.toString());
}

double? asDouble(Object? value) {
  if (value == null) return null;
  if (value is double) return value;
  if (value is num) return value.toDouble();
  return double.tryParse(value.toString());
}

bool asBool(Object? value, {bool fallback = false}) {
  if (value == null) return fallback;
  if (value is bool) return value;
  if (value is num) return value != 0;
  final text = value.toString().toLowerCase();
  if (text == 'true' || text == '1') return true;
  if (text == 'false' || text == '0') return false;
  return fallback;
}

/// Unwrap Laravel list envelopes: `{data: [...]}`, `{data: {data: [...]}}`, or a bare list.
List<Map<String, dynamic>> unwrapObjectList(Object? decoded) {
  final rows = <Object?>[];
  if (decoded is Map) {
    final map = Map<String, dynamic>.from(decoded);
    final data = map['data'];
    if (data is Map) {
      final inner = data['data'];
      if (inner is List) {
        rows.addAll(inner);
      } else {
        // Single object under data — treat as one-row list when callers expect lists.
        rows.add(data);
      }
    } else if (data is List) {
      rows.addAll(data);
    }
  } else if (decoded is List) {
    rows.addAll(decoded);
  }

  final out = <Map<String, dynamic>>[];
  for (final row in rows) {
    if (row is Map<String, dynamic>) {
      out.add(row);
    } else if (row is Map) {
      out.add(Map<String, dynamic>.from(row));
    }
  }
  return out;
}

/// Name (or [field]) from a nested Laravel relation, or a plain string.
String relationText(
  Object? raw, {
  String field = 'name',
  String fallback = '',
}) {
  if (raw is Map) {
    final value = raw[field] ?? raw['name_ar'] ?? raw['name'] ?? raw['title'];
    if (value != null && value.toString().isNotEmpty) return value.toString();
  }
  if (raw is String && raw.isNotEmpty) return raw;
  return fallback;
}

/// Unwrap a single Laravel resource: `{data: {...}}` or a bare map.
Map<String, dynamic>? unwrapObject(Object? decoded) {
  if (decoded is Map) {
    final map = Map<String, dynamic>.from(decoded);
    final data = map['data'];
    if (data is Map<String, dynamic>) return data;
    if (data is Map) return Map<String, dynamic>.from(data);
    if (!map.containsKey('status') || map.length > 2) {
      return map;
    }
  }
  return null;
}
