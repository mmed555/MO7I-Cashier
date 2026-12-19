import 'package:shared_preferences/shared_preferences.dart';

import 'channel.dart';
import 'version.dart';

abstract interface class UpdateCheckStore {
  Future<DateTime?> lastAttemptAt(UpdateChannel channel);
  Future<void> markAttempt(UpdateChannel channel, DateTime at);
  Future<AppVersion?> dismissed(UpdateChannel channel);
  Future<void> rememberDismissal(UpdateChannel channel, AppVersion version);
}

class MemoryUpdateCheckStore implements UpdateCheckStore {
  final Map<UpdateChannel, DateTime> attempts = {};
  final Map<UpdateChannel, AppVersion> dismissals = {};

  @override
  Future<DateTime?> lastAttemptAt(UpdateChannel channel) async =>
      attempts[channel];

  @override
  Future<void> markAttempt(UpdateChannel channel, DateTime at) async {
    attempts[channel] = at;
  }

  @override
  Future<AppVersion?> dismissed(UpdateChannel channel) async =>
      dismissals[channel];

  @override
  Future<void> rememberDismissal(
    UpdateChannel channel,
    AppVersion version,
  ) async {
    dismissals[channel] = version;
  }
}

class SharedPrefsUpdateCheckStore implements UpdateCheckStore {
  SharedPrefsUpdateCheckStore({this.preferences});

  final SharedPreferences? preferences;

  Future<SharedPreferences?> _prefs() async {
    if (preferences != null) return preferences;
    try {
      return await SharedPreferences.getInstance();
    } on Object {
      return null;
    }
  }

  String _attemptKey(UpdateChannel channel) =>
      'mo7i.updates.${channel.wire}.attempt_ms';

  String _dismissKey(UpdateChannel channel) =>
      'mo7i.updates.${channel.wire}.dismissed';

  @override
  Future<DateTime?> lastAttemptAt(UpdateChannel channel) async {
    try {
      final ms = (await _prefs())?.getInt(_attemptKey(channel));
      if (ms == null) return null;
      return DateTime.fromMillisecondsSinceEpoch(ms, isUtc: true);
    } on Object {
      return null;
    }
  }

  @override
  Future<void> markAttempt(UpdateChannel channel, DateTime at) async {
    try {
      await (await _prefs())?.setInt(
        _attemptKey(channel),
        at.toUtc().millisecondsSinceEpoch,
      );
    } on Object {
      // A missed stamp only means the next shell may try again.
    }
  }

  @override
  Future<AppVersion?> dismissed(UpdateChannel channel) async {
    try {
      final raw = (await _prefs())?.getString(_dismissKey(channel));
      if (raw == null || raw.isEmpty) return null;
      return parseVersionLabel(raw);
    } on Object {
      return null;
    }
  }

  @override
  Future<void> rememberDismissal(
    UpdateChannel channel,
    AppVersion version,
  ) async {
    try {
      await (await _prefs())?.setString(_dismissKey(channel), version.label);
    } on Object {
      // The prompt already closed. Forgetting the stamp is not a POS failure.
    }
  }
}
