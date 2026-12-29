import { useMemo } from "react";
import {
  calculatePosDeliveryFee,
  type PosCartItem,
  type PosInvoiceType,
} from "@/lib/pos-helpers";

interface TaxBreakdown {
  net: number;
  tax: number;
  gross: number;
}

interface UsePosTotalsParams {
  cart: PosCartItem[];
  manualDiscount: number;
  couponDiscount: number;
  loyaltyDiscount: number;
  promoDiscount: number;
  invoiceType: PosInvoiceType;
  deliveryFee: number;
  vatMode: "inclusive" | "exclusive";
  calcTax: (amount: number) => TaxBreakdown;
}

export function usePosTotals({
  cart,
  manualDiscount,
  couponDiscount,
  loyaltyDiscount,
  promoDiscount,
  invoiceType,
  deliveryFee,
  vatMode,
  calcTax,
}: UsePosTotalsParams) {
  const reservedWalletAmounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const item of cart) {
      if (item.item_type === "digital_service" && item.digital_wallet_id) {
        map[item.digital_wallet_id] = Number(
          ((map[item.digital_wallet_id] ?? 0) + (item.service_amount ?? 0)).toFixed(2),
        );
      }
    }
    return map;
  }, [cart]);

  // Digital services are pass-through untaxed; product items follow tenant VAT rules.
  const productSubtotal = useMemo(
    () =>
      cart
        .filter((item) => item.item_type !== "digital_service")
        .reduce(
          (sum, item) =>
            sum + Math.max(0, item.quantity * item.unit_price - (item.discount_amount || 0)),
          0,
        ),
    [cart],
  );

  const digitalSubtotal = useMemo(
    () =>
      cart
        .filter((item) => item.item_type === "digital_service")
        .reduce(
          (sum, item) =>
            sum + Math.max(0, item.quantity * item.unit_price - (item.discount_amount || 0)),
          0,
        ),
    [cart],
  );

  const subtotal = useMemo(
    () => Number((productSubtotal + digitalSubtotal).toFixed(2)),
    [productSubtotal, digitalSubtotal],
  );

  const totalDiscount = Math.min(
    subtotal,
    Math.max(0, manualDiscount || 0) +
      (couponDiscount || 0) +
      (loyaltyDiscount || 0) +
      (promoDiscount || 0),
  );
  const productDiscount = Math.min(productSubtotal, totalDiscount);
  const remainingDiscount = Math.max(0, totalDiscount - productSubtotal);
  const taxableBase = Math.max(0, productSubtotal - productDiscount);
  const taxBreakdown = calcTax(taxableBase);
  const taxAmount = taxBreakdown.tax;
  const digitalNet = Math.max(0, Number((digitalSubtotal - remainingDiscount).toFixed(2)));
  const effectiveDeliveryFee = calculatePosDeliveryFee(invoiceType, deliveryFee);
  const totalAmount = Number(
    (
      (vatMode === "exclusive" ? taxBreakdown.gross : taxableBase) +
      digitalNet +
      effectiveDeliveryFee
    ).toFixed(2),
  );

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  return {
    reservedWalletAmounts,
    productSubtotal,
    digitalSubtotal,
    subtotal,
    totalDiscount,
    productDiscount,
    remainingDiscount,
    taxableBase,
    taxBreakdown,
    taxAmount,
    digitalNet,
    effectiveDeliveryFee,
    totalAmount,
    totalItemsCount,
  };
}
