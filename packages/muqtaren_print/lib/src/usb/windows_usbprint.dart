import 'dart:ffi';
import 'dart:typed_data';

import 'package:ffi/ffi.dart';

import '../printer_exception.dart';
import 'usb_path.dart';
import 'usb_printer_device.dart';

/// 64-bit Win32 sizes shared by the FFI writer and the ABI test.
abstract final class UsbPrintAbi {
  static int get pointerSize => sizeOf<IntPtr>();
  static int get guidSize => sizeOf<GUID>();
  static int get deviceInterfaceDataSize => sizeOf<SpDeviceInterfaceData>();
  static int get devinfoDataSize => sizeOf<SpDevinfoData>();
  static int get detailCbSize => pointerSize == 8 ? 8 : 6;
  static const printerInfo5Size = 32;
}

/// Owned Win32 raw USB print path.
///
/// Bytes go out through `CreateFileW` + `WriteFile` on a usbprint DOS device
/// (`\\.\USB001`) or a `GUID_DEVINTERFACE_USBPRINT` path. `EnumPrintersW` is
/// used only to attach a queue's display name to a port. This does not call
/// `StartDocPrinter` / `WritePrinter`.
class WindowsUsbPrint {
  List<UsbPrinterDevice> enumerate() {
    _require64BitWindows();
    final api = _Win32.load();
    final namesByPort = _printerNamesByPort(api);
    final devices = <UsbPrinterDevice>[];
    final seen = <String>{};
    Object? dosError;
    var ports = <String>[];
    try {
      ports = _dosPrinterPorts(api);
    } on PrinterTransportException catch (error) {
      dosError = error;
    }

    for (final port in ports) {
      final path = '\\\\.\\$port';
      if (!seen.add(path.toUpperCase())) continue;
      final friendly = namesByPort[port.toUpperCase()];
      devices.add(
        UsbPrinterDevice(
          path: path,
          name: friendly == null ? port : '$friendly ($port)',
          kind: UsbPrinterKind.usbPrint,
        ),
      );
    }

    for (final iface in _interfacePrinters(api)) {
      if (!seen.add(iface.path.toUpperCase())) continue;
      devices.add(iface);
    }
    if (devices.isEmpty && dosError != null) {
      throw dosError;
    }
    return devices;
  }

  void write(String path, Uint8List data) {
    final validatedPath = validateUsbDevicePath(
      path,
      operatingSystem: 'windows',
    );
    _require64BitWindows();
    final api = _Win32.load();
    final nativePath = validatedPath.toNativeUtf16(allocator: calloc);
    final written = calloc<Uint32>();
    Pointer<Uint8>? payload;
    var handle = _invalidHandle;
    try {
      handle = api.createFile(
        nativePath,
        _genericRead | _genericWrite,
        _fileShareRead | _fileShareWrite,
        nullptr,
        _openExisting,
        0,
        0,
      );
      if (handle == _invalidHandle) {
        throw PrinterTransportException(
          "Could not open USB printer at '$validatedPath' (Win32 ${api.getLastError()})",
        );
      }
      if (data.isEmpty) return;
      payload = calloc<Uint8>(data.length);
      payload.asTypedList(data.length).setAll(0, data);
      var offset = 0;
      while (offset < data.length) {
        final ok = api.writeFile(
          handle,
          payload + offset,
          data.length - offset,
          written,
          nullptr,
        );
        final chunk = written.value;
        if (ok == 0 || chunk <= 0 || offset + chunk > data.length) {
          throw PrinterTransportException(
            "Failed to write USB printer at '$validatedPath' (Win32 ${api.getLastError()})",
          );
        }
        offset += chunk;
      }
    } finally {
      if (handle != _invalidHandle) api.closeHandle(handle);
      calloc.free(written);
      if (payload != null) calloc.free(payload);
      calloc.free(nativePath);
    }
  }
}

void _require64BitWindows() {
  if (UsbPrintAbi.pointerSize != 8) {
    throw PrinterTransportException(
      'USB print FFI supports 64-bit Windows only',
    );
  }
}

