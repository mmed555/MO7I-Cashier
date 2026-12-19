import 'product.dart';
import 'tax.dart';

/// One cart line keyed by product + unit (multi-unit sales).
class CartLine {
  CartLine({
    required this.product,
    required this.unit,
    required this.quantity,
  });

  final PosProduct product;
  final ProductUnit unit;
  double quantity;

  String get lineKey => '${product.id}:${unit.id ?? unit.name}';

  double get unitPrice => unit.sellingPrice;

  double get lineSubtotal => unitPrice * quantity;
}

class CartTotals {
  const CartTotals({
    required this.subtotal,
    required this.taxTotal,
    required this.grandTotal,
    required this.taxRatePercent,
  });

  final double subtotal;
  final double taxTotal;
  final double grandTotal;
  final double taxRatePercent;
}

/// In-memory POS cart with exclusive VAT on taxable lines.
class PosCart {
  PosCart({double? taxRatePercent})
      : taxRatePercent = resolveVatRatePercent(
          tenantVatRatePercent: taxRatePercent,
        );

  double taxRatePercent;
  final List<CartLine> _lines = [];

  List<CartLine> get lines => List.unmodifiable(_lines);

  bool get isEmpty => _lines.isEmpty;

  int get lineCount => _lines.length;

  void clear() => _lines.clear();

  /// Adds [quantity] of [product] using [unit] (default sale unit when null).
  /// Matching product+unit lines merge quantities.
  void addProduct(PosProduct product, {ProductUnit? unit, double quantity = 1}) {
    if (quantity <= 0) {
      throw ArgumentError.value(quantity, 'quantity', 'must be > 0');
    }
    final saleUnit = unit ?? product.defaultSaleUnit;
    final key = '${product.id}:${saleUnit.id ?? saleUnit.name}';
    for (final line in _lines) {
      if (line.lineKey == key) {
        line.quantity += quantity;
        return;
      }
    }
    _lines.add(CartLine(product: product, unit: saleUnit, quantity: quantity));
  }

  void setQuantity(String lineKey, double quantity) {
    if (quantity <= 0) {
      removeLine(lineKey);
      return;
    }
    for (final line in _lines) {
      if (line.lineKey == lineKey) {
        line.quantity = quantity;
        return;
      }
    }
  }

  void removeLine(String lineKey) {
    _lines.removeWhere((l) => l.lineKey == lineKey);
  }

  CartTotals totals() {
    var subtotal = 0.0;
    var taxableBase = 0.0;
    for (final line in _lines) {
      final lineTotal = line.lineSubtotal;
      subtotal += lineTotal;
      if (line.product.isTaxable) {
        taxableBase += lineTotal;
      }
    }
    final tax = taxableBase * (taxRatePercent / 100.0);
    final roundedSub = _roundMoney(subtotal);
    final roundedTax = _roundMoney(tax);
    return CartTotals(
      subtotal: roundedSub,
      taxTotal: roundedTax,
      grandTotal: _roundMoney(roundedSub + roundedTax),
      taxRatePercent: taxRatePercent,
    );
  }
}

double _roundMoney(double value) => (value * 100).roundToDouble() / 100;
