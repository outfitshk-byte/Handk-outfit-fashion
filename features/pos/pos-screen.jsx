"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Ban,
  Check,
  Pause,
  Plus,
  Printer,
  ScanLine,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, StockBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { InvoicePreview } from "@/features/pos/invoice-preview";
import { printSaleReceipt } from "@/lib/print-invoice";
import { SalesmanPicker } from "@/features/pos/salesman-picker";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { productService } from "@/services/product.service";
import { stockRows, variantKey } from "@/lib/variants";
import { salesService } from "@/services/sales.service";
import { ROLES } from "@/constants/roles";
import {
  canApplyDiscount,
  canEditPrice,
  canViewCostPrice,
  canViewProfit,
  maxDiscountPercent,
} from "@/lib/permissions";
import {
  applyBillTotal,
  cartTotals,
  changeDue,
  itemFinalAmount,
  itemProfit,
  itemSubtotal,
} from "@/lib/calculations";
import { formatMoney } from "@/lib/currency";
import { priceMarginClass, profitToneClass } from "@/lib/profit-color";
import { stockStatus } from "@/mock/products";
import { useBarcodeBuffer, useDebouncedValue, useScanAutoSubmit } from "@/hooks/use-barcode";
import { cn } from "@/lib/utils";
import { ProductThumb } from "@/components/products/product-thumb";
import { normalizeBarcode } from "@/lib/barcode";