List<String> _dosPrinterPorts(_Win32 api) {
  const first = 32768;
  var capacity = first;
  for (var attempt = 0; attempt < 2; attempt++) {
    final buf = calloc<Uint16>(capacity);
    try {
      final written = api.queryDosDevice(nullptr, buf.cast<Utf16>(), capacity);
      if (written == 0 || written >= capacity) {
        final code = api.getLastError();
        if (attempt == 0 &&
            (written >= capacity || code == _errorInsufficientBuffer)) {
          capacity *= 2;
          continue;
        }
        throw PrinterTransportException('QueryDosDeviceW failed (Win32 $code)');
      }
      final units = buf.asTypedList(written);
      return [
        for (final name in decodeWideMultiSz(units))
          if (rawPrinterDosName.hasMatch(name)) name,
      ];
    } finally {
      calloc.free(buf);
    }
  }
  return const [];
}

Map<String, String> _printerNamesByPort(_Win32 api) {
  if (api.enumPrinters == null) return const {};
  final needed = calloc<Uint32>();
  final returned = calloc<Uint32>();
  try {
    api.enumPrinters!(
      _printerEnumLocal | _printerEnumConnections,
      nullptr,
      5,
      nullptr,
      0,
      needed,
      returned,
    );
    final size = needed.value;
    if (size == 0) return const {};
    final buf = calloc<Uint8>(size);
    try {
      final ok = api.enumPrinters!(
        _printerEnumLocal | _printerEnumConnections,
        nullptr,
        5,
        buf,
        size,
        needed,
        returned,
      );
      if (ok == 0) return const {};
      final names = <String, String>{};
      final count = returned.value;
      for (var i = 0; i < count; i++) {
        final base = buf + (i * UsbPrintAbi.printerInfo5Size);
        final printer = base.cast<Pointer<Utf16>>().value;
        final port = (base + 8).cast<Pointer<Utf16>>().value;
        if (printer == nullptr || port == nullptr) continue;
        final printerName = printer.toDartString();
        final portName = port.toDartString();
        if (printerName.isEmpty || portName.isEmpty) continue;
        for (final part in portName.split(',')) {
          final token = part.trim();
          if (token.isEmpty) continue;
          names[token.toUpperCase()] = printerName;
        }
      }
      return names;
    } finally {
      calloc.free(buf);
    }
  } finally {
    calloc.free(needed);
    calloc.free(returned);
  }
}

List<UsbPrinterDevice> _interfacePrinters(_Win32 api) {
  final guid = _usbPrintGuid();
  final h = api.setupDiGetClassDevs(
    guid,
    nullptr,
    0,
    _digcfPresent | _digcfDeviceInterface,
  );
  if (h == _invalidHandle) {
    calloc.free(guid);
    return const [];
  }
  final iface = calloc<SpDeviceInterfaceData>();
  final devices = <UsbPrinterDevice>[];
  try {
    iface.ref.cbSize = sizeOf<SpDeviceInterfaceData>();
    for (var index = 0; index < 64; index++) {
      final enumerated = api.setupDiEnumDeviceInterfaces(
        h,
        nullptr,
        guid,
        index,
        iface,
      );
      if (enumerated == 0) break;
      final device = _readInterface(api, h, iface);
      if (device != null) devices.add(device);
    }
  } finally {
    api.setupDiDestroyDeviceInfoList(h);
    calloc.free(iface);
    calloc.free(guid);
  }
  return devices;
}

UsbPrinterDevice? _readInterface(
  _Win32 api,
  int deviceInfoSet,
  Pointer<SpDeviceInterfaceData> iface,
) {
  final required = calloc<Uint32>();
  api.setupDiGetDeviceInterfaceDetail(
    deviceInfoSet,
    iface,
    nullptr,
    0,
    required,
    nullptr,
  );
  final size = required.value;
  calloc.free(required);
  if (size <= UsbPrintAbi.detailCbSize) return null;

  final detail = calloc<Uint8>(size);
  final devInfo = calloc<SpDevinfoData>();
  try {
    detail.cast<Uint32>().value = UsbPrintAbi.detailCbSize;
    devInfo.ref.cbSize = sizeOf<SpDevinfoData>();
    final ok = api.setupDiGetDeviceInterfaceDetail(
      deviceInfoSet,
      iface,
      detail,
      size,
      nullptr,
      devInfo,
    );
    if (ok == 0) return null;
    final path = Pointer<Utf16>.fromAddress(detail.address + 4).toDartString();
    if (path.isEmpty) return null;
    final name =
        _registryString(api, deviceInfoSet, devInfo, _spdrpFriendlyName) ??
        _registryString(api, deviceInfoSet, devInfo, _spdrpDeviceDesc) ??
        'USB printer';
    return UsbPrinterDevice(path: path, name: name);
  } finally {
    calloc.free(detail);
    calloc.free(devInfo);
  }
}

