import 'dart:io';

import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:path/path.dart' as p;

part 'mo7i_sync_database.g.dart';

/// Canonical Drift table for durable SyncQueue rows (ADR 0004 / #124).
class SyncQueueEntries extends Table {
  TextColumn get eventId => text()();
  IntColumn get tenantId => integer()();
  TextColumn get terminalId => text()();
  TextColumn get eventType => text()();
  TextColumn get payloadJson => text()();
  TextColumn get status => text()();
  IntColumn get retryCount => integer().withDefault(const Constant(0))();
  TextColumn get errorMessage => text().nullable()();
  TextColumn get createdAt => text()();
  TextColumn get syncedAt => text().nullable()();

  @override
  Set<Column<Object>> get primaryKey => {eventId};
}

@DriftDatabase(tables: [SyncQueueEntries])
class Mo7iSyncDatabase extends _$Mo7iSyncDatabase {
  Mo7iSyncDatabase(super.executor);

  @override
  int get schemaVersion => 1;

  /// Opens (or creates) a SQLite file at [file].
  factory Mo7iSyncDatabase.file(File file) {
    return Mo7iSyncDatabase(
      LazyDatabase(() async {
        final parent = file.parent;
        if (!parent.existsSync()) {
          parent.createSync(recursive: true);
        }
        return NativeDatabase.createInBackground(file);
      }),
    );
  }

  /// In-process SQLite; does not survive process restart (useful for smoke tests).
  factory Mo7iSyncDatabase.memory() {
    return Mo7iSyncDatabase(NativeDatabase.memory());
  }

  /// Default DB file name under an app documents / support directory.
  static const defaultFileName = 'mo7i_sync.sqlite';

  /// Joins [directoryPath] with [defaultFileName] (or [fileName]).
  static String pathInDirectory(
    String directoryPath, {
    String fileName = defaultFileName,
  }) =>
      p.join(directoryPath, fileName);
}
