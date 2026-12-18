/// Failure while opening a printer or writing ESC/POS bytes.
class PrinterTransportException implements Exception {
  PrinterTransportException(this.message);

  final String message;

  @override
  String toString() => 'PrinterTransportException: $message';
}
