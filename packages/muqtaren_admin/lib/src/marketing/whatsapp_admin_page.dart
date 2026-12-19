import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';
import 'marketing_card.dart';

String whatsAppSessionStatus(String status) {
  switch (status) {
    case 'connected':
      return 'متصلة';
    case 'disconnected':
      return 'غير متصلة';
    default:
      return status;
  }
}

String whatsAppSegmentLabel(String segment) {
  switch (segment) {
    case 'debtors':
      return 'المدينون';
    case 'vip':
      return 'كبار العملاء';
    case 'inactive_30_days':
      return 'خاملون ٣٠ يوماً';
    default:
      return 'كل العملاء';
  }
}

class WhatsAppAdminPage extends StatefulWidget {
  const WhatsAppAdminPage({super.key, required this.api});

  final MarketingApi api;

  @override
  State<WhatsAppAdminPage> createState() => _WhatsAppAdminPageState();
}

class _WhatsAppAdminPageState extends State<WhatsAppAdminPage> {
  final _sessionName = TextEditingController();
  final _sessionPhone = TextEditingController();
  final _connectPhone = TextEditingController();
  final _sendPhone = TextEditingController();
  final _sendMessage = TextEditingController();
  final _templateName = TextEditingController();
  final _templateCode = TextEditingController();
  final _templateCategory = TextEditingController(text: 'promo');
  final _templateBody = TextEditingController();
  final _campaignName = TextEditingController();
  final _campaignBody = TextEditingController();
  String _provider = 'baileys';
  String _segment = 'all';
  WhatsAppStats _stats = const WhatsAppStats();
  List<WhatsAppSessionRecord> _sessions = [];
  List<WhatsAppTemplateRecord> _templates = [];
  List<WhatsAppCampaignRecord> _campaigns = [];
  List<WhatsAppLogRecord> _logs = [];
  String? _qr;
  bool _loading = true;
  bool _saving = false;
  AdminFailure? _failure;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _sessionName.dispose();
    _sessionPhone.dispose();
    _connectPhone.dispose();
    _sendPhone.dispose();
    _sendMessage.dispose();
    _templateName.dispose();
    _templateCode.dispose();
    _templateCategory.dispose();
    _templateBody.dispose();
    _campaignName.dispose();
    _campaignBody.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final stats = await widget.api.whatsAppStats();
      final sessions = await widget.api.listWhatsAppSessions();
      final templates = await widget.api.listWhatsAppTemplates();
      final campaigns = await widget.api.listWhatsAppCampaigns();
      final logs = await widget.api.listWhatsAppLogs();
      if (!mounted) return;
      setState(() {
        _stats = stats;
        _sessions = sessions;
        _templates = templates;
        _campaigns = campaigns;
        _logs = logs;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _failure = explainAdminError(error);
      });
    }
  }

  Future<void> _run(Future<void> Function() action, String ok) async {
    setState(() => _saving = true);
    await submitFinance(context, () async {
      await action();
      await _load();
    }, ok);
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _createSession() async {
    final name = _sessionName.text.trim();
    if (name.isEmpty) {
      showAdminMessage(context, 'أدخل اسم الجلسة');
      return;
    }
    if (_provider == 'wasender' && _sessionPhone.text.trim().isEmpty) {
      showAdminMessage(context, 'رقم الهاتف مطلوب لجلسة Wasender');
      return;
    }
    await _run(() async {
      await widget.api.createWhatsAppSession(
        sessionName: name,
        phoneNumber: _sessionPhone.text,
        provider: _provider,
      );
      _sessionName.clear();
    }, 'تم إنشاء الجلسة');
  }

  Future<void> _qrFor(WhatsAppSessionRecord session) async {
    setState(() => _saving = true);
    try {
      final qr = await widget.api.whatsAppQr(session.id);
      if (!mounted) return;
      setState(() {
        _qr = qr.qrCode ?? 'لا يوجد رمز';
        _saving = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showAdminMessage(context, explainAdminError(error).message);
    }
  }

  Future<void> _connect(WhatsAppSessionRecord session) async {
    final phone = _connectPhone.text.trim().isEmpty
        ? _sessionPhone.text.trim()
        : _connectPhone.text.trim();
    if (phone.isEmpty) {
      showAdminMessage(context, 'أدخل رقم الربط');
      return;
    }
    await _run(
      () => widget.api.connectWhatsAppSession(
        sessionId: session.id,
        phoneNumber: phone,
      ),
      'تم ربط الجلسة',
    );
  }

  Future<void> _send() async {
    final phone = _sendPhone.text.trim();
    final message = _sendMessage.text.trim();
    if (phone.isEmpty || message.isEmpty) {
      showAdminMessage(context, 'أدخل رقم المستلم ونص الرسالة');
      return;
    }
    await _run(() async {
      await widget.api.sendWhatsAppMessage(phone: phone, message: message);
      _sendMessage.clear();
    }, 'تم إرسال الرسالة');
  }

  Future<void> _createTemplate() async {
    if (_templateName.text.trim().isEmpty ||
        _templateCode.text.trim().isEmpty ||
        _templateBody.text.trim().isEmpty) {
      showAdminMessage(context, 'أدخل اسم القالب والرمز والنص');
      return;
    }
    await _run(() async {
      await widget.api.createWhatsAppTemplate(
        WhatsAppTemplateDraft(
          name: _templateName.text,
          code: _templateCode.text,
          category: _templateCategory.text.trim().isEmpty
              ? 'promo'
              : _templateCategory.text.trim(),
          messageBody: _templateBody.text,
        ),
      );
      _templateName.clear();
      _templateBody.clear();
    }, 'تم إنشاء القالب');
  }

  Future<void> _createCampaign() async {
    if (_campaignName.text.trim().isEmpty || _campaignBody.text.trim().isEmpty) {
      showAdminMessage(context, 'أدخل اسم الحملة والنص');
      return;
    }
    await _run(() async {
      await widget.api.createWhatsAppCampaign(
        WhatsAppCampaignDraft(
          name: _campaignName.text,
          messageBody: _campaignBody.text,
          targetSegment: _segment,
        ),
      );
      _campaignName.clear();
    }, 'تم إنشاء الحملة');
  }

  Widget _statsLine() {
    return Text(
      'رسائل ${_stats.totalMessages} · وصلت ${_stats.deliveredCount} · فشلت ${_stats.failedCount} · جلسات ${_stats.activeSessions}',
      style: TextStyle(color: mqHeading(context), fontWeight: FontWeight.w700),
    );
  }

  Widget _settings() {
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _sessions.isEmpty,
      emptyTitle: 'لا توجد جلسات واتساب',
      onRetry: _load,
      header: [
            _statsLine(),
            TextField(
              controller: _sessionName,
              decoration: const InputDecoration(labelText: 'اسم الجلسة'),
            ),
            TextField(
              controller: _sessionPhone,
              decoration: const InputDecoration(labelText: 'هاتف الجلسة'),
            ),
            DropdownButtonFormField<String>(
              initialValue: _provider,
              decoration: const InputDecoration(labelText: 'مزود الواتساب'),
              items: const [
                DropdownMenuItem(value: 'baileys', child: Text('Baileys')),
                DropdownMenuItem(value: 'wasender', child: Text('Wasender')),
              ],
              onChanged: (value) {
                if (value != null) setState(() => _provider = value);
              },
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _createSession,
                child: const Text('إنشاء جلسة'),
              ),
            ),
            TextField(
              controller: _connectPhone,
              decoration: const InputDecoration(labelText: 'رقم الربط'),
            ),
            TextField(
              controller: _sendPhone,
              decoration: const InputDecoration(labelText: 'رقم المستلم'),
            ),
            TextField(
              controller: _sendMessage,
              decoration: const InputDecoration(labelText: 'نص الرسالة'),
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _send,
                child: const Text('إرسال رسالة'),
              ),
            ),
        if (_qr != null) SelectableText(_qr!),
      ],
      cards: [
        for (final row in _sessions)
          MarketingActionCard(
            title: row.sessionName,
            subtitle:
                '${whatsAppSessionStatus(row.status)} · ${row.provider} · ${row.phoneNumber ?? 'بدون رقم'}',
            actions: [
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: _saving ? null : () => _qrFor(row),
                child: const Text('رمز الربط'),
              ),
              if (row.status != 'connected')
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: _saving ? null : () => _connect(row),
                  child: const Text('ربط الجلسة'),
                ),
              if (row.status == 'connected')
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: _saving
                      ? null
                      : () => _run(
                            () => widget.api.disconnectWhatsAppSession(row.id),
                            'تم فصل الجلسة',
                          ),
                  child: const Text('فصل الجلسة'),
                ),
            ],
          ),
      ],
    );
  }

  Widget _templatesTab() {
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _templates.isEmpty,
      emptyTitle: 'لا توجد قوالب',
      onRetry: _load,
      header: [
            TextField(
              controller: _templateName,
              decoration: const InputDecoration(labelText: 'اسم القالب'),
            ),
            TextField(
              controller: _templateCode,
              decoration: const InputDecoration(labelText: 'رمز القالب'),
            ),
            TextField(
              controller: _templateCategory,
              decoration: const InputDecoration(labelText: 'تصنيف القالب'),
            ),
            TextField(
              controller: _templateBody,
              decoration: const InputDecoration(labelText: 'نص القالب'),
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _createTemplate,
                child: const Text('إنشاء قالب'),
              ),
            ),
      ],
      cards: [
        for (final row in _templates)
          MarketingActionCard(
            title: row.name,
            subtitle: '${row.code} · ${row.category} · ${row.messageBody}',
            actions: [
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: () => _run(
                  () => widget.api.deleteWhatsAppTemplate(row.id),
                  'تم حذف القالب',
                ),
                child: const Text('حذف القالب'),
              ),
            ],
          ),
      ],
    );
  }

  Widget _campaignsTab() {
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _campaigns.isEmpty,
      emptyTitle: 'لا توجد حملات',
      onRetry: _load,
      header: [
            TextField(
              controller: _campaignName,
              decoration: const InputDecoration(labelText: 'اسم الحملة'),
            ),
            TextField(
              controller: _campaignBody,
              decoration: const InputDecoration(labelText: 'نص الحملة'),
            ),
            DropdownButtonFormField<String>(
              initialValue: _segment,
              decoration: const InputDecoration(labelText: 'شريحة العملاء'),
              items: const [
                DropdownMenuItem(value: 'all', child: Text('كل العملاء')),
                DropdownMenuItem(value: 'debtors', child: Text('المدينون')),
                DropdownMenuItem(value: 'vip', child: Text('كبار العملاء')),
                DropdownMenuItem(
                  value: 'inactive_30_days',
                  child: Text('خاملون ٣٠ يوماً'),
                ),
              ],
              onChanged: (value) {
                if (value != null) setState(() => _segment = value);
              },
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _createCampaign,
                child: const Text('إنشاء حملة'),
              ),
            ),
      ],
      cards: [
        for (final row in _campaigns)
          MarketingActionCard(
            title: row.name,
            subtitle:
                '${whatsAppSegmentLabel(row.targetSegment)} · ${row.status} · ${row.sentCount}/${row.totalRecipients}',
            actions: [
              if (row.status != 'completed')
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: _saving
                      ? null
                      : () => _run(
                            () => widget.api.launchWhatsAppCampaign(row.id),
                            'تم إطلاق الحملة',
                          ),
                  child: const Text('إطلاق الحملة'),
                ),
            ],
          ),
      ],
    );
  }

  Widget _logsTab() {
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _logs.isEmpty,
      emptyTitle: 'لا توجد رسائل',
      onRetry: _load,
      header: [_statsLine()],
      cards: [
        for (final row in _logs)
          MarketingActionCard(
            title: row.recipientPhone,
            subtitle:
                '${row.recipientName ?? 'مستلم'} · ${row.status} · ${row.messageType} · ${row.messageBody}',
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 4,
      child: Column(
        children: [
          const TabBar(
            isScrollable: true,
            tabAlignment: TabAlignment.start,
            tabs: [
              Tab(text: 'الإعدادات'),
              Tab(text: 'الحملات'),
              Tab(text: 'القوالب'),
              Tab(text: 'السجل'),
            ],
          ),
          Expanded(
            child: TabBarView(
              children: [
                _settings(),
                _campaignsTab(),
                _templatesTab(),
                _logsTab(),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
