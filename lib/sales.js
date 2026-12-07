import { roundMoney } from "@/lib/currency";
import { applyBillTotal, cartTotals, itemFinalAmount, itemProfit } from "@/lib/calculations";

export function itemOriginalPrice(item) {
  return Number(item?.originalPrice ?? item?.unitPrice) || 0;
}

export function itemOriginalAmount(item) {
  return roundMoney(itemOriginalPrice(item) * (Number(item?.quantity) || 0));
}

export function itemSellingAmount(item) {
  return itemFinalAmount(item?.unitPrice, item?.quantity, item?.discount);
}

export function itemPriceDifference(item) {
  return roundMoney(itemOriginalAmount(item) - itemSellingAmount(item));
}

export function remainingQty(item) {
  return Math.max(0, (Number(item?.quantity) || 0) - (Number(item?.returnedQty) || 0));
}

export function saleOriginalTotal(items) {
  return roundMoney((items ?? []).reduce((sum, item) => sum + itemOriginalAmount(item), 0));
}

export function saleRefundedTotal(sale) {
  return roundMoney(
    (sale?.returns ?? []).reduce((sum, entry) => sum + (Number(entry.totalRefund) || 0), 0)
  );
}

export function saleNetTotal(sale, totals) {
  const grand =
    totals?.grandTotal ??
    cartTotals(sale.items, sale.orderDiscount, sale.taxPercent).grandTotal;
  return roundMoney(grand - saleRefundedTotal(sale));
}

export function saleRemainingProfit(items) {
  return roundMoney(
    (items ?? []).reduce((sum, item) => {
      const qty = Number(item.quantity) || 0;
      const left = remainingQty(item);
      if (!qty || !left) return sum;
      const full = itemProfit(item.unitPrice, item.costPrice, qty, item.discount);
      return sum + roundMoney(full * (left / qty));
    }, 0)
  );
}

export function refundForQuantity(item, qty, sale) {
  const quantity = Math.max(1, Number(item.quantity) || 1);
  const take = Math.max(0, Math.min(Number(qty) || 0, remainingQty(item)));
  if (!take) return 0;
  const totals = applyBillTotal(
    cartTotals(sale.items, sale.orderDiscount, sale.taxPercent),
    sale.billTotal,
    sale.taxPercent
  );
  const lineFinal = itemSellingAmount(item);
  const afterItemDiscount = totals.itemsSubtotal - totals.itemsDiscount;
  const orderShare =
    afterItemDiscount > 0 ? (lineFinal / afterItemDiscount) * totals.orderDiscountAmount : 0;
  const linePaid = roundMoney(lineFinal - orderShare);
  const lineTax = totals.taxable > 0 ? roundMoney((linePaid / totals.taxable) * totals.tax) : 0;
  const paid = roundMoney(linePaid + lineTax);
  return roundMoney((paid / quantity) * take);
}

export function canReturnSale(sale) {
  if (!sale || sale.status === "voided") return false;
  return (sale.items ?? []).some((item) => remainingQty(item) > 0);
}
