import { roundMoney } from "@/lib/currency";
import { applyBillTotal, cartTotals, itemFinalAmount } from "@/lib/calculations";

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

/** Receipt amounts always follow the frozen sale snapshot, never live product prices. */
export function saleReceiptAmounts(sale) {
  const totals = applyBillTotal(
    cartTotals(sale?.items, sale?.orderDiscount, sale?.taxPercent),
    sale?.billTotal,
    sale?.taxPercent
  );
  const originalTotal = saleOriginalTotal(sale?.items);
  const grandTotal = roundMoney(Number(totals.grandTotal) || 0);
  return {
    ...totals,
    originalTotal,
    receiptSubtotal: originalTotal,
    receiptDiscount: roundMoney(Math.max(0, originalTotal - grandTotal)),
    grandTotal,
  };
}

export function snapshotSaleItems(lineItems, products) {
  const catalog = Array.isArray(products) ? products : [];
  return (lineItems ?? []).map((item) => {
    const product = catalog.find((row) => row.id === item.productId) ?? null;
    const livePrice =
      product != null
        ? Math.max(0, Number(product.salePrice) || 0)
        : Math.max(0, Number(item.originalPrice ?? item.unitPrice) || 0);
    const overridden = Boolean(item.priceOverridden);
    const unitPrice = overridden ? Math.max(0, Number(item.unitPrice) || 0) : livePrice;
    return {
      productId: item.productId,
      name: product?.name ?? item.name,
      articleNumber: product?.articleNumber ?? item.articleNumber,
      color: item.color,
      size: item.size,
      originalPrice: livePrice,
      unitPrice,
      costPrice: product?.costPrice ?? item.costPrice,
      quantity: item.quantity,
      discount: item.discount,
      image: "",
      returnedQty: 0,
    };
  });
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

export function saleRemainingProfit(items, sale) {
  const list = items ?? [];
  const selling = roundMoney(list.reduce((sum, item) => sum + itemSellingAmount(item), 0));
  const paid = sale
    ? applyBillTotal(
        cartTotals(list, sale.orderDiscount, sale.taxPercent),
        sale.billTotal,
        sale.taxPercent
      ).grandTotal
    : selling;
  const ratio = selling > 0 ? paid / selling : 0;
  return roundMoney(
    list.reduce((sum, item) => {
      const qty = Number(item.quantity) || 0;
      const left = remainingQty(item);
      if (!qty || !left) return sum;
      const linePaid = roundMoney(itemSellingAmount(item) * ratio);
      const cost = roundMoney((Number(item.costPrice) || 0) * qty);
      const full = roundMoney(linePaid - cost);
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
