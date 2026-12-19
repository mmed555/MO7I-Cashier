/// Default exclusive VAT when tenant `vat_rate` is unavailable.
///
/// Mirrors Laravel `VatCalculator::defaultsForCurrency('EGP')` → 14%.
/// Prefer passing [tenantVatRatePercent] from store settings when online.
const double kDefaultVatRatePercent = 14.0;

/// Resolves the tax rate used for cart totals.
double resolveVatRatePercent({double? tenantVatRatePercent}) {
  final rate = tenantVatRatePercent;
  if (rate == null) return kDefaultVatRatePercent;
  if (rate < 0) return kDefaultVatRatePercent;
  return rate;
}
