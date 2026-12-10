import { uniqueId } from "@/lib/utils";
import { applyBillTotal, cartTotals } from "@/lib/calculations";
import { roundMoney } from "@/lib/currency";
import { canReturnSale, refundForQuantity, remainingQty } from "@/lib/sales";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { useUiStore } from "@/store/ui.store";
import { allocateNextInvoiceNumber, COLLECTIONS, deleteCloudDoc, upsertCloudDoc } from "@/lib/firebase/cloud";
import { canDeleteSale } from "@/lib/permissions";

function pad(n) {
  return String(n).padStart(5, "0");
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function maxInvoiceSequence(prefix, sales) {
  const re = new RegExp(`^${escapeRegExp(prefix)}-(\\d+)$`, "i");
  let max = 0;
  for (const sale of sales ?? []) {
    const match = String(sale?.invoiceNumber || "").trim().match(re);
    if (match) max = Math.max(max, Number(match[1]) || 0);
  }
  return max;
}

function usedInvoiceNumbers(sales) {
  return new Set(
    (sales ?? [])
      .map((sale) => String(sale?.invoiceNumber || "").trim().toLowerCase())
      .filter(Boolean)
  );
}

function allocateInvoiceLocally() {
  const settings = useSettingsStore.getState().settings;
  const sales = useDataStore.getState().sales;
  const prefix = String(settings.invoicePrefix || "HK").trim() || "HK";
  const used = usedInvoiceNumbers(sales);
  let next = Math.max(Number(settings.nextInvoiceNumber) || 1, maxInvoiceSequence(prefix, sales) + 1);
  let invoiceNumber = `${prefix}-${pad(next)}`;
  while (used.has(invoiceNumber.toLowerCase())) {
    next += 1;
    invoiceNumber = `${prefix}-${pad(next)}`;
  }
  pushSettings({ nextInvoiceNumber: next + 1, invoicePrefix: prefix });
  return invoiceNumber;
}

async function reserveInvoiceNumber() {
  const settings = useSettingsStore.getState().settings;
  const sales = useDataStore.getState().sales;
  const prefix = String(settings.invoicePrefix || "HK").trim() || "HK";
  const floor = Math.max(Number(settings.nextInvoiceNumber) || 1, maxInvoiceSequence(prefix, sales) + 1);
  const used = usedInvoiceNumbers(sales);

  try {
    const allocated = await allocateNextInvoiceNumber({ prefix, floor });
    if (allocated?.invoiceNumber) {
      let next = Number(String(allocated.invoiceNumber).split("-").pop()) || floor;
      let invoiceNumber = allocated.invoiceNumber;
      const allocatedPrefix = String(allocated.invoicePrefix || prefix).trim() || prefix;
      while (used.has(invoiceNumber.toLowerCase())) {
        next += 1;
        invoiceNumber = `${allocatedPrefix}-${pad(next)}`;
      }
      useSettingsStore.getState().updateSettings({
        nextInvoiceNumber: Math.max(Number(allocated.nextInvoiceNumber) || next + 1, next + 1),
        invoicePrefix: allocatedPrefix,
      });
      if (invoiceNumber !== allocated.invoiceNumber) {
        void upsertCloudDoc(COLLECTIONS.settings, "app", {
          ...useSettingsStore.getState().settings,
          nextInvoiceNumber: next + 1,
          invoicePrefix: allocatedPrefix,
        }).catch((error) => console.error("settings sync", error));
      }
      return invoiceNumber;
    }
  } catch (error) {
    console.warn("invoice allocate cloud fallback", error);
  }
  return allocateInvoiceLocally();
}

/** HK-10478, HK/10478, HK_10478, hk10478 → same key */
function normalizeInvoiceKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_\-/.\\|,]+/g, "");
}

function invoiceSeqDigits(value) {
  const raw = String(value || "").trim();
  const parts = raw.split(/[\s_\-/.\\|,]+/);
  const tail = parts.length > 1 ? parts[parts.length - 1] : raw;
  return String(tail).replace(/\D/g, "");
}

function looksLikeInvoiceCode(value) {
  const q = String(value || "").trim();
  if (!q) return false;
  if (/^\d+$/.test(q)) return true;
  if (/[/\-_.\\|,]/.test(q) && /\d/.test(q)) return true;
  return /^[a-z]+\d+$/i.test(normalizeInvoiceKey(q));
}

