import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_cashier/settings/printer_settings.dart';
import 'package:muqtaren_print/muqtaren_print.dart';

void main() {
  testWidgets('defaults to mock and can switch to a network target', (
    tester,
  ) async {
    final controller = PrinterSettingsController(
      listUsbDevices: () async => const [],
    );
    await _pump(tester, controller);

    expect(controller.target, isA<MockPrinterTarget>());

    await tester.tap(find.text('شبكة'));
    await tester.pumpAndSettle();
    expect(controller.target, isA<NetworkPrinterTarget>());
    expect(
      (controller.target as NetworkPrinterTarget).address,
      '192.168.1.200:9100',
    );

    await tester.enterText(
      find.byKey(const Key('printer-network-address')),
      '10.0.0.8:9100',
    );
    expect(
      (controller.target as NetworkPrinterTarget).address,
      '10.0.0.8:9100',
    );
  });

  testWidgets('selects an enumerated USB printer and accepts a manual path', (
    tester,
  ) async {
    final controller = PrinterSettingsController(
      listUsbDevices: () async => const [
        UsbPrinterDevice(path: r'\\.\USB001', name: 'EPSON TM-T20'),
        UsbPrinterDevice(path: r'\\.\USB002', name: 'Star TSP'),
      ],
    );
    await _pump(tester, controller);

    await tester.tap(find.text('USB'));
    await tester.pump();
    await controller.pendingUsbRefresh;
    await tester.pumpAndSettle();

    final selected = controller.target as UsbPrinterTarget;
    expect(selected.path, r'\\.\USB001');
    expect(find.text('EPSON TM-T20'), findsOneWidget);

    await tester.ensureVisible(find.byKey(const Key('printer-usb-devices')));
    await tester.tap(find.byKey(const Key('printer-usb-devices')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Star TSP').last);
    await tester.pumpAndSettle();
    expect((controller.target as UsbPrinterTarget).path, r'\\.\USB002');

    await tester.enterText(
      find.byKey(const Key('printer-usb-path')),
      '/dev/usb/lp0',
    );
    expect((controller.target as UsbPrinterTarget).path, '/dev/usb/lp0');
  });

  testWidgets('shows a manual path when no USB device is enumerated', (
    tester,
  ) async {
    final controller = PrinterSettingsController(
      listUsbDevices: () async => const [],
    );
    await _pump(tester, controller);
    await tester.tap(find.text('USB'));
    await tester.pump();
    await controller.pendingUsbRefresh;
    await tester.pumpAndSettle();

    expect(
      find.text('لم يُعثر على طابعات USB. أدخل المسار يدوياً.'),
      findsOneWidget,
    );
    expect(find.byKey(const Key('printer-usb-path')), findsOneWidget);
    expect((controller.target as UsbPrinterTarget).path, isEmpty);
  });
}

Future<void> _pump(WidgetTester tester, PrinterSettingsController controller) {
  return tester.pumpWidget(
    MaterialApp(
      theme: buildMuqtarenTheme(),
      locale: const Locale('ar'),
      home: Directionality(
        textDirection: TextDirection.rtl,
        child: Scaffold(
          body: ListView(
            children: [PrinterSettingsPane(controller: controller)],
          ),
        ),
      ),
    ),
  );
}
