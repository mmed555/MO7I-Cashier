import 'package:material_ui/material_ui.dart';
import 'package:mo7i_print/mo7i_print.dart';

import '../theme/muqtaren_theme.dart';

/// Simple printer target stub: Mock (default) or Network host:port.
class PrinterSettingsController extends ChangeNotifier {
  bool useNetwork = false;
  String networkAddress = '192.168.1.200:9100';

  PrinterTarget get target {
    if (useNetwork && networkAddress.trim().isNotEmpty) {
      return NetworkPrinterTarget(networkAddress.trim());
    }
    return const MockPrinterTarget();
  }

  void setUseNetwork(bool value) {
    useNetwork = value;
    notifyListeners();
  }

  void setNetworkAddress(String value) {
    networkAddress = value;
    notifyListeners();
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

  @override
  void initState() {
    super.initState();
    _address = TextEditingController(text: widget.controller.networkAddress);
  }

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.controller,
      builder: (context, _) {
        return Padding(
          padding: const EdgeInsets.all(32),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'إعدادات الطابعة',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: MqColors.pine,
                        fontWeight: FontWeight.w800,
                      ),
                ),
                const SizedBox(height: 8),
                Text(
                  'افتراضي: Mock (يسجّل البايتات محلياً). الشبكة: ESC/POS عبر TCP.',
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: MqColors.steel,
                      ),
                ),
                const SizedBox(height: 24),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('استخدام طابعة شبكة'),
                  subtitle: Text(
                    widget.controller.useNetwork ? 'Network' : 'Mock',
                  ),
                  value: widget.controller.useNetwork,
                  activeThumbColor: MqColors.emerald,
                  onChanged: widget.controller.setUseNetwork,
                ),
                const SizedBox(height: 12),
                TextField(
                  enabled: widget.controller.useNetwork,
                  controller: _address,
                  decoration: const InputDecoration(
                    labelText: 'عنوان الشبكة (host:port)',
                    hintText: '192.168.1.200:9100',
                  ),
                  onChanged: widget.controller.setNetworkAddress,
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