function invoiceCodesMatch(stored, scanned) {
  const a = normalizeInvoiceKey(stored);
  const b = normalizeInvoiceKey(scanned);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const da = invoiceSeqDigits(stored);
  const db = invoiceSeqDigits(scanned);
  if (da && db && (da === db || da.replace(/^0+/, "") === db.replace(/^0+/, ""))) return true;
  return false;
}

function saleMatchesQuery(sale, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  const invoice = String(sale.invoiceNumber || "").toLowerCase();

  if (looksLikeInvoiceCode(q)) {
    return invoiceCodesMatch(invoice, q);
  }

  if (invoice.includes(q) || normalizeInvoiceKey(invoice).includes(normalizeInvoiceKey(q))) return true;
  const people = [sale.cashier?.name, sale.salesman?.name, sale.salesmanCode, sale.salesman?.code]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (people.includes(q)) return true;
  return (sale.items ?? []).some((item) =>
    [item.name, item.articleNumber].join(" ").toLowerCase().includes(q)
  );
}

function pushSale(sale) {
  const store = useDataStore.getState();
  const exists = store.sales.some((item) => item.id === sale.id);
  if (exists) store.updateSale(sale.id, sale);
  else store.addSale(sale);
  void upsertCloudDoc(COLLECTIONS.sales, sale.id, sale).catch((error) =>
    console.error("sale sync", error)
  );
}

function pushProducts(ids) {
  const products = useDataStore.getState().products;
  for (const id of ids) {
    const product = products.find((item) => item.id === id);
    if (!product) continue;
    void upsertCloudDoc(COLLECTIONS.products, product.id, product).catch((error) =>
      console.error("stock sync", error)
    );
  }
}

function pushSettings(patch) {
  useSettingsStore.getState().updateSettings(patch);
  const settings = useSettingsStore.getState().settings;
  void upsertCloudDoc(COLLECTIONS.settings, "app", settings).catch((error) =>
    console.error("settings sync", error)
  );
}

/** Prevents double-submit while invoice allocate / stock write is in flight. */
let completeInFlight = false;
let dedupeInFlight = false;

function saleBurstKey(sale) {
  const items = (sale?.items ?? [])
    .map(
      (item) =>
        `${item.productId || ""}|${item.color || ""}|${item.size || ""}|${Number(item.quantity) || 0}|${Number(item.unitPrice) || 0}|${Number(item.discount) || 0}`
    )
    .sort()
    .join(";");
  return [
    sale?.cashierId || "",
    sale?.salesmanId || "",
    sale?.paymentMethod || "",
    Number(sale?.billTotal) || "",
    items,
  ].join("::");
}

function purgeSaleLocalAndCloud(sale, { actorId } = {}) {
  const store = useDataStore.getState();
  const restoreLines = (sale.items ?? [])
    .map((item) => ({
      productId: item.productId,
      quantity: Number(item.quantity) || 0,
      color: item.color,
      size: item.size,
    }))
    .filter((line) => line.productId && line.quantity > 0);

  if (restoreLines.length) {
    store.restoreStockForReturn(restoreLines);
    pushProducts([...new Set(restoreLines.map((line) => line.productId))]);
  }

  store.removeSale(sale.id);
  store.logActivity({
    userId: actorId,
    action: "sale_deleted",
    description: `Removed duplicate sale ${sale.invoiceNumber}. Stock restored.`,
  });
  return deleteCloudDoc(COLLECTIONS.sales, sale.id).catch((error) => {
    console.error("duplicate sale delete", error);
  });
}

