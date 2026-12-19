import 'sanctum_session.dart';

/// Persistence for the merchant Sanctum session.
///
/// Apps implement this with `flutter_secure_storage`. Tests use [MemorySanctumSessionStore].
abstract class SanctumSessionStore {
  Future<SanctumSession?> read();
  Future<void> write(SanctumSession session);
  Future<void> clear();
}

class MemorySanctumSessionStore implements SanctumSessionStore {
  SanctumSession? session;

  @override
  Future<SanctumSession?> read() async => session;

  @override
  Future<void> write(SanctumSession value) async {
    session = value;
  }

  @override
  Future<void> clear() async {
    session = null;
  }
}
