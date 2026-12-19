import 'package:muqtaren_pos/muqtaren_pos.dart';
import 'package:test/test.dart';

void main() {
  late PosProduct water;
  late PosProduct bread;

  setUp(() {
    water = demoCatalogProducts().firstWhere((p) => p.id == 9001);
    bread = demoCatalogProducts().firstWhere((p) => p.id == 9002);
  });

  test('adds product with default unit and merges same line', () {
    final cart = PosCart();
    cart.addProduct(water);
    cart.addProduct(water, quantity: 2);

    expect(cart.lineCount, 1);
    expect(cart.lines.single.quantity, 3);
    expect(cart.lines.single.unit.name, 'قطعة');
  });

  test('multi-unit lines stay separate', () {
    final cart = PosCart();
    final piece = water.units.firstWhere((u) => u.name == 'قطعة');
    final carton = water.units.firstWhere((u) => u.name.contains('كرتونة'));

    cart.addProduct(water, unit: piece, quantity: 2);
    cart.addProduct(water, unit: carton, quantity: 1);

    expect(cart.lineCount, 2);
    final totals = cart.totals();
    // 2*5 + 1*55 = 65; tax 14% → 9.1; grand 74.1
    expect(totals.subtotal, 65);
    expect(totals.taxRatePercent, kDefaultVatRatePercent);
    expect(totals.taxTotal, 9.1);
    expect(totals.grandTotal, 74.1);
  });

  test('qty edit and remove', () {
    final cart = PosCart();
    cart.addProduct(bread, quantity: 4);
    final key = cart.lines.single.lineKey;
    cart.setQuantity(key, 2);
    expect(cart.lines.single.quantity, 2);
    cart.setQuantity(key, 0);
    expect(cart.isEmpty, isTrue);
  });

  test('tenant vat rate overrides stub', () {
    final cart = PosCart(taxRatePercent: 15);
    cart.addProduct(bread, quantity: 2); // 5.0
    final totals = cart.totals();
    expect(totals.taxRatePercent, 15);
    expect(totals.subtotal, 5);
    expect(totals.taxTotal, 0.75);
    expect(totals.grandTotal, 5.75);
  });
}