String? _registryString(
  _Win32 api,
  int deviceInfoSet,
  Pointer<SpDevinfoData> devInfo,
  int property,
) {
  const chars = 512;
  final buf = calloc<Uint16>(chars);
  try {
    final ok = api.setupDiGetDeviceRegistryProperty(
      deviceInfoSet,
      devInfo,
      property,
      nullptr,
      buf.cast<Uint8>(),
      chars * 2,
      nullptr,
    );
    if (ok == 0) return null;
    final value = buf.cast<Utf16>().toDartString().trim();
    if (value.isEmpty) return null;
    return value;
  } finally {
    calloc.free(buf);
  }
}

Pointer<GUID> _usbPrintGuid() {
  final guid = calloc<GUID>();
  guid.ref
    ..data1 = 0x28d78fad
    ..data2 = 0x5a12
    ..data3 = 0x11d1;
  final bytes = guid.ref.data4;
  bytes[0] = 0xae;
  bytes[1] = 0x5b;
  bytes[2] = 0x00;
  bytes[3] = 0x00;
  bytes[4] = 0xf8;
  bytes[5] = 0x03;
  bytes[6] = 0xa8;
  bytes[7] = 0xc2;
  return guid;
}

final class GUID extends Struct {
  @Uint32()
  external int data1;

  @Uint16()
  external int data2;

  @Uint16()
  external int data3;

  @Array(8)
  external Array<Uint8> data4;
}

final class SpDeviceInterfaceData extends Struct {
  @Uint32()
  external int cbSize;

  external GUID interfaceClassGuid;

  @Uint32()
  external int flags;

  @IntPtr()
  external int reserved;
}

final class SpDevinfoData extends Struct {
  @Uint32()
  external int cbSize;

  external GUID classGuid;

  @Uint32()
  external int devInst;

  @IntPtr()
  external int reserved;
}

class _Win32 {
  _Win32(this.kernel32, this.setupapi, this.winspool) {
    getLastError = kernel32.lookupFunction<Uint32 Function(), int Function()>(
      'GetLastError',
    );
    queryDosDevice = kernel32
        .lookupFunction<
          Uint32 Function(Pointer<Utf16>, Pointer<Utf16>, Uint32),
          int Function(Pointer<Utf16>, Pointer<Utf16>, int)
        >('QueryDosDeviceW');
    createFile = kernel32
        .lookupFunction<
          IntPtr Function(
            Pointer<Utf16>,
            Uint32,
            Uint32,
            Pointer<Void>,
            Uint32,
            Uint32,
            IntPtr,
          ),
          int Function(Pointer<Utf16>, int, int, Pointer<Void>, int, int, int)
        >('CreateFileW');
    writeFile = kernel32
        .lookupFunction<
          Int32 Function(
            IntPtr,
            Pointer<Uint8>,
            Uint32,
            Pointer<Uint32>,
            Pointer<Void>,
          ),
          int Function(int, Pointer<Uint8>, int, Pointer<Uint32>, Pointer<Void>)
        >('WriteFile');
    closeHandle = kernel32
        .lookupFunction<Int32 Function(IntPtr), int Function(int)>(
          'CloseHandle',
        );
    setupDiGetClassDevs = setupapi
        .lookupFunction<
          IntPtr Function(Pointer<GUID>, Pointer<Utf16>, IntPtr, Uint32),
          int Function(Pointer<GUID>, Pointer<Utf16>, int, int)
        >('SetupDiGetClassDevsW');
    setupDiEnumDeviceInterfaces = setupapi
        .lookupFunction<
          Int32 Function(
            IntPtr,
            Pointer<Void>,
            Pointer<GUID>,
            Uint32,
            Pointer<SpDeviceInterfaceData>,
          ),
          int Function(
            int,
            Pointer<Void>,
            Pointer<GUID>,
            int,
            Pointer<SpDeviceInterfaceData>,
          )
        >('SetupDiEnumDeviceInterfaces');
    setupDiGetDeviceInterfaceDetail = setupapi
        .lookupFunction<
          Int32 Function(
            IntPtr,
            Pointer<SpDeviceInterfaceData>,
            Pointer<Uint8>,
            Uint32,
            Pointer<Uint32>,
            Pointer<SpDevinfoData>,
          ),
          int Function(
            int,
            Pointer<SpDeviceInterfaceData>,
            Pointer<Uint8>,
            int,
            Pointer<Uint32>,
            Pointer<SpDevinfoData>,
          )
        >('SetupDiGetDeviceInterfaceDetailW');
    setupDiDestroyDeviceInfoList = setupapi
        .lookupFunction<Int32 Function(IntPtr), int Function(int)>(
          'SetupDiDestroyDeviceInfoList',
        );
    setupDiGetDeviceRegistryProperty = setupapi
        .lookupFunction<
          Int32 Function(
            IntPtr,
            Pointer<SpDevinfoData>,
            Uint32,
            Pointer<Uint32>,
            Pointer<Uint8>,
            Uint32,
            Pointer<Uint32>,
          ),
          int Function(
            int,
            Pointer<SpDevinfoData>,
            int,
            Pointer<Uint32>,
            Pointer<Uint8>,
            int,
            Pointer<Uint32>,
          )
        >('SetupDiGetDeviceRegistryPropertyW');
    if (winspool != null) {
      enumPrinters = winspool!
          .lookupFunction<
            Int32 Function(
              Uint32,
              Pointer<Utf16>,
              Uint32,
              Pointer<Uint8>,
              Uint32,
              Pointer<Uint32>,
              Pointer<Uint32>,
            ),
            int Function(
              int,
              Pointer<Utf16>,
              int,
              Pointer<Uint8>,
              int,
              Pointer<Uint32>,
              Pointer<Uint32>,
            )
          >('EnumPrintersW');
    }
  }

