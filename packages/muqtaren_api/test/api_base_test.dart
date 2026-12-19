import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:test/test.dart';

void main() {
  test('default API base targets production SaaS host', () {
    expect(kMuqtarenProductionApiBase, 'https://cashier.muqtaren.com/api');
    expect(kDefaultMuqtarenApiBase, kMuqtarenProductionApiBase);
  });
}
