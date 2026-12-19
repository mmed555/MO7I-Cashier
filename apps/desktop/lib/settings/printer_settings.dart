import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_print/muqtaren_print.dart';

/// Which EscPosDriver target the merchant shell sends receipts to.
enum PrinterLinkKind { mock, network, usb }

/// Mock (default), network `host:port`, or a USB device path.
class PrinterSettingsController extends ChangeNotifier {
  PrinterSettingsController({UsbDeviceLister? listUsbDevices})
    : _listUsbDevices = listUsbDevices ?? listUsbPrinters;

  final UsbDeviceLister _listUsbDevices;

  PrinterLinkKind kind = PrinterLinkKind.mock;
  String networkAddress = '192.168.1.200:9100';
  String usbPath = '';
  List<UsbPrinterDevice> usbDevices = const [];
  String? usbEnumError;
  bool usbEnumerating = false;
  Future<void>? pendingUsbRefresh;

  bool get useNetwork => kind == PrinterLinkKind.network;

  PrinterTarget get target {
    switch (kind) {
      case PrinterLinkKind.network:
        return NetworkPrinterTarget(networkAddress.trim());
      case PrinterLinkKind.usb:
        return UsbPrinterTarget(usbPath.trim());
      case PrinterLinkKind.mock:
        return const MockPrinterTarget();
    }
  }

  void setKind(PrinterLinkKind value) {
    kind = value;
    notifyListeners();
  }

  void setUseNetwork(bool value) {
    setKind(value ? PrinterLinkKind.network : PrinterLinkKind.mock);
  }

  void setNetworkAddress(String value) {
    networkAddress = value;
    notifyListeners();
  }

  void setUsbPath(String value) {
    usbPath = value;
    notifyListeners();
  }

  Future<void> requestUsbDevices() {
    final future = refreshUsbDevices();
    pendingUsbRefresh = future;
    return future;
  }

  Future<void> refreshUsbDevices() async {
    usbEnumerating = true;
    usbEnumError = null;
    notifyListeners();
    try {
      final devices = await _listUsbDevices();
      usbDevices = devices;
      if (usbPath.trim().isEmpty && devices.isNotEmpty) {
        usbPath = devices.first.path;
      }
    } catch (error) {
      usbEnumError = error is PrinterTransportException
          ? error.message
          : '$error';
      usbDevices = const [];
    } finally {
      usbEnumerating = false;
      notifyListeners();
    }
  }
}

class PrinterSettingsPane extends StatefulWidget {
  const PrinterSettingsPane({super.key, required this.controller});

  final PrinterSettingsController controller;

  @override
  State<PrinterSettingsPane> createState() => _PrinterSettingsPaneState();
}

class _PrinterSettingsPaneState extends State<PrinterSettingsPane> {
  late final TextEditingController _address;
  late final TextEditingController _usbPath;

  @override
  void initState() {
    super.initState();
    _address = TextEditingController(text: widget.controller.networkAddress);
    _usbPath = TextEditingController(text: widget.controller.usbPath);
    widget.controller.addListener(_syncUsbField);
    if (widget.controller.kind == PrinterLinkKind.usb) {
      widget.controller.requestUsbDevices();
    }
  }

  void _syncUsbField() {
    if (_usbPath.text == widget.controller.usbPath) return;
    _usbPath.value = TextEditingValue(
      text: widget.controller.usbPath,
      selection: TextSelection.collapsed(
        offset: widget.controller.usbPath.length,
      ),
    );
  }