export function PosScreen() {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const products = useDataStore((s) => s.products);
  const categories = useDataStore((s) => s.categories);
  const settings = useSettingsStore((s) => s.settings);
  const items = useCartStore((s) => s.items);
  const orderDiscount = useCartStore((s) => s.orderDiscount);
  const paymentMethod = useCartStore((s) => s.paymentMethod);
  const cashReceived = useCartStore((s) => s.cashReceived);
  const salesmanId = useCartStore((s) => s.salesmanId);
  const held = useCartStore((s) => s.held);
  const searchRef = useRef(null);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [scanning, setScanning] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [invoiceSale, setInvoiceSale] = useState(null);
  /** Kept after modal close so sidebar Print can reprint the last slip. */
  const [lastReceiptSale, setLastReceiptSale] = useState(null);
  const [showOriginalPrice, setShowOriginalPrice] = useState(false);
  const [addedId, setAddedId] = useState(null);
  const ticketScrollRef = useRef(null);
  const addedTimer = useRef(null);
  const debounced = useDebouncedValue(query, 80);
  const currency = settings.currency;

  useEffect(() => {
    if (role === ROLES.SALESMAN && user?.id && !useCartStore.getState().salesmanId) {
      useCartStore.getState().setSalesmanId(user.id);
    }
  }, [role, user?.id]);

  const totals = useMemo(
    () => cartTotals(items, orderDiscount, settings.taxPercent),
    [items, orderDiscount, settings.taxPercent]
  );
  const change = changeDue(totals.grandTotal, cashReceived);
  const profitVisible = canViewProfit(role);
  const costVisible = canViewCostPrice(role);
  const ticketProfit = items.reduce(
    (sum, item) => sum + itemProfit(item.unitPrice, item.costPrice, item.quantity, item.discount),
    0
  );

  const results = useMemo(() => {
    let list = products.filter((p) => p.status === "active");
    if (categoryId !== "all") list = list.filter((p) => p.categoryId === categoryId);
    if (debounced.trim()) {
      const q = debounced.trim().toLowerCase();
      list = list.filter((p) =>
        [p.name, p.articleNumber, p.barcode, p.color, p.size].join(" ").toLowerCase().includes(q)
      );
    }
    return list.slice(0, 24);
  }, [products, categoryId, debounced]);

  const lastScanRef = useRef({ code: "", at: 0 });

  const addByQuery = useCallback(
    (raw) => {
      const code = normalizeBarcode(raw) || String(raw || "").trim();
      if (!code) return;
      const now = Date.now();
      // Scanner Enter + auto-submit can fire together — ignore duplicates.
      if (lastScanRef.current.code === code && now - lastScanRef.current.at < 900) return;
      lastScanRef.current = { code, at: now };

      const product = productService.findByArticle(raw) || productService.findByArticle(code);
      if (!product || product.status !== "active") {
        toast.error(`${t("pos.noMatch")} (${String(raw || "").trim() || code})`);
        setQuery("");
        return;
      }
      const rows = stockRows(product);
      if (rows.length > 1) {
        toast.message(t("quickSale.pickOnQuickSale"));
        setQuery("");
        return;
      }
      const pick = rows[0];
      const available = pick ? pick.stock : product.stock;
      if (available <= 0 && !settings.allowNegativeStock) {
        toast.error(t("pos.outOfStock"));
        setQuery("");
        return;
      }
      useCartStore.getState().addProduct(
        product,
        role,
        pick ? { color: pick.color, size: pick.size, stock: pick.stock } : undefined
      );
      const line = useCartStore.getState().items.find(
        (item) =>
          item.productId === product.id &&
          (!pick || variantKey(item.color, item.size) === variantKey(pick.color, pick.size))
      );
      setAddedId(product.id);
      clearTimeout(addedTimer.current);
      addedTimer.current = setTimeout(() => setAddedId(null), 1600);
      toast.success(`${t("pos.added")} · ${product.name}`);
      setQuery("");
      setScanning(true);
      requestAnimationFrame(() => {
        searchRef.current?.focus();
        const node = line
          ? ticketScrollRef.current?.querySelector(`[data-line="${line.id}"]`)
          : null;
        node?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    },
    [role, settings.allowNegativeStock, t]
  );

  useBarcodeBuffer(addByQuery, true);
  useScanAutoSubmit(query, addByQuery, { minLength: 6, idleMs: 160 });

  const [completing, setCompleting] = useState(false);
  const completingRef = useRef(false);

  const complete = useCallback(async () => {
    if (completingRef.current) return;
    const state = useCartStore.getState();
    const cartItems = state.items;
    const totalsNow = applyBillTotal(
      cartTotals(cartItems, state.orderDiscount, settings.taxPercent),
      state.billTotal,
      settings.taxPercent
    );
    if (!cartItems.length) {
      toast.error(t("pos.needItems"));
      return;
    }
    if (totalsNow.grandTotal <= 0) {
      const ok = window.confirm(`${t("pos.confirmZeroTotal")}\n${t("pos.confirmZeroTotalBody")}`);
      if (!ok) return;
    }
    if (!state.salesmanId) {
      toast.error(t("pos.needSalesman"));
      return;
    }
    const typedRaw = String(state.cashReceived ?? "").trim();
    const typedCash = Number(typedRaw);
    const cashReceived =
      state.paymentMethod === "cash"
        ? typedRaw !== "" && Number.isFinite(typedCash)
          ? typedCash
          : totalsNow.grandTotal
        : 0;
    completingRef.current = true;
    setCompleting(true);
    try {
      const sale = await salesService.complete({
        items: cartItems,
        orderDiscount: state.orderDiscount,
        paymentMethod: state.paymentMethod,
        cashReceived,
        salesmanId: state.salesmanId,
        taxPercent: settings.taxPercent,
        showOriginalPrice,
        billTotal: state.billTotal,
      });
      useCartStore.getState().clearCart();
      useCartStore.getState().setLastCompleted(sale.id);
      toast.success(`${t("pos.completed")} · ${sale.invoiceNumber}`);
      setLastReceiptSale(sale);
      setInvoiceSale(sale);
      // Auto-print 80mm slip (iframe fallback if pop-up blocked).
      printSaleReceipt({ sale, t });
    } catch (error) {
      if (error?.code === "sale_complete_in_flight") return;
      console.error("complete sale", error);
      toast.error(t("pos.completeFailed"));
    } finally {
      completingRef.current = false;
      setCompleting(false);
    }
  }, [settings.taxPercent, showOriginalPrice, t]);

  useEffect(() => {
    setScanning(true);
    const id = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "F2") {
        event.preventDefault();
        setScanning(true);
        searchRef.current?.focus();
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        complete();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [complete]);

  return (
    <div className="grid gap-4 lg:h-[calc(100dvh-7.25rem)] lg:grid-cols-[minmax(0,1fr)_minmax(380px,480px)] lg:overflow-hidden">
      <section className="flex min-h-0 flex-col">
        <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] flex-1">
            <Input
              ref={searchRef}
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("pos.searchPlaceholder")}
              autoComplete="off"
              inputMode="search"
              className="h-14 text-lg"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  // Use live DOM value — USB scanners type faster than React state updates.
                  const live = String(e.currentTarget.value || "").trim();
                  addByQuery(live || results[0]?.articleNumber);
                }
                if (e.key === "Escape") setQuery("");
              }}
            />
          </div>
          <Button
            variant={scanning ? "primary" : "secondary"}
            onClick={() => {
              setScanning(true);
              setQuery("");
              searchRef.current?.focus();
              toast.message(t("pos.scanning"));
            }}
          >
            <ScanLine className="h-4 w-4" />
            {t("pos.scan")}
          </Button>
        </div>
        <div className="mb-3 flex shrink-0 gap-2 overflow-auto pb-1">
          <button
            className={cn(
              "shrink-0 rounded-full border px-3 py-1 text-xs",
              categoryId === "all" ? "border-brand bg-brand text-on-brand" : "border-border"
            )}
            onClick={() => setCategoryId("all")}
          >
            {t("common.all")}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs",
                categoryId === c.id ? "border-brand bg-brand text-on-brand" : "border-border"
              )}
              onClick={() => setCategoryId(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-auto pr-1">
        <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 md:grid-cols-3 2xl:grid-cols-4">
          {results.map((p) => {
            const status = stockStatus(p);
            return (
              <article
                key={p.id}
                className="card-surface cursor-pointer overflow-hidden p-0 text-start hover:border-brand"
                onClick={() => addByQuery(p.articleNumber)}
              >
                <ProductThumb product={p} className="aspect-[4/5] max-h-52 w-full" sizes="280px" />
                <div className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold leading-tight">{p.name}</p>
                    <StockBadge
                      status={status}
                      labels={{ in: t("inventory.in"), low: t("inventory.low"), out: t("inventory.out") }}
                    />
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted">{p.articleNumber}</p>
                  <p className="mt-1 text-xs text-secondary">
                    {p.color} · {p.size}
                  </p>
                  <div className="mt-3 flex items-end justify-between gap-2">
                    <p
                      className={cn(
                        "font-display text-lg leading-none",
                        priceMarginClass(p.salePrice, p.costPrice, { canView: profitVisible })
                      )}
                    >
                      {formatMoney(p.salePrice, currency)}
                    </p>
                    <p className="text-xs text-muted">
                      {t("pos.stock")} {p.stock}
                    </p>
                  </div>
                  {costVisible ? (
                    <p className="mt-1 text-[11px] text-muted">
                      {t("pos.cost")} {formatMoney(p.costPrice, currency)}
                    </p>
                  ) : null}
                  <Button
                    size="sm"
                    className={cn(
                      "mt-3 h-8 w-full",
                      addedId === p.id && "bg-success text-white hover:bg-success"
                    )}
                    onClick={(event) => {
                      event.stopPropagation();
                      addByQuery(p.articleNumber);
                    }}
                  >
                    {addedId === p.id ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    {addedId === p.id ? t("pos.addedNow") : t("pos.add")}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
        {!results.length ? (
          <EmptyState className="mt-4" icon={ShoppingBag} title={t("pos.noMatch")} />
        ) : null}
        </div>
        <p className="mt-2 shrink-0 text-[11px] text-muted">{t("pos.shortcuts")}</p>
      </section>

      <aside className="card-surface flex h-[min(78dvh,920px)] min-h-0 flex-col overflow-hidden p-0 lg:h-full">
        <div
          ref={ticketScrollRef}
          className="ticket-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
        <div className="border-b border-border px-4 py-3">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="font-display tracking-wide">{t("pos.cart")}</p>
              <p className="text-xs text-muted">
                {t("pos.cashier")}: {user?.name}
              </p>
            </div>
            <Badge tone="brand">{totals.totalQuantity}</Badge>
          </div>
          <SalesmanPicker
            value={salesmanId}
            onChange={(id) => useCartStore.getState().setSalesmanId(id)}
          />
        </div>
        <div className="space-y-3 p-3">
          {!items.length ? (
            <EmptyState className="py-8" icon={ShoppingBag} title={t("pos.emptyCart")} />
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                data-line={item.id}
                className={cn(
                  "ticket-line rounded-[12px] p-3",
                  addedId === item.productId && "border-brand ring-2 ring-brand"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    {item.image ? (
                      <img src={item.image} alt="" className="h-12 w-10 rounded-[8px] object-cover" />
                    ) : null}
                    <div>
                    <p className="text-sm font-semibold">{item.name}</p>
                    <p className="font-mono text-[11px] text-muted">{item.articleNumber}</p>
                    <p className="text-[11px] text-secondary">
                      {item.color} · {item.size}
                    </p>
                    </div>
                  </div>
                  <button
                    className="text-error"
                    onClick={() => useCartStore.getState().removeItem(item.id)}
                    aria-label={t("pos.remove")}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 max-[360px]:grid-cols-1">
                  <div>
                    <p className="text-[10px] uppercase text-muted">{t("pos.sellingPrice")}</p>
                    <Input
                      type="number"
                      data-no-scan="true"
                      value={item.unitPrice}
                      disabled={!canEditPrice(role)}
                      onChange={(e) =>
                        useCartStore.getState().setUnitPrice(item.id, e.target.value)
                      }
                      className="h-8"
                    />
                    {item.originalPrice != null && item.originalPrice !== item.unitPrice ? (
                      <p className="mt-1 text-[10px] text-muted line-through">
                        {t("pos.originalPrice")} {formatMoney(item.originalPrice, currency)}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-muted">{t("pos.qty")}</p>
                    <Input
                      type="number"
                      min={1}
                      data-no-scan="true"
                      value={item.quantity}
                      onChange={(e) =>
                        useCartStore.getState().setQuantity(item.id, e.target.value)
                      }
                      className="h-8"
                    />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-muted">{t("pos.discount")} %</p>
                    <Input
                      type="number"
                      min={0}
                      data-no-scan="true"
                      max={maxDiscountPercent(role)}
                      disabled={!canApplyDiscount(role)}
                      value={item.discount.type === "percent" ? item.discount.value : 0}
                      onChange={(e) =>
                        useCartStore.getState().setLineDiscount(
                          item.id,
                          { type: "percent", value: Number(e.target.value) || 0 },
                          role
                        )
                      }
                      className="h-8"
                    />
                  </div>
                </div>
                <div className="mt-2 flex justify-between text-xs">
                  <span className="text-muted">
                    {t("pos.subtotal")} {formatMoney(itemSubtotal(item.unitPrice, item.quantity), currency)}
                  </span>
                  <span className="font-semibold">
                    {formatMoney(itemFinalAmount(item.unitPrice, item.quantity, item.discount), currency)}
                  </span>
                </div>
                {profitVisible ? (
                  <p
                    className={cn(
                      "mt-1 text-[11px]",
                      profitToneClass(
                        itemProfit(item.unitPrice, item.costPrice, item.quantity, item.discount)
                      )
                    )}
                  >
                    {t("pos.profit")}{" "}
                    {formatMoney(
                      itemProfit(item.unitPrice, item.costPrice, item.quantity, item.discount),
                      currency
                    )}
                  </p>
                ) : null}
              </div>
            ))
          )}
          <div className="space-y-2 border-t border-border pt-3">
            {canApplyDiscount(role) ? (
              <div>
                <p className="mb-1 text-[11px] uppercase text-muted">
                  {t("pos.orderDiscount")} %
                </p>
                <Input
                  type="number"
                  min={0}
                  data-no-scan="true"
                  max={maxDiscountPercent(role)}
                  value={orderDiscount.type === "percent" ? orderDiscount.value : 0}
                  onChange={(e) =>
                    useCartStore.getState().setOrderDiscount({
                      type: "percent",
                      value: Math.min(maxDiscountPercent(role), Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
            ) : null}
            <div className="space-y-0.5 text-sm">
              <div className="flex justify-between">
                <span className="text-secondary">{t("pos.subtotal")}</span>
                <span>{formatMoney(totals.itemsSubtotal, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">{t("pos.discount")}</span>
                <span>-{formatMoney(totals.totalDiscount, currency)}</span>
              </div>
              {totals.tax > 0 ? (
                <div className="flex justify-between">
                  <span className="text-secondary">{t("pos.tax")}</span>
                  <span>{formatMoney(totals.tax, currency)}</span>
                </div>
              ) : null}
              <div className="flex justify-between font-display text-xl">
                <span>{t("pos.grandTotal")}</span>
                <span>{formatMoney(totals.grandTotal, currency)}</span>
              </div>
              {profitVisible ? (
                <div
                  className={cn(
                    "flex justify-between",
                    profitToneClass(ticketProfit - totals.orderDiscountAmount)
                  )}
                >
                  <span>{t("pos.profit")}</span>
                  <span>{formatMoney(ticketProfit - totals.orderDiscountAmount, currency)}</span>
                </div>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {["cash", "card", "jazzcash", "easypaisa"].map((method) => (
                <button
                  key={method}
                  className={cn(
                    "rounded-lg border px-2 py-2 text-xs",
                    paymentMethod === method ? "border-brand bg-brand text-on-brand" : "border-border"
                  )}
                  onClick={() => useCartStore.getState().setPaymentMethod(method)}
                >
                  {t(`pos.${method}`)}
                </button>
              ))}
            </div>
            {paymentMethod === "cash" ? (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="mb-1 text-[11px] uppercase text-muted">{t("pos.cashReceived")}</p>
                  <Input
                    type="number"
                    data-no-scan="true"
                    value={cashReceived}
                    onChange={(e) => useCartStore.getState().setCashReceived(e.target.value)}
                  />
                </div>
                <div>
                  <p className="mb-1 text-[11px] uppercase text-muted">{t("pos.change")}</p>
                  <div className="flex h-10 items-center rounded-[10px] border border-border px-3 text-sm font-semibold">
                    {formatMoney(change, currency)}
                  </div>
                </div>
              </div>
            ) : null}
            {held.length ? (
              <div className="rounded-lg bg-surface-2 p-2">
                <p className="mb-1 text-[11px] uppercase text-muted">{t("pos.held")}</p>
                {held.map((ticket) => (
                  <button
                    key={ticket.id}
                    className="mb-1 flex w-full justify-between text-xs"
                    onClick={() => useCartStore.getState().restoreHeld(ticket.id)}
                  >
                    <span>{ticket.items.length} items</span>
                    <span className="text-brand">{t("pos.restore")}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        </div>
        <div className="shrink-0 border-t border-border bg-card">
          <div className="space-y-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] leading-tight text-secondary">{t("pos.showOriginalPrice")}</p>
              <div className="flex shrink-0 rounded-lg border border-border p-0.5">
                <button
                  type="button"
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px]",
                    !showOriginalPrice ? "bg-brand text-on-brand" : "text-muted"
                  )}
                  onClick={() => setShowOriginalPrice(false)}
                >
                  {t("common.no")}
                </button>
                <button
                  type="button"
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px]",
                    showOriginalPrice ? "bg-brand text-on-brand" : "text-muted"
                  )}
                  onClick={() => setShowOriginalPrice(true)}
                >
                  {t("common.yes")}
                </button>
              </div>
            </div>
            <Button className="h-11 w-full" onClick={complete} disabled={completing || !items.length}>
              {completing ? t("pos.completing") : t("pos.complete")}
            </Button>
            <div className="grid grid-cols-3 gap-2">
              <Button
                size="sm"
                variant="outline"
                className="px-2"
                onClick={() => {
                  const sale = invoiceSale || lastReceiptSale;
                  if (!sale) return;
                  printSaleReceipt({ sale, t });
                }}
                disabled={!invoiceSale && !lastReceiptSale}
              >
                <Printer className="h-4 w-4" />
                {t("common.print")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="px-2"
                onClick={() => {
                  useCartStore.getState().holdCurrent();
                  toast.message(t("pos.holdSale"));
                }}
              >
                <Pause className="h-4 w-4" />
                {t("common.hold")}
              </Button>
              <Button size="sm" variant="outline" className="px-2" onClick={() => setClearOpen(true)}>
                <Ban className="h-4 w-4" />
                {t("common.clear")}
              </Button>
            </div>
          </div>
        </div>
      </aside>

      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title={t("pos.confirmClear")}
        body={t("pos.confirmClearBody")}
        confirmLabel={t("pos.clearCart")}
        danger
        onConfirm={() => useCartStore.getState().clearCart()}
      />

      <Modal
        wide
        open={Boolean(invoiceSale)}
        onOpenChange={(open) => !open && setInvoiceSale(null)}
        title={t("pos.invoice")}
      >
        {invoiceSale ? (
          <InvoicePreview
            sale={invoiceSale}
            onPrint={() => printSaleReceipt({ sale: invoiceSale, t })}
          />
        ) : null}
      </Modal>
    </div>
  );
}
