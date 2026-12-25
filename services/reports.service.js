import { applyBillTotal, cartTotals } from "@/lib/calculations";
import { roundMoney } from "@/lib/currency";
import { useDataStore } from "@/store/data.store";
import { stockStatus } from "@/mock/products";
import {
  remainingQty,
  saleNetTotal,
  saleOriginalTotal,
  saleRefundedTotal,
  saleRemainingProfit,
} from "@/lib/sales";
import {
  eachDayOfInterval,
  eachMonthOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from "date-fns";

function inRange(date, from, to) {
  const parsed = coerceDate(date);
  if (!parsed) return false;
  const t = parsed.getTime();
  return t >= new Date(from).getTime() && t <= new Date(to).getTime();
}

function inScopeSales(from, to) {
  return useDataStore
    .getState()
    .sales.filter((s) => s.status !== "voided" && inRange(s.createdAt, from, to));
}

function withTotals(sale) {
  const totals = applyBillTotal(
    cartTotals(sale.items, sale.orderDiscount, sale.taxPercent),
    sale.billTotal,
    sale.taxPercent
  );
  return {
    ...sale,
    ...totals,
    originalTotal: saleOriginalTotal(sale.items),
    refundedTotal: saleRefundedTotal(sale),
    netTotal: saleNetTotal(sale, totals),
    profit: saleRemainingProfit(sale.items, sale),
  };
}

export const reportsService = {
  rangeSales(from, to) {
    return inScopeSales(from, to).map(withTotals);
  },

  dashboard(from, to) {
    const sales = this.rangeSales(from, to);
    const products = useDataStore.getState().products;
    const users = useDataStore.getState().users;
    const categories = useDataStore.getState().categories;
    const profit = sales.reduce((s, x) => s + x.profit, 0);
    // Count by return date (not original sale date), so today's returns always show.
    const periodReturns = this.returns(from, to).sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );
    const returnsAmount = roundMoney(
      periodReturns.reduce((sum, entry) => sum + (Number(entry.totalRefund) || 0), 0)
    );
    // Revenue: period sales at face value, minus refunds that happened in this period
    // (by return date). A return on an old sale cuts today's money, not the sale day.
    const grossSales = sales.reduce((s, x) => s + (Number(x.grandTotal) || 0), 0);
    const revenue = roundMoney(grossSales - returnsAmount);
    const returnsCount = periodReturns.length;
    const returnsQty = periodReturns.reduce(
      (sum, entry) =>
        sum + (entry.items ?? []).reduce((qty, item) => qty + (Number(item.quantity) || 0), 0),
      0
    );
    const discountAmount = sales.reduce((s, x) => s + Math.max(0, (x.originalTotal || 0) - (x.taxable || 0)), 0);
    const low = products.filter((p) => stockStatus(p) !== "in");

    const productMap = new Map();
    const categoryMap = new Map();
    const cashierMap = new Map();
    const salesmanMap = new Map();

    for (const sale of sales) {
      const cashier = users.find((u) => u.id === sale.cashierId);
      cashierMap.set(sale.cashierId, {
        name: cashier?.name ?? "—",
        total: (cashierMap.get(sale.cashierId)?.total ?? 0) + (Number(sale.grandTotal) || 0),
      });
      if (sale.salesmanId) {
        const salesman = users.find((u) => u.id === sale.salesmanId);
        salesmanMap.set(sale.salesmanId, {
          name: salesman?.name ?? "—",
          total: (salesmanMap.get(sale.salesmanId)?.total ?? 0) + (Number(sale.grandTotal) || 0),
        });
      }
      for (const item of sale.items) {
        const product = products.find((p) => p.id === item.productId);
        const remaining = remainingQty(item);
        if (!remaining) continue;
        const lineTotal = (item.unitPrice * remaining);
        const key = item.productId;
        const prev = productMap.get(key) ?? {
          id: item.productId,
          name: item.name,
          articleNumber: item.articleNumber,
          qty: 0,
          total: 0,
        };
        prev.qty += remaining;
        prev.total += lineTotal;
        productMap.set(key, prev);
        const catId = product?.categoryId ?? "unknown";
        const cat = categories.find((c) => c.id === catId);
        const cprev = categoryMap.get(catId) ?? { name: cat?.name ?? "Other", total: 0 };
        cprev.total += lineTotal;
        categoryMap.set(catId, cprev);
      }
    }

    return {
      revenue,
      profit,
      tickets: sales.length,
      units: sales.reduce(
        (s, x) => s + (x.items ?? []).reduce((sum, item) => sum + remainingQty(item), 0),
        0
      ),
      returnsAmount,
      returnsCount,
      returnsQty,
      recentReturns: periodReturns.slice(0, 8),
      discountAmount,
      productCount: products.length,
      lowStockCount: low.filter((p) => stockStatus(p) === "low").length,
      outCount: low.filter((p) => stockStatus(p) === "out").length,
      stockValue: products.reduce((s, p) => s + p.costPrice * p.stock, 0),
      retailValue: products.reduce((s, p) => s + p.salePrice * p.stock, 0),
      topProducts: [...productMap.values()].sort((a, b) => b.qty - a.qty).slice(0, 8),
      byCategory: [...categoryMap.values()].sort((a, b) => b.total - a.total),
      byCashier: [...cashierMap.values()].sort((a, b) => b.total - a.total),
      bySalesman: [...salesmanMap.values()].sort((a, b) => b.total - a.total),
      lowStock: products
        .map((p) => ({ ...p, stockStatus: stockStatus(p) }))
        .filter((p) => p.stockStatus !== "in")
        .sort((a, b) => a.stock - b.stock),
      sales,
    };
  },

  dailySeries(days = 14) {
    const end = new Date();
    const start = subDays(end, days - 1);
    start.setHours(0, 0, 0, 0);
    const from = start.toISOString();
    const to = end.toISOString();
    const sales = this.rangeSales(from, to);
    const refundsByDay = refundTotalsByKey(this.returns(from, to), (d) => format(d, "yyyy-MM-dd"));
    return eachDayOfInterval({ start, end }).map((day) => {
      const key = format(day, "yyyy-MM-dd");
      const daySales = sales.filter((s) => format(new Date(s.createdAt), "yyyy-MM-dd") === key);
      const gross = daySales.reduce((s, x) => s + (Number(x.grandTotal) || 0), 0);
      return {
        label: format(day, "dd MMM"),
        date: key,
        sales: roundMoney(gross - (refundsByDay.get(key) || 0)),
        profit: daySales.reduce((s, x) => s + x.profit, 0),
        tickets: daySales.length,
      };
    });
  },

  monthlySeries() {
    const end = new Date();
    const start = startOfMonth(subDays(end, 210));
    const from = start.toISOString();
    const to = end.toISOString();
    const sales = this.rangeSales(from, to);
    const refundsByMonth = refundTotalsByKey(this.returns(from, to), (d) => format(d, "yyyy-MM"));
    return eachMonthOfInterval({ start, end }).map((month) => {
      const key = format(month, "yyyy-MM");
      const monthSales = sales.filter((s) => format(new Date(s.createdAt), "yyyy-MM") === key);
      const gross = monthSales.reduce((s, x) => s + (Number(x.grandTotal) || 0), 0);
      return {
        label: format(month, "MMM"),
        date: key,
        sales: roundMoney(gross - (refundsByMonth.get(key) || 0)),
        profit: monthSales.reduce((s, x) => s + x.profit, 0),
        tickets: monthSales.length,
      };
    });
  },

  productWise(from, to) {
    const sales = this.rangeSales(from, to);
    const map = new Map();
    for (const sale of sales) {
      for (const item of sale.items) {
        const remaining = remainingQty(item);
        if (!remaining) continue;
        const prev = map.get(item.productId) ?? {
          name: item.name,
          articleNumber: item.articleNumber,
          qty: 0,
          revenue: 0,
          profit: 0,
        };
        const lineRevenue = item.unitPrice * remaining;
        prev.qty += remaining;
        prev.revenue += lineRevenue;
        prev.profit += (item.unitPrice - item.costPrice) * remaining;
        map.set(item.productId, prev);
      }
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  },

  returns(from, to) {
    const users = useDataStore.getState().users;
    return useDataStore
      .getState()
      .sales.filter((sale) => sale.status !== "voided")
      .flatMap((sale) =>
        returnEntriesFor(sale)
          .filter((entry) => {
            const createdAt = coerceDate(entry.createdAt) ?? coerceDate(sale.createdAt);
            if (!createdAt) return !from && !to;
            if (!from && !to) return true;
            return inRange(createdAt, from, to);
          })
          .map((entry) => {
            const createdAt = coerceDate(entry.createdAt) ?? coerceDate(sale.createdAt);
            return {
              ...entry,
              createdAt: createdAt ? createdAt.toISOString() : entry.createdAt,
              invoiceNumber: sale.invoiceNumber,
              saleId: sale.id,
              paymentMethod: sale.paymentMethod,
              salesman: users.find((u) => u.id === sale.salesmanId)?.name ?? sale.salesmanName ?? "—",
              cashier: users.find((u) => u.id === entry.cashierId)?.name ?? entry.cashierName ?? "—",
            };
          })
      );
  },

  returnLines({ from, to, query = "", paymentMethod = "all" } = {}) {
    const users = useDataStore.getState().users;
    const q = String(query || "").trim().toLowerCase();
    const lines = [];

    for (const sale of useDataStore.getState().sales) {
      if (sale.status === "voided") continue;
      if (paymentMethod !== "all" && sale.paymentMethod !== paymentMethod) continue;
      const salesman = users.find((u) => u.id === sale.salesmanId);
      for (const entry of returnEntriesFor(sale)) {
        const createdAt = coerceDate(entry.createdAt) ?? coerceDate(sale.createdAt);
        if (!createdAt) {
          if (from || to) continue;
        } else {
          const day = format(createdAt, "yyyy-MM-dd");
          if (from && day < from) continue;
          if (to && day > to) continue;
        }
        const cashier = users.find((u) => u.id === entry.cashierId);
        const entryItems = entry.items ?? [];
        for (let itemIndex = 0; itemIndex < entryItems.length; itemIndex += 1) {
          const item = entryItems[itemIndex];
          const row = {
            id: `${entry.id}-${item.productId || "p"}-${item.color || ""}-${item.size || ""}-${itemIndex}`,
            returnId: entry.id,
            createdAt: createdAt ? createdAt.toISOString() : sale.createdAt,
            invoiceNumber: sale.invoiceNumber,
            saleId: sale.id,
            paymentMethod: sale.paymentMethod,
            cashier: cashier?.name ?? entry.cashierName ?? "—",
            salesman: salesman?.name ?? sale.salesmanName ?? "—",
            reason: entry.reason || "",
            productId: item.productId,
            name: item.name,
            articleNumber: item.articleNumber,
            color: item.color,
            size: item.size,
            quantity: Number(item.quantity) || 0,
            refundAmount: Number(item.refundAmount) || 0,
          };
          if (q) {
            const invoice = String(row.invoiceNumber || "").toLowerCase();
            const looksLikeInvoice = q.includes("-") || /^\d+$/.test(q);
            if (looksLikeInvoice) {
              const seq = invoice.split("-").pop() || "";
              const hit =
                invoice === q ||
                invoice.includes(q) ||
                (/^\d+$/.test(q) &&
                  (seq === q || seq.replace(/^0+/, "") === q.replace(/^0+/, "")));
              if (!hit) continue;
            } else {
              const hay = [row.name, row.articleNumber, row.invoiceNumber, row.reason, row.cashier, row.salesman]
                .join(" ")
                .toLowerCase();
              if (!hay.includes(q)) continue;
            }
          }
          lines.push(row);
        }
      }
    }

    lines.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return lines;
  },

  summarizeReturns(lines) {
    const methods = ["cash", "card", "jazzcash", "easypaisa"];
    const byPayment = Object.fromEntries(methods.map((method) => [method, { payments: 0, qty: 0, refund: 0 }]));
    const seenReturns = new Set();
    const seenByPayment = new Set();
    const productMap = new Map();
    let qty = 0;
    let refund = 0;

    for (const line of lines) {
      qty += line.quantity;
      refund += line.refundAmount;
      if (!byPayment[line.paymentMethod]) {
        byPayment[line.paymentMethod] = { payments: 0, qty: 0, refund: 0 };
      }
      const pay = byPayment[line.paymentMethod];
      pay.qty += line.quantity;
      pay.refund += line.refundAmount;
      seenReturns.add(line.returnId);
      const payKey = `${line.paymentMethod}:${line.returnId}`;
      if (!seenByPayment.has(payKey)) {
        seenByPayment.add(payKey);
        pay.payments += 1;
      }
      const prev = productMap.get(line.productId) ?? {
        productId: line.productId,
        name: line.name,
        articleNumber: line.articleNumber,
        qty: 0,
        refund: 0,
        returnIds: new Set(),
      };
      prev.qty += line.quantity;
      prev.refund += line.refundAmount;
      prev.returnIds.add(line.returnId);
      productMap.set(line.productId, prev);
    }

    const products = [...productMap.values()]
      .map((product) => ({
        productId: product.productId,
        name: product.name,
        articleNumber: product.articleNumber,
        qty: product.qty,
        refund: roundMoney(product.refund),
        payments: product.returnIds.size,
      }))
      .sort((a, b) => b.qty - a.qty || b.refund - a.refund);

    return {
      qty,
      refund: roundMoney(refund),
      payments: seenReturns.size,
      productsCount: products.length,
      byPayment,
      products,
    };
  },

  discounts(from, to) {
    const users = useDataStore.getState().users;
    return this.rangeSales(from, to)
      .map((sale) => ({
        ...sale,
        cashierName: users.find((u) => u.id === sale.cashierId)?.name ?? sale.cashierName ?? "—",
        salesmanName: users.find((u) => u.id === sale.salesmanId)?.name ?? sale.salesmanName ?? "—",
        difference: Math.max(0, (sale.originalTotal || 0) - (sale.taxable || 0)),
      }))
      .filter((sale) => sale.difference > 0)
      .sort((a, b) => b.difference - a.difference);
  },

  inventoryReport() {
    const products = useDataStore.getState().products;
    const categories = useDataStore.getState().categories;
    return products.map((p) => ({
      ...p,
      category: categories.find((c) => c.id === p.categoryId)?.name ?? "—",
      stockStatus: stockStatus(p),
      costValue: p.costPrice * p.stock,
      retailValue: p.salePrice * p.stock,
    }));
  },

  monthBounds() {
    const now = new Date();
    return {
      from: startOfMonth(now).toISOString(),
      to: endOfMonth(now).toISOString(),
    };
  },

  periodRange(period, customFrom, customTo) {
    const now = new Date();
    if (period === "lastWeek") {
      const last = subWeeks(now, 1);
      return {
        from: startOfDayIso(startOfWeek(last, { weekStartsOn: 1 })),
        to: endOfDayIso(endOfWeek(last, { weekStartsOn: 1 })),
        label: "lastWeek",
      };
    }
    if (period === "thisMonth") {
      return {
        from: startOfDayIso(startOfMonth(now)),
        to: endOfDayIso(endOfMonth(now)),
        label: "thisMonth",
      };
    }
    if (period === "lastMonth") {
      const last = subMonths(now, 1);
      return {
        from: startOfDayIso(startOfMonth(last)),
        to: endOfDayIso(endOfMonth(last)),
        label: "lastMonth",
      };
    }
    if (period === "custom") {
      const fromDate = customFrom ? new Date(`${customFrom}T00:00:00`) : startOfMonth(now);
      const toDate = customTo ? new Date(`${customTo}T23:59:59`) : now;
      return {
        from: startOfDayIso(fromDate),
        to: endOfDayIso(toDate),
        label: "custom",
      };
    }
    return {
      from: startOfDayIso(startOfWeek(now, { weekStartsOn: 1 })),
      to: endOfDayIso(endOfWeek(now, { weekStartsOn: 1 })),
      label: "thisWeek",
    };
  },

  statement(from, to, preexistingDash) {
    const users = useDataStore.getState().users;
    const dash = preexistingDash ?? this.dashboard(from, to);
    const products = this.productWise(from, to);
    const sales = this.rangeSales(from, to).map((sale) => ({
      ...sale,
      cashierName: users.find((u) => u.id === sale.cashierId)?.name ?? sale.cashierName ?? "—",
      salesmanName: users.find((u) => u.id === sale.salesmanId)?.name ?? sale.salesmanName ?? "—",
    }));
    return {
      from,
      to,
      generatedAt: new Date().toISOString(),
      summary: {
        revenue: dash.revenue,
        profit: dash.profit,
        tickets: dash.tickets,
        units: dash.units,
        returnsAmount: dash.returnsAmount,
        discountAmount: dash.discountAmount,
      },
      byCashier: dash.byCashier,
      bySalesman: dash.bySalesman,
      products,
      sales,
    };
  },
};

function startOfDayIso(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next.toISOString();
}

function endOfDayIso(date) {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next.toISOString();
}

function coerceDate(value) {
  if (!value) return null;
  if (typeof value?.toDate === "function") {
    const next = value.toDate();
    return Number.isNaN(next.getTime()) ? null : next;
  }
  if (typeof value?.seconds === "number") {
    const next = new Date(value.seconds * 1000);
    return Number.isNaN(next.getTime()) ? null : next;
  }
  const next = new Date(value);
  return Number.isNaN(next.getTime()) ? null : next;
}

/** Sum refund amounts keyed by return date (not original sale date). */
function refundTotalsByKey(returnEntries, keyFn) {
  const map = new Map();
  for (const entry of returnEntries ?? []) {
    const createdAt = coerceDate(entry?.createdAt);
    if (!createdAt) continue;
    const key = keyFn(createdAt);
    map.set(key, (map.get(key) || 0) + (Number(entry.totalRefund) || 0));
  }
  return map;
}

function asReturnEntries(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (value && typeof value === "object") return Object.values(value).filter(Boolean);
  return [];
}

function synthesizeReturnItems(sale, items) {
  return (items ?? []).map((item) => {
    const qty = Number(item.returnedQty) || 0;
    const unit = Number(item.unitPrice) || 0;
    const discount = Number(item.discount) || 0;
    const lineDiscount = qty && item.quantity ? (discount * qty) / (Number(item.quantity) || qty) : discount;
    return {
      productId: item.productId,
      name: item.name,
      articleNumber: item.articleNumber,
      color: item.color,
      size: item.size,
      quantity: qty,
      refundAmount: roundMoney(Math.max(0, unit * qty - lineDiscount)),
    };
  });
}

/** Prefer stored return receipts; if missing, recover from returnedQty / returned status. */
function returnEntriesFor(sale) {
  const entries = asReturnEntries(sale?.returns)
    .map((entry, index) => ({
      ...entry,
      id: entry?.id || `ret-${sale.id}-${index}`,
      items: Array.isArray(entry?.items)
        ? entry.items
        : entry?.items && typeof entry.items === "object"
          ? Object.values(entry.items)
          : [],
    }))
    .filter((entry) => (entry.items ?? []).some((item) => (Number(item.quantity) || 0) > 0));

  if (entries.length) return entries;

  let returnedItems = (sale.items ?? []).filter((item) => (Number(item.returnedQty) || 0) > 0);

  if (!returnedItems.length && (sale.status === "returned" || sale.status === "partially_returned")) {
    returnedItems = (sale.items ?? [])
      .map((item) => {
        const sold = Number(item.quantity) || 0;
        const left = remainingQty(item);
        const missing = Math.max(0, sold - left);
        if (sale.status === "returned") {
          return { ...item, returnedQty: sold > 0 ? sold : Number(item.returnedQty) || 0 };
        }
        return missing > 0 ? { ...item, returnedQty: missing } : null;
      })
      .filter((item) => item && (Number(item.returnedQty) || 0) > 0);
  }

  if (!returnedItems.length) return [];

  const items = synthesizeReturnItems(sale, returnedItems);
  const totalRefund = roundMoney(items.reduce((sum, item) => sum + (Number(item.refundAmount) || 0), 0));
  return [
    {
      id: `synth-${sale.id}`,
      createdAt: sale.updatedAt || sale.createdAt,
      cashierId: sale.cashierId,
      cashierName: sale.cashierName ?? "",
      reason: "",
      totalRefund,
      items,
    },
  ];
}
