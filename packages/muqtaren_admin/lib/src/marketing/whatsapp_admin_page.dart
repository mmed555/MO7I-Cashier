import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

import '../finance/finance_chrome.dart';
import '../theme/muqtaren_theme.dart';
import 'marketing_card.dart';

String whatsAppSessionStatus(String status) {
  switch (status) {
    case 'connected':
      return 'متصلة';
    case 'connecting':
      return 'جاري الاتصال';
    case 'qr_ready':
      return 'بانتظار مسح QR';
    case 'disconnected':
      return 'غير متصلة';
    default:
      return status;
  }
}

String whatsAppLogStatus(String status) {
  switch (status) {
    case 'sent':
      return 'تم الإرسال';
    case 'delivered':
      return 'تم التسليم';
    case 'read':
      return 'مقروءة';
    case 'failed':
      return 'فشلت';
    default:
      return status;
  }
}

String whatsAppSegmentLabel(String segment) {
  switch (segment) {
    case 'debtors':
      return 'المدينون';
    case 'high_balance':
      return 'مديونية مرتفعة (1000+)';
    case 'vip':
      return 'كبار العملاء';
    case 'inactive_30_days':
      return 'خاملون ٣٠ يوماً';
    case 'inactive_60_days':
      return 'خاملون ٦٠ يوماً';
    case 'top_spenders':
      return 'الأكثر إنفاقاً';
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
  final _sessionApiKey = TextEditingController();
  final _sessionWebhookSecret = TextEditingController();
  final _connectPhone = TextEditingController();
  final _sendPhone = TextEditingController();
  final _sendMessage = TextEditingController();
  final _templateName = TextEditingController();
  final _templateCode = TextEditingController();
  final _templateCategory = TextEditingController(text: 'promo');
  final _templateBody = TextEditingController();
  final _campaignName = TextEditingController();
  final _campaignBody = TextEditingController();
  final _optOutPhone = TextEditingController();
  final _optOutReason = TextEditingController();
  String _provider = 'wasender';
  String _segment = 'all';
  WhatsAppConfigStatusRecord _configStatus = const WhatsAppConfigStatusRecord();
  WhatsAppStats _stats = const WhatsAppStats();
  List<WhatsAppSessionRecord> _sessions = [];
  List<WhatsAppTemplateRecord> _templates = [];
  List<WhatsAppCampaignRecord> _campaigns = [];
  List<WhatsAppOptOutRecord> _optOuts = [];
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
    _sessionApiKey.dispose();
    _sessionWebhookSecret.dispose();
    _connectPhone.dispose();
    _sendPhone.dispose();
    _sendMessage.dispose();
    _templateName.dispose();
    _templateCode.dispose();
    _templateCategory.dispose();
    _templateBody.dispose();
    _campaignName.dispose();
    _campaignBody.dispose();
    _optOutPhone.dispose();
    _optOutReason.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final configStatus = await widget.api.whatsAppConfigStatus();
      final stats = await widget.api.whatsAppStats();
      final sessions = await widget.api.listWhatsAppSessions();
      final templates = await widget.api.listWhatsAppTemplates();
      final campaigns = await widget.api.listWhatsAppCampaigns();
      final optOuts = await widget.api.listWhatsAppOptOuts();
      final logs = await widget.api.listWhatsAppLogs();
      if (!mounted) return;
      setState(() {
        _configStatus = configStatus;
        _stats = stats;
        _sessions = sessions;
        _templates = templates;
        _campaigns = campaigns;
        _optOuts = optOuts;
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
    if (_provider == 'wasender' &&
        _sessionPhone.text.trim().isEmpty &&
        _sessionApiKey.text.trim().isEmpty) {
      showAdminMessage(context, 'أدخل رقم الهاتف أو مفتاح API للجلسة الجاهزة');
      return;
    }
    await _run(() async {
      await widget.api.createWhatsAppSession(
        sessionName: name,
        phoneNumber: _sessionPhone.text,
        provider: _provider,
        apiKey: _sessionApiKey.text,
        webhookSecret: _sessionWebhookSecret.text,
      );
      _sessionName.clear();
      _sessionApiKey.clear();
      _sessionWebhookSecret.clear();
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
                DropdownMenuItem(value: 'wasender', child: Text('WasenderAPI')),
                DropdownMenuItem(value: 'baileys', child: Text('Baileys (محاكاة)')),
              ],
              onChanged: (value) {
                if (value != null) setState(() => _provider = value);
              },
            ),
            if (_provider == 'wasender') ...[
              TextField(
                controller: _sessionApiKey,
                obscureText: true,
                decoration: const InputDecoration(
                  labelText: 'مفتاح API للجلسة (اختياري للجلسات الجاهزة)',
                ),
              ),
              TextField(
                controller: _sessionWebhookSecret,
                obscureText: true,
                decoration: const InputDecoration(
                  labelText: 'Webhook Secret (اختياري)',
                ),
              ),
            ],
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(
                onPressed: _saving ? null : _createSession,
                child: const Text('إنشاء جلسة'),
              ),
            ),
            if (_provider != 'wasender')
              TextField(
                controller: _connectPhone,
                decoration: const InputDecoration(labelText: 'رقم الربط (محاكاة)'),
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
                '${whatsAppSessionStatus(row.status)} · ${row.provider} · ${row.phoneNumber ?? (row.isByoKey ? 'مفتاح مباشر' : 'بدون رقم')}',
            actions: [
              if (!row.isByoKey && row.status != 'connected')
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: _saving ? null : () => _qrFor(row),
                  child: const Text('رمز الربط'),
                ),
              if (row.provider == 'wasender')
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: _saving
                      ? null
                      : () => _run(
                            () => widget.api.syncWhatsAppSessionStatus(row.id),
                            'تم تحديث حالة الجلسة',
                          ),
                  child: const Text('تحديث الحالة'),
                ),
              if (row.provider != 'wasender' && row.status != 'connected')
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
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: _saving
                    ? null
                    : () => _run(
                          () => widget.api.deleteWhatsAppSession(row.id),
                          'تم حذف الجلسة',
                        ),
                child: const Text('حذف'),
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
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton(
                  onPressed: _saving ? null : _createTemplate,
                  child: const Text('إنشاء قالب'),
                ),
                OutlinedButton(
                  style: marketingActionStyle,
                  onPressed: _saving
                      ? null
                      : () => _run(
                            () async {
                              await widget.api.seedDefaultWhatsAppTemplates();
                            },
                            'تمت إضافة القوالب العربية الجاهزة',
                          ),
                  child: const Text('إضافة قوالب عربية جاهزة'),
                ),
              ],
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
                DropdownMenuItem(
                  value: 'high_balance',
                  child: Text('مديونية مرتفعة (1000+)'),
                ),
                DropdownMenuItem(value: 'vip', child: Text('كبار العملاء')),
                DropdownMenuItem(
                  value: 'inactive_30_days',
                  child: Text('خاملون ٣٠ يوماً'),
                ),
                DropdownMenuItem(
                  value: 'inactive_60_days',
                  child: Text('خاملون ٦٠ يوماً'),
                ),
                DropdownMenuItem(
                  value: 'top_spenders',
                  child: Text('الأكثر إنفاقاً'),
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

  Future<void> _addOptOut() async {
    final phone = _optOutPhone.text.trim();
    if (phone.isEmpty) {
      showAdminMessage(context, 'أدخل رقم الهاتف لإضافته لقائمة عدم الإزعاج');
      return;
    }
    await _run(() async {
      await widget.api.addWhatsAppOptOut(
        phone: phone,
        reason: _optOutReason.text,
      );
      _optOutPhone.clear();
      _optOutReason.clear();
    }, 'تمت إضافة الرقم لقائمة عدم الإزعاج');
  }

  Widget _optOutsTab() {
    return MarketingScroll(
      loading: _loading,
      failure: _failure,
      empty: _optOuts.isEmpty,
      emptyTitle: 'قائمة عدم الإزعاج فارغة',
      onRetry: _load,
      header: [
        if (!_configStatus.planEnabled)
          const MarketingActionCard(
            title: 'خدمة الواتساب غير مفعّلة',
            subtitle: 'يرجى ترقية الباقة أو التواصل مع إدارة المنصة لتفعيل الإرسال.',
          ),
        if (_configStatus.monthlyMessageLimit != null)
          MarketingActionCard(
            title: 'حصة رسائل الشهر',
            subtitle:
                '${_configStatus.monthlyMessagesUsed} / ${_configStatus.monthlyMessageLimit}',
          ),
        TextField(
          controller: _optOutPhone,
          decoration: const InputDecoration(labelText: 'رقم الهاتف (+2010...)'),
        ),
        TextField(
          controller: _optOutReason,
          decoration: const InputDecoration(labelText: 'السبب (اختياري)'),
        ),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: FilledButton(
            onPressed: _saving ? null : _addOptOut,
            child: const Text('إضافة للقائمة'),
          ),
        ),
      ],
      cards: [
        for (final row in _optOuts)
          MarketingActionCard(
            title: row.phone,
            subtitle:
                '${row.source == 'webhook_keyword' ? 'إلغاء تلقائي' : 'يدوي'}${row.reason != null && row.reason!.isNotEmpty ? ' · ${row.reason}' : ''}',
            actions: [
              OutlinedButton(
                style: marketingActionStyle,
                onPressed: _saving
                    ? null
                    : () => _run(
                          () => widget.api.deleteWhatsAppOptOut(row.id),
                          'تمت إزالة الرقم من القائمة',
                        ),
                child: const Text('إزالة'),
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
                '${row.recipientName ?? 'مستلم'} · ${whatsAppLogStatus(row.status)} · ${row.messageType} · ${row.messageBody}',
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 5,
      child: Column(
        children: [
          const TabBar(
            isScrollable: true,
            tabAlignment: TabAlignment.start,
            tabs: [
              Tab(text: 'الإعدادات'),
              Tab(text: 'الحملات'),
              Tab(text: 'القوالب'),
              Tab(text: 'عدم الإزعاج'),
              Tab(text: 'السجل'),
            ],
          ),
          Expanded(
            child: TabBarView(
              children: [
                _settings(),
                _campaignsTab(),
                _templatesTab(),
                _optOutsTab(),
                _logsTab(),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
