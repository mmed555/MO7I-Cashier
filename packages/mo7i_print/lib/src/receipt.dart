class ReceiptItem {
  const ReceiptItem({
    required this.name,
    required this.quantity,
    required this.price,
    required this.total,
  });

  final String name;
  final double quantity;
  final double price;
  final double total;
}

class ReceiptPayload {
  const ReceiptPayload({
    required this.storeName,
    required this.invoiceNumber,
    required this.date,
    required this.cashierName,
    required this.items,
    required this.subtotal,
    required this.tax,
    required this.grandTotal,
    required this.paymentMethod,
    this.footerMessage,
  });

  final String storeName;
  final String invoiceNumber;
  final String date;
  final String cashierName;
  final List<ReceiptItem> items;
  final double subtotal;
  final double tax;
  final double grandTotal;
  final String paymentMethod;
  final String? footerMessage;
}
