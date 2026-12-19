import 'package:mo7i_api/mo7i_api.dart';
import 'package:test/test.dart';

void main() {
  test('default API base targets production SaaS host', () {
    expect(kMo7iProductionApiBase, 'https://cashier.muqtaren.com/api');
    expect(kDefaultMo7iApiBase, kMo7iProductionApiBase);
  });
}