  @override
  void dispose() {
    widget.controller.removeListener(_syncUsbField);
    _address.dispose();
    _usbPath.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.controller,
      builder: (context, _) {
        final controller = widget.controller;
        return Padding(
          padding: const EdgeInsets.only(top: 8),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'إعدادات الطابعة',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    color: MqColors.pine,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Mock يسجّل البايتات محلياً. الشبكة ترسل ESC/POS عبر TCP :9100. '
                  'USB يكتب الجهاز مباشرة بدون نافذة طباعة.',
                  style: Theme.of(context).textTheme.bodyMedium
                      ?.copyWith(color: MqColors.steel),
                ),
                const SizedBox(height: 16),
                SegmentedButton<PrinterLinkKind>(
                  key: const Key('printer-link'),
                  segments: const [
                    ButtonSegment(
                      value: PrinterLinkKind.mock,
                      label: Text('Mock'),
                    ),
                    ButtonSegment(
                      value: PrinterLinkKind.network,
                      label: Text('شبكة'),
                    ),
                    ButtonSegment(
                      value: PrinterLinkKind.usb,
                      label: Text('USB'),
                    ),
                  ],
                  selected: {controller.kind},
                  onSelectionChanged: (next) {
                    final kind = next.first;
                    controller.setKind(kind);
                    if (kind == PrinterLinkKind.usb) {
                      controller.requestUsbDevices();
                    }
                  },
                ),
                const SizedBox(height: 16),
                if (controller.kind == PrinterLinkKind.network)
                  TextField(
                    key: const Key('printer-network-address'),
                    controller: _address,
                    decoration: const InputDecoration(
                      labelText: 'عنوان الشبكة (host:port)',
                      hintText: '192.168.1.200:9100',
                    ),
                    onChanged: controller.setNetworkAddress,
                  ),
                if (controller.kind == PrinterLinkKind.usb) ...[
                  Text(
                    _usbHint(),
                    style: Theme.of(context).textTheme.bodySmall
                        ?.copyWith(color: MqColors.steel),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'أجهزة USB',
                          style: Theme.of(context).textTheme.titleSmall
                              ?.copyWith(
                                color: MqColors.pine,
                                fontWeight: FontWeight.w700,
                              ),
                        ),
                      ),
                      IconButton(
                        key: const Key('printer-usb-refresh'),
                        tooltip: 'تحديث أجهزة USB',
                        onPressed: controller.usbEnumerating
                            ? null
                            : controller.requestUsbDevices,
                        icon: const Icon(Icons.refresh),
                      ),
                    ],
                  ),
                  if (controller.usbEnumerating)
                    const LinearProgressIndicator()
                  else if (controller.usbDevices.isEmpty)
                    Text(
                      'لم يُعثر على طابعات USB. أدخل المسار يدوياً.',
                      style: Theme.of(context).textTheme.bodyMedium
                          ?.copyWith(color: MqColors.steel),
                    )
                  else
                    DropdownButtonFormField<String>(
                      key: const Key('printer-usb-devices'),
                      initialValue:
                          controller.usbDevices.any(
                            (device) => device.path == controller.usbPath,
                          )
                          ? controller.usbPath
                          : null,
                      isExpanded: true,
                      decoration: const InputDecoration(
                        labelText: 'طابعة USB مكتشفة',
                      ),
                      items: [
                        for (final device in controller.usbDevices)
                          DropdownMenuItem(
                            value: device.path,
                            child: Text(device.name),
                          ),
                      ],
                      onChanged: (value) {
                        if (value != null) controller.setUsbPath(value);
                      },
                    ),
                  if (controller.usbEnumError != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      controller.usbEnumError!,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Theme.of(context).colorScheme.error,
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  TextField(
                    key: const Key('printer-usb-path'),
                    controller: _usbPath,
                    decoration: const InputDecoration(
                      labelText: 'مسار جهاز USB',
                      hintText: r'USB001 أو /dev/usb/lp0',
                    ),
                    onChanged: controller.setUsbPath,
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  String _usbHint() {
    switch (Platform.operatingSystem) {
      case 'windows':
        return 'إرسال خام عبر usbprint بدون نافذة طباعة. مثال: USB001';
      case 'linux':
        return 'كتابة مباشرة إلى /dev/usb/lp* أو منفذ USB تسلسلي. '
            'يلزم السماح بفتح المنفذ (غالباً مجموعة lp).';
      case 'macos':
        return 'دعم محدود: منافذ USB التسلسلية (/dev/cu.usb*) فقط. '
            'طابعات USB من فئة الطباعة غير مدعومة هنا — استخدم شبكة :9100.';
      default:
        return 'USB غير مدعوم على هذا النظام.';
    }
  }
}