  static _Win32? _cached;

  static _Win32 load() {
    final existing = _cached;
    if (existing != null) return existing;
    DynamicLibrary? spooler;
    try {
      spooler = DynamicLibrary.open('winspool.drv');
    } on ArgumentError {
      spooler = null;
    }
    final loaded = _Win32(
      DynamicLibrary.open('kernel32.dll'),
      DynamicLibrary.open('setupapi.dll'),
      spooler,
    );
    _cached = loaded;
    return loaded;
  }

  final DynamicLibrary kernel32;
  final DynamicLibrary setupapi;
  final DynamicLibrary? winspool;

  late final int Function() getLastError;
  late final int Function(Pointer<Utf16>, Pointer<Utf16>, int) queryDosDevice;
  late final int Function(
    Pointer<Utf16>,
    int,
    int,
    Pointer<Void>,
    int,
    int,
    int,
  )
  createFile;
  late final int Function(
    int,
    Pointer<Uint8>,
    int,
    Pointer<Uint32>,
    Pointer<Void>,
  )
  writeFile;
  late final int Function(int) closeHandle;
  late final int Function(Pointer<GUID>, Pointer<Utf16>, int, int)
  setupDiGetClassDevs;
  late final int Function(
    int,
    Pointer<Void>,
    Pointer<GUID>,
    int,
    Pointer<SpDeviceInterfaceData>,
  )
  setupDiEnumDeviceInterfaces;
  late final int Function(
    int,
    Pointer<SpDeviceInterfaceData>,
    Pointer<Uint8>,
    int,
    Pointer<Uint32>,
    Pointer<SpDevinfoData>,
  )
  setupDiGetDeviceInterfaceDetail;
  late final int Function(int) setupDiDestroyDeviceInfoList;
  late final int Function(
    int,
    Pointer<SpDevinfoData>,
    int,
    Pointer<Uint32>,
    Pointer<Uint8>,
    int,
    Pointer<Uint32>,
  )
  setupDiGetDeviceRegistryProperty;
  int Function(
    int,
    Pointer<Utf16>,
    int,
    Pointer<Uint8>,
    int,
    Pointer<Uint32>,
    Pointer<Uint32>,
  )?
  enumPrinters;
}

const _invalidHandle = -1;
const _genericRead = 0x80000000;
const _genericWrite = 0x40000000;
const _fileShareRead = 0x00000001;
const _fileShareWrite = 0x00000002;
const _openExisting = 3;
const _errorInsufficientBuffer = 122;
const _digcfPresent = 0x00000002;
const _digcfDeviceInterface = 0x00000010;
const _printerEnumLocal = 0x00000002;
const _printerEnumConnections = 0x00000004;
const _spdrpDeviceDesc = 0;
const _spdrpFriendlyName = 12;