export const salesService = {
  list({
    query = "",
    cashierId = "all",
    salesmanId = "all",
    paymentMethod = "all",
    status = "all",
    from,
    to,
  } = {}) {
    const store = useDataStore.getState();
    // Filter on raw rows first — enriching every sale up front was a major lag source.
    let items = store.sales;
    if (cashierId !== "all") items = items.filter((s) => s.cashierId === cashierId);
    if (salesmanId !== "all") items = items.filter((s) => s.salesmanId === salesmanId);
    if (paymentMethod !== "all") items = items.filter((s) => s.paymentMethod === paymentMethod);
    if (status !== "all") items = items.filter((s) => s.status === status);
    if (from) {
      const start = new Date(from).getTime();
      items = items.filter((s) => new Date(s.createdAt).getTime() >= start);
    }
    if (to) {
      const end = new Date(to).getTime();
      items = items.filter((s) => new Date(s.createdAt).getTime() <= end);
    }
    if (query) items = items.filter((s) => saleMatchesQuery(s, query));
    return items.map((s) => store.enrichSale(s));
  },

  get(id) {
    const store = useDataStore.getState();
    const sale = store.sales.find((s) => s.id === id);
    return sale ? store.enrichSale(sale) : null;
  },

  /** Resolve a scanned invoice barcode / typed invoice number to one sale. */
  findByInvoice(code) {
    const raw = String(code || "").trim();
    if (!raw) return null;
    const store = useDataStore.getState();
    const sales = store.sales;

    const exactNorm = sales.find((s) => invoiceCodesMatch(s.invoiceNumber, raw));
    if (exactNorm) {
      const sameNorm = sales.filter((s) => invoiceCodesMatch(s.invoiceNumber, raw));
      const pick =
        sameNorm.length === 1
          ? sameNorm[0]
          : sameNorm.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
      return store.enrichSale(pick);
    }

    const hits = sales.filter((s) => saleMatchesQuery(s, raw));
    if (!hits.length) return null;
    const pick =
      hits.length === 1
        ? hits[0]
        : hits.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
    return store.enrichSale(pick);
  },

  async complete({ items, orderDiscount, paymentMethod, cashReceived, salesmanId, taxPercent, showOriginalPrice, billTotal }) {
    if (completeInFlight) {
      const err = new Error("sale_complete_in_flight");
      err.code = "sale_complete_in_flight";
      throw err;
    }
    const lineItems = Array.isArray(items) ? items : [];
    if (!lineItems.length) {
      const err = new Error("sale_need_items");
      err.code = "sale_need_items";
      throw err;
    }

    completeInFlight = true;
    try {
      const settings = useSettingsStore.getState().settings;
      const cashier = useAuthStore.getState().user;
      const salesman = useDataStore.getState().users.find((u) => u.id === salesmanId) ?? null;
      const invoiceNumber = await reserveInvoiceNumber();
      const sale = {
        id: uniqueId("sale"),
        invoiceNumber,
        createdAt: new Date().toISOString(),
        cashierId: cashier?.id,
        cashierName: cashier?.name ?? "",
        salesmanId: salesmanId || null,
        salesmanName: salesman?.name ?? "",
        salesmanCode: salesman?.code ?? "",
        paymentMethod,
        status: "completed",
        taxPercent: taxPercent ?? settings.taxPercent,
        orderDiscount,
        cashReceived: paymentMethod === "cash" ? Number(cashReceived) || 0 : 0,
        showOriginalPrice: Boolean(showOriginalPrice),
        ...(billTotal !== undefined && billTotal !== null && String(billTotal).trim() !== "" && Number.isFinite(Number(billTotal))
          ? { billTotal: roundMoney(Math.max(0, Number(billTotal))) }
          : {}),
        returns: [],
        items: lineItems.map((i) => ({
          productId: i.productId,
          name: i.name,
          articleNumber: i.articleNumber,
          color: i.color,
          size: i.size,
          originalPrice: i.originalPrice ?? i.unitPrice,
          unitPrice: i.unitPrice,
          costPrice: i.costPrice,
          quantity: i.quantity,
          discount: i.discount,
          // Do not embed product images on sales — base64 blew up Firestore + localStorage.
          image: "",
          returnedQty: 0,
        })),
      };
      useDataStore.getState().reduceStockForSale(sale.items);
      pushSale(sale);
      pushProducts([...new Set(sale.items.map((item) => item.productId).filter(Boolean))]);
      const totals = applyBillTotal(
        cartTotals(sale.items, sale.orderDiscount, sale.taxPercent),
        sale.billTotal,
        sale.taxPercent
      );
      useDataStore.getState().logActivity({
        userId: cashier?.id,
        action: "sale_created",
        description: `Sale ${invoiceNumber} completed for ${Math.round(totals.grandTotal)} · cashier ${cashier?.name ?? "-"} · salesman ${salesman?.name ?? "-"}.`,
      });
      const discountUsed = totals.totalDiscount > 0 || sale.items.some((item) => (item.originalPrice ?? item.unitPrice) !== item.unitPrice);
      if (discountUsed) {
        useDataStore.getState().logActivity({
          userId: cashier?.id,
          action: "discount_applied",
          description: `Price adjustment of ${Math.round(totals.totalDiscount || (saleOriginalDiff(sale.items, totals)))} applied on ${invoiceNumber}.`,
        });
      }
      const completed = useDataStore.getState().enrichSale(sale);
      useUiStore.getState().addNotification({
        title: `Receipt ready: ${invoiceNumber}`,
        body: "Sale completed. Print or download the receipt.",
        details: `Invoice ${invoiceNumber} is ready. Open it to print a copy or download a PDF for the customer.`,
        type: "sale",
        saleId: sale.id,
        href: `/sales?sale=${sale.id}`,
      });
      return completed;
    } finally {
      completeInFlight = false;
    }
  },

  /**
   * Remove burst duplicates from double-clicks (same cart, same second/window).
   * Keeps the earliest invoice; restores stock for purged copies.
   */
  async dedupeRecentBursts({ withinMs = 3 * 60 * 60 * 1000, windowMs = 12_000 } = {}) {
    if (dedupeInFlight) return { removed: 0 };
    dedupeInFlight = true;
    try {
      const now = Date.now();
      const sales = [...(useDataStore.getState().sales ?? [])]
        .filter((sale) => sale?.status !== "voided")
        .filter((sale) => {
          const t = new Date(sale.createdAt).getTime();
          return Number.isFinite(t) && now - t <= withinMs;
        })
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

      const groups = new Map();
      for (const sale of sales) {
        const key = saleBurstKey(sale);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(sale);
      }

      const actorId = useAuthStore.getState().user?.id;
      const toRemove = [];
      for (const cluster of groups.values()) {
        if (cluster.length < 2) continue;
        // Split into time-bursts so two real sales hours apart are never merged.
        const bursts = [];
        for (const sale of cluster) {
          const t = new Date(sale.createdAt).getTime();
          const burst = bursts.find((row) => Math.abs(row.anchor - t) <= gapMs);
          if (burst) {
            burst.sales.push(sale);
            burst.anchor = Math.min(burst.anchor, t);
          } else {
            bursts.push({ anchor: t, sales: [sale] });
          }
        }
        for (const burst of bursts) {
          if (burst.sales.length < 2) continue;
          const keep = [...burst.sales].sort((a, b) => {
            const ta = new Date(a.createdAt) - new Date(b.createdAt);
            if (ta !== 0) return ta;
            return String(a.invoiceNumber || "").localeCompare(String(b.invoiceNumber || ""));
          })[0];
          for (const sale of burst.sales) {
            if (sale.id !== keep.id) toRemove.push(sale);
          }
        }
      }

      for (const sale of toRemove) {
        await purgeSaleLocalAndCloud(sale, { actorId });
      }
      return { removed: toRemove.length };
    } finally {
      dedupeInFlight = false;
    }
  },

  returnSale(saleId, lines, { reason } = {}) {
    const store = useDataStore.getState();
    const current = store.sales.find((s) => s.id === saleId);
    if (!current) return { ok: false, error: "notFound" };
    if (!canReturnSale(current)) return { ok: false, error: "alreadyReturned" };

    const requested = (lines ?? [])
      .map((line, fallbackIndex) => ({
        productId: line.productId,
        color: line.color,
        size: line.size,
        index: Number.isFinite(Number(line.index)) ? Number(line.index) : fallbackIndex,
        quantity: Math.max(0, Number(line.quantity) || 0),
      }))
      .filter((line) => line.quantity > 0);
    if (!requested.length) return { ok: false, error: "nothingToReturn" };

    const cashier = useAuthStore.getState().user;
    const returnItems = [];
    let totalRefund = 0;
    const nextItems = current.items.map((item, index) => {
      const req =
        requested.find((line) => Number(line.index) === index) ||
        requested.find(
          (line) =>
            line.productId === item.productId &&
            String(line.color || "") === String(item.color || "") &&
            String(line.size || "") === String(item.size || "")
        ) ||
        requested.find((line) => line.productId === item.productId && line.quantity > 0);
      if (!req || req.quantity <= 0) return item;
      const qty = Math.min(remainingQty(item), req.quantity);
      if (!qty) return item;
      const refundAmount = refundForQuantity(item, qty, current);
      totalRefund += refundAmount;
      returnItems.push({
        productId: item.productId,
        name: item.name,
        articleNumber: item.articleNumber,
        color: item.color,
        size: item.size,
        quantity: qty,
        refundAmount,
        originalPrice: item.originalPrice ?? item.unitPrice,
        unitPrice: item.unitPrice,
      });
      req.quantity -= qty;
      return { ...item, returnedQty: (item.returnedQty || 0) + qty };
    });

    if (!returnItems.length) return { ok: false, error: "nothingToReturn" };

    const ret = {
      id: uniqueId("ret"),
      createdAt: new Date().toISOString(),
      cashierId: cashier?.id,
      cashierName: cashier?.name ?? "",
      items: returnItems,
      totalRefund: roundMoney(totalRefund),
      reason: String(reason || "").trim(),
    };
    const allReturned = nextItems.every((item) => remainingQty(item) <= 0);
    const status = allReturned ? "returned" : "partially_returned";
    const nextReturns = [...(current.returns ?? []), ret];
    const updatedAt = new Date().toISOString();
    // Sync this exact snapshot — do not re-read the store (a cloud snapshot can
    // overwrite local state mid-return and push a sale with empty `returns`).
    const nextSale = { ...current, items: nextItems, returns: nextReturns, status, updatedAt };

    store.updateSale(saleId, {
      items: nextItems,
      returns: nextReturns,
      status,
      updatedAt,
    });
    store.restoreStockForReturn(returnItems);
    void upsertCloudDoc(COLLECTIONS.sales, saleId, nextSale)
      .then(() => {
        const latest = useDataStore.getState().sales.find((s) => s.id === saleId);
        const localReturns = Array.isArray(latest?.returns) ? latest.returns.length : 0;
        if (localReturns < nextReturns.length) {
          useDataStore.getState().updateSale(saleId, {
            items: nextItems,
            returns: nextReturns,
            status,
            updatedAt,
          });
        }
      })
      .catch((error) => console.error("sale sync", error));
    pushProducts([...new Set(returnItems.map((item) => item.productId).filter(Boolean))]);
    store.logActivity({
      userId: cashier?.id,
      action: "sale_returned",
      description: `Return on ${current.invoiceNumber} refunded ${Math.round(ret.totalRefund)}. Stock restored.`,
    });
    useUiStore.getState().addNotification({
      title: `Return processed: ${current.invoiceNumber}`,
      body: `Refund ${Math.round(ret.totalRefund)}. Stock restored.`,
      details: `Returned items on ${current.invoiceNumber}. Customer refund is the actual selling price, not the original tagged price.`,
      type: "sale",
      saleId,
      href: `/sales?sale=${saleId}`,
    });
    return { ok: true, sale: this.get(saleId), refund: ret };
  },

  async remove(saleId) {
    const user = useAuthStore.getState().user;
    if (!canDeleteSale(user?.role)) return { ok: false, error: "forbidden" };

    const store = useDataStore.getState();
    const current = store.sales.find((s) => s.id === saleId);
    if (!current) return { ok: false, error: "notFound" };

    const restoreLines = (current.items ?? [])
      .map((item) => ({
        productId: item.productId,
        quantity: remainingQty(item),
        color: item.color,
        size: item.size,
      }))
      .filter((line) => line.productId && line.quantity > 0);

    if (restoreLines.length) {
      store.restoreStockForReturn(restoreLines);
      pushProducts([...new Set(restoreLines.map((line) => line.productId))]);
    }

    store.removeSale(saleId);
    store.logActivity({
      userId: user?.id,
      action: "sale_deleted",
      description: `Deleted sale ${current.invoiceNumber}. Stock restored for unsold remainder.`,
    });

    try {
      await deleteCloudDoc(COLLECTIONS.sales, saleId);
      return { ok: true };
    } catch (error) {
      console.error("sale delete", error);
      return { ok: false, error: "network" };
    }
  },
};

function saleOriginalDiff(items, totals) {
  const original = (items ?? []).reduce(
    (sum, item) => sum + (Number(item.originalPrice ?? item.unitPrice) || 0) * (Number(item.quantity) || 0),
    0
  );
  return Math.max(0, original - (totals?.taxable || 0));
}
