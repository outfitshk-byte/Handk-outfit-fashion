"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { BrandLogo } from "@/components/brand/logo";
import { InvoicePreview } from "@/features/pos/invoice-preview";
import { printSaleReceipt } from "@/lib/print-invoice";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { productService } from "@/services/product.service";
import { salesService } from "@/services/sales.service";
import { userService } from "@/services/user.service";
import { applyBillTotal, cartTotals, changeDue, itemFinalAmount } from "@/lib/calculations";
import { formatMoney } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { findStock, groupedStock, splitLabels, stockRows, totalStock, variantKey } from "@/lib/variants";
import { colorImage } from "@/lib/product-media";
import { normalizeBarcode } from "@/lib/barcode";
import { useBarcodeBuffer, useScanAutoSubmit } from "@/hooks/use-barcode";

export function QuickSaleScreen() {
  const { t } = useI18n();
  const role = useAuthStore((s) => s.user?.role);
  const user = useAuthStore((s) => s.user);
  const users = useDataStore((s) => s.users);
  const settings = useSettingsStore((s) => s.settings);
  const items = useCartStore((s) => s.items);
  const salesmanId = useCartStore((s) => s.salesmanId);
  const paymentMethod = useCartStore((s) => s.paymentMethod);
  const cashReceived = useCartStore((s) => s.cashReceived);
  const billTotal = useCartStore((s) => s.billTotal);
  const orderDiscount = useCartStore((s) => s.orderDiscount);
  const codeRef = useRef(null);
  const articleRef = useRef(null);
  const qtyRef = useRef(null);
  const priceRef = useRef(null);
  const [step, setStep] = useState("salesman");
  const [code, setCode] = useState("");
  const [article, setArticle] = useState("");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  const [selectedColors, setSelectedColors] = useState([]);
  const [selectedSizes, setSelectedSizes] = useState([]);
  const selectedColorsRef = useRef(selectedColors);
  const selectedSizesRef = useRef(selectedSizes);
  selectedColorsRef.current = selectedColors;
  selectedSizesRef.current = selectedSizes;
  const [pending, setPending] = useState(null);
  const [showOriginalPrice, setShowOriginalPrice] = useState(false);
  const [invoiceSale, setInvoiceSale] = useState(null);
  /** Kept after modal close so Print can reprint the last slip. */
  const [lastReceiptSale, setLastReceiptSale] = useState(null);
  const [clearOpen, setClearOpen] = useState(false);

  const salesmen = useMemo(() => {
    void users;
    return userService.salesmen();
  }, [users]);
  const salesman = salesmen.find((person) => person.id === salesmanId) ?? null;
  const matched = userService.findByCode(code);

  const totals = useMemo(
    () => cartTotals(items, orderDiscount, settings.taxPercent),
    [items, orderDiscount, settings.taxPercent]
  );
  const priced = useMemo(
    () => applyBillTotal(totals, billTotal, settings.taxPercent),
    [totals, billTotal, settings.taxPercent]
  );
  const change = changeDue(priced.grandTotal, cashReceived);
  const currency = settings.currency;

  useEffect(() => {
    const field =
      step === "salesman"
        ? codeRef
        : step === "article"
          ? articleRef
          : step === "price"
            ? priceRef
            : step === "details"
              ? qtyRef
              : null;
    const node = field?.current;
    node?.focus();
    if (step === "details" || step === "price") node?.select();
  }, [step]);

  const confirmSalesman = () => {
    const person = userService.findByCode(code);
    if (!person) {
      toast.error(t("pos.unknownSalesmanCode"));
      return;
    }
    useCartStore.getState().setSalesmanId(person.id);
    setStep("article");
  };

  const resetSelection = (product) => {
    const colors = product ? splitLabels(product.color, product.colors) : [];
    const sizes = product ? splitLabels(product.size, product.sizes) : [];
    setSelectedColors(colors.length === 1 ? [colors[0]] : []);
    setSelectedSizes(sizes.length === 1 ? [sizes[0]] : []);
  };

  const confirmArticle = useCallback(() => {
    const raw = articleRef.current?.value ?? article;
    const product = productService.findByArticle(raw);
    if (!product || product.status !== "active") {
      toast.error(`${t("pos.noMatch")} (${String(raw || "").trim() || "—"})`);
      return;
    }
    setArticle(normalizeBarcode(raw) || String(raw || "").trim());
    setPending(product);
    resetSelection(product);
    setPrice("");
    setQty("1");
    setStep("details");
    toast.success(`${t("pos.addedNow")} · ${product.name}`);
  }, [article, t]);

  const handleArticleScan = useCallback(
    (raw) => {
      if (step !== "article") return;
      const code = String(raw || "").trim();
      if (!code) return;
      setArticle(code);
      // Defer so input value is current for confirmArticle / DOM read.
      requestAnimationFrame(() => {
        const product = productService.findByArticle(code);
        if (!product || product.status !== "active") {
          toast.error(`${t("pos.noMatch")} (${code})`);
          return;
        }
        setPending(product);
        resetSelection(product);
        setPrice("");
        setQty("1");
        setStep("details");
        toast.success(`${t("pos.addedNow")} · ${product.name}`);
      });
    },
    [step, t]
  );

  useBarcodeBuffer(
    (code) => {
      if (step === "article") {
        handleArticleScan(code);
        return;
      }
      toast.error(t("pos.scanBlockedOnPrice"));
    },
    step !== "salesman"
  );
  useScanAutoSubmit(article, handleArticleScan, { minLength: 6, idleMs: 160 });

  const pendingRows = pending ? stockRows(pending) : [];
  const pendingColors = pending ? splitLabels(pending.color, pending.colors) : [];
  const pendingSizes = pending ? splitLabels(pending.size, pending.sizes) : [];
  const colorCounts = groupedStock(pendingRows, "color");
  const sizeCounts = groupedStock(pendingRows, "size");
  const articleTotal = pendingRows.length ? totalStock(pendingRows) : pending?.stock ?? 0;
  const qtyCount = Math.max(1, Math.floor(Number(qty) || 1));
  const activeColors = selectedColors.length ? selectedColors : pendingColors.length ? [] : [""];
  const activeSizes = selectedSizes.length ? selectedSizes : pendingSizes.length ? [] : [""];
  const variantLines =
    activeColors.length && activeSizes.length
      ? activeColors.flatMap((color) => activeSizes.map((size) => ({ color, size, quantity: qtyCount })))
      : [];
  const totalUnits = variantLines.reduce((sum, line) => sum + line.quantity, 0);
  const previewColor = selectedColors[0] || "";

  const cartQtyFor = (color, size) =>
    items.find(
      (item) =>
        item.productId === pending?.id &&
        variantKey(item.color, item.size) === variantKey(color, size)
    )?.quantity || 0;

  const availableFor = (color, size) => {
    if (!pendingRows.length) return articleTotal;
    const cell = findStock(pendingRows, color, size);
    return cell ? cell.stock : 0;
  };

  const remainingFor = (color, size) => availableFor(color, size) - cartQtyFor(color, size);

  const acceptDetails = () => {
    if (!pending) return;
    const count = Math.max(1, Math.floor(Number(qty) || 1));
    setQty(String(count));
    const pickedColors = selectedColorsRef.current;
    const pickedSizes = selectedSizesRef.current;
    if (pendingColors.length && !pickedColors.length) {
      toast.error(t("quickSale.needColor"));
      return;
    }
    if (pendingSizes.length && !pickedSizes.length) {
      toast.error(t("quickSale.needSize"));
      return;
    }
    const colors = pickedColors.length ? pickedColors : [""];
    const sizes = pickedSizes.length ? pickedSizes : [""];
    const lines = colors.flatMap((color) => sizes.map((size) => ({ color, size, quantity: count })));
    for (const line of lines) {
      if (remainingFor(line.color, line.size) < line.quantity && !settings.allowNegativeStock) {
        toast.error(
          `${t("pos.outOfStock")}: ${(line.color || "—") + " · " + (line.size || "—")}`
        );
        return;
      }
    }
    setPrice(String(pending.salePrice ?? ""));
    setStep("price");
  };

  const toggleColor = (color) => {
    setSelectedColors((current) =>
      current.some((item) => variantKey(item, "") === variantKey(color, ""))
        ? current.filter((item) => variantKey(item, "") !== variantKey(color, ""))
        : [...current, color]
    );
    queueMicrotask(() => qtyRef.current?.focus());
  };

  const toggleSize = (size) => {
    setSelectedSizes((current) =>
      current.some((item) => variantKey("", item) === variantKey("", size))
        ? current.filter((item) => variantKey("", item) !== variantKey("", size))
        : [...current, size]
    );
    queueMicrotask(() => qtyRef.current?.focus());
  };

  const confirmPrice = () => {
    if (!pending) return;
    if (pendingColors.length && !selectedColors.length) {
      toast.error(t("quickSale.needColor"));
      setStep("details");
      return;
    }
    if (pendingSizes.length && !selectedSizes.length) {
      toast.error(t("quickSale.needSize"));
      setStep("details");
      return;
    }
    const typedPrice = Number(price);
    const unitPrice =
      String(price).trim() !== "" && Number.isFinite(typedPrice) ? Math.max(0, typedPrice) : pending.salePrice;
    const colors = selectedColors.length ? selectedColors : [""];
    const sizes = selectedSizes.length ? selectedSizes : [""];
    const groups = colors.flatMap((color) =>
      sizes.map((size) => ({ color, size, quantity: qtyCount }))
    );
    for (const group of groups) {
      if (remainingFor(group.color, group.size) < group.quantity && !settings.allowNegativeStock) {
        toast.error(t("pos.outOfStock"));
        return;
      }
    }
    const store = useCartStore.getState();
    for (const group of groups) {
      const before = store.items.find(
        (item) =>
          item.productId === pending.id &&
          variantKey(item.color, item.size) === variantKey(group.color, group.size)
      );
      store.addProduct(pending, role, {
        color: group.color,
        size: group.size,
        stock: availableFor(group.color, group.size),
        image: colorImage(pending, group.color),
      });
      const line = useCartStore.getState().items.find(
        (item) =>
          item.productId === pending.id &&
          variantKey(item.color, item.size) === variantKey(group.color, group.size)
      );
      if (line) {
        store.setQuantity(line.id, (before?.quantity || 0) + group.quantity);
        store.setUnitPrice(line.id, unitPrice);
      }
    }
    toast.success(`${t("quickSale.added")} · ${pending.name}`);
    setArticle("");
    setPending(null);
    setSelectedColors([]);
    setSelectedSizes([]);
    setPrice("");
    setQty("1");
    setStep("article");
  };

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
      setStep("salesman");
      return;
    }
    const typedRaw = String(state.cashReceived ?? "").trim();
    const typedCash = Number(typedRaw);
    const received =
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
        cashReceived: received,
        salesmanId: state.salesmanId,
        taxPercent: settings.taxPercent,
        showOriginalPrice,
        billTotal: state.billTotal,
      });
      useCartStore.getState().clearCart();
      useCartStore.getState().setLastCompleted(sale.id);
      setCode("");
      setArticle("");
      setPending(null);
      setStep("salesman");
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

  return (
    <div className="grid gap-4 lg:h-[calc(100dvh-6.75rem)] lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)] lg:overflow-hidden">
      <section className="card-surface flex min-h-[420px] flex-col justify-center p-6 sm:p-10">
        <div className="flex w-full justify-center">
          <BrandLogo
            width={480}
            className="w-full max-w-[280px] sm:max-w-[360px]"
            imageClassName="max-h-none"
          />
        </div>

        {step === "salesman" ? (
          <form
            className="mt-8 max-w-xl"
            onSubmit={(event) => {
              event.preventDefault();
              confirmSalesman();
            }}
          >
            <label className="mb-2 block text-sm text-secondary" htmlFor="quick-salesman">
              {t("quickSale.salesmanCode")}
            </label>
            <Input
              id="quick-salesman"
              ref={codeRef}
              value={code}
              inputMode="numeric"
              autoComplete="off"
              data-no-scan="true"
              placeholder="11"
              className="h-14 text-lg"
              onChange={(event) => setCode(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                confirmSalesman();
              }}
            />
            {matched ? (
              <p className="mt-3 text-lg font-semibold text-success">
                {matched.code} — {matched.name}
              </p>
            ) : code.trim() ? (
              <p className="mt-3 text-sm text-error">{t("pos.unknownSalesmanCode")}</p>
            ) : null}
          </form>
        ) : (
          <div className="mt-8 max-w-xl">
            <div className="mb-6 flex items-center justify-between gap-3 rounded-[12px] border border-border px-4 py-3">
              <p className="text-sm">
                <span className="text-muted">{t("pos.salesman")}: </span>
                <span className="font-semibold text-success">
                  {salesman ? `${salesman.code} — ${salesman.name}` : "—"}
                </span>
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setStep("salesman");
                  setPending(null);
                  setSelectedColors([]);
                  setSelectedSizes([]);
                }}
              >
                {t("quickSale.changeSalesman")}
              </Button>
            </div>

            {step === "article" ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  confirmArticle();
                }}
              >
                <label className="mb-2 block text-sm text-secondary" htmlFor="quick-article">
                  {t("quickSale.article")}
                </label>
                <Input
                  id="quick-article"
                  ref={articleRef}
                  value={article}
                  autoComplete="off"
                  placeholder={t("quickSale.articlePlaceholder")}
                  className="h-14 font-mono text-lg"
                  onChange={(event) => setArticle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    const live = String(event.currentTarget.value || "").trim();
                    if (live) setArticle(live);
                    handleArticleScan(live || article);
                  }}
                />
                <p className="mt-3 text-sm text-muted">{t("quickSale.articleHint")}</p>
              </form>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (step === "price") confirmPrice();
                  else acceptDetails();
                }}
              >
                {pending ? (
                  <div className="mb-4">
                    <p className="text-xl font-semibold">{pending.name}</p>
                    <p className="mt-1 font-mono text-sm text-muted">{pending.articleNumber}</p>
                    <p className="mt-2 text-sm text-secondary">
                      {t("quickSale.articleStock")}:{" "}
                      <span className="font-semibold text-foreground">{articleTotal}</span>
                    </p>
                  </div>
                ) : null}

                {step === "details" && pending ? (
                  <div>
                    {previewColor && colorImage(pending, previewColor) ? (
                      <div className="mb-4 flex items-center gap-3">
                        <img
                          src={colorImage(pending, previewColor)}
                          alt={previewColor}
                          className="h-20 w-16 rounded-[10px] border border-border object-cover"
                        />
                        <p className="text-sm font-semibold">{previewColor}</p>
                      </div>
                    ) : null}

                    {pendingColors.length ? (
                      <>
                        <p className="mb-2 text-base text-secondary">{t("quickSale.pickColor")}</p>
                        <div className="mb-4 flex flex-wrap gap-2">
                          {pendingColors.map((color) => {
                            const count = colorCounts.find((item) => item.label === color)?.stock;
                            const selected = selectedColors.some(
                              (item) => variantKey(item, "") === variantKey(color, "")
                            );
                            const photo = colorImage(pending, color);
                            const left =
                              pendingRows.length > 0
                                ? Math.max(
                                    0,
                                    (count ?? 0) -
                                      items
                                        .filter(
                                          (item) =>
                                            item.productId === pending.id &&
                                            variantKey(item.color, "") === variantKey(color, "")
                                        )
                                        .reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
                                  )
                                : articleTotal;
                            const blocked = pendingRows.length > 0 && left <= 0 && !settings.allowNegativeStock;
                            return (
                              <button
                                key={color}
                                type="button"
                                disabled={blocked}
                                className={cn(
                                  "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
                                  selected ? "border-brand bg-brand text-on-brand" : "border-border",
                                  blocked && "cursor-not-allowed opacity-40"
                                )}
                                onClick={() => toggleColor(color)}
                              >
                                {photo ? (
                                  <img src={photo} alt="" className="h-6 w-6 rounded-full object-cover" />
                                ) : null}
                                {color}
                                {count !== undefined ? ` · ${left}` : ""}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : null}

                    {pendingSizes.length ? (
                      <>
                        <p className="mb-2 text-base text-secondary">{t("quickSale.pickSize")}</p>
                        <div className="mb-4 flex flex-wrap gap-2">
                          {pendingSizes.map((size) => {
                            const count = sizeCounts.find((item) => item.label === size)?.stock;
                            const selected = selectedSizes.some(
                              (item) => variantKey("", item) === variantKey("", size)
                            );
                            const blocked =
                              pendingRows.length > 0 &&
                              (count ?? 0) <= 0 &&
                              !settings.allowNegativeStock;
                            return (
                              <button
                                key={size}
                                type="button"
                                disabled={blocked}
                                className={cn(
                                  "rounded-[10px] border px-3 py-2 text-sm font-medium",
                                  selected ? "border-brand bg-brand text-on-brand" : "border-border",
                                  blocked && "cursor-not-allowed opacity-40"
                                )}
                                onClick={() => toggleSize(size)}
                              >
                                {size}
                                {count !== undefined ? ` · ${count}` : ""}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : null}

                    <label className="mb-2 block text-sm font-semibold text-secondary" htmlFor="quick-qty">
                      {t("quickSale.qty")}
                    </label>
                    <Input
                      id="quick-qty"
                      ref={qtyRef}
                      type="number"
                      min={1}
                      data-no-scan="true"
                      value={qty}
                      className="h-14 text-lg"
                      onChange={(event) => setQty(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.preventDefault();
                        acceptDetails();
                      }}
                    />
                    {variantLines.length ? (
                      <div className="mt-3 space-y-1 rounded-[10px] border border-border px-3 py-2">
                        <p className="text-xs text-muted">{t("quickSale.willAdd")}</p>
                        {variantLines.map((line) => (
                          <p key={`${line.color}-${line.size}`} className="text-sm font-medium">
                            {(line.color || "—") + " · " + (line.size || "—")} × {line.quantity}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-muted">{t("quickSale.needVariant")}</p>
                    )}
                    <p className="mt-2 text-sm text-muted">{t("quickSale.qtyHint")}</p>
                    <Button type="submit" className="mt-4 w-full" size="lg" disabled={!variantLines.length}>
                      {t("quickSale.nextPrice")}
                    </Button>
                  </div>
                ) : null}

                {step === "price" ? (
                  <>
                    {variantLines.length ? (
                      <div className="mb-4 space-y-1 rounded-[10px] border border-border px-3 py-2">
                        {variantLines.map((line) => (
                          <p key={`${line.color}-${line.size}`} className="text-sm text-secondary">
                            {(line.color || "—") + " · " + (line.size || "—")} × {line.quantity}
                          </p>
                        ))}
                      </div>
                    ) : null}
                    <label className="mb-2 block text-sm font-semibold text-secondary" htmlFor="quick-price">
                      {t("quickSale.salePrice")}
                    </label>
                    <Input
                      id="quick-price"
                      ref={priceRef}
                      type="number"
                      min={0}
                      data-no-scan="true"
                      value={price}
                      className="h-14 text-lg"
                      onChange={(event) => setPrice(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.preventDefault();
                        confirmPrice();
                      }}
                    />
                    <p className="mt-3 text-lg font-semibold">
                      {t("quickSale.charged")}:{" "}
                      {formatMoney(
                        (String(price).trim() !== "" && Number.isFinite(Number(price))
                          ? Math.max(0, Number(price))
                          : Number(pending?.salePrice) || 0) * totalUnits,
                        currency
                      )}
                    </p>
                    <p className="mt-2 text-sm text-muted">{t("quickSale.salePriceHint")}</p>
                    <Button type="submit" className="mt-4 w-full" size="lg">
                      {t("quickSale.addProduct")}
                    </Button>
                  </>
                ) : null}

                <div className="mt-4">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPending(null);
                      setSelectedColors([]);
                      setSelectedSizes([]);
                      setPrice("");
                      setQty("1");
                      setStep("article");
                    }}
                  >
                    {t("quickSale.changeArticle")}
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>

      <aside className="card-surface flex h-[min(78dvh,920px)] min-h-0 flex-col overflow-hidden p-0 lg:h-full">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <p className="font-display tracking-wide">{t("pos.cart")}</p>
            <p className="text-xs text-muted">
              {t("pos.cashier")}: {user?.name}
            </p>
          </div>
          <Badge tone="brand">{totals.totalQuantity}</Badge>
        </div>
        <div className="ticket-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {!items.length ? (
            <p className="py-8 text-center text-sm text-muted">{t("quickSale.empty")}</p>
          ) : (
            items.map((item) => (
              <div key={item.id} className="ticket-line rounded-[12px] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    {item.image ? (
                      <img src={item.image} alt="" className="h-12 w-10 rounded-[8px] object-cover" />
                    ) : null}
                    <div>
                    <p className="text-sm font-semibold">{item.name}</p>
                    <p className="font-mono text-[11px] text-muted">{item.articleNumber}</p>
                    <p className="text-[11px] text-secondary">
                      {item.color} · {item.size} · {t("pos.qty")} {item.quantity} · {formatMoney(item.unitPrice, currency)}
                    </p>
                    </div>
                  </div>
                  <button
                    className="text-error"
                    aria-label={t("pos.remove")}
                    onClick={() => useCartStore.getState().removeItem(item.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-2 text-end text-sm font-semibold">
                  {formatMoney(itemFinalAmount(item.unitPrice, item.quantity, item.discount), currency)}
                </p>
              </div>
            ))
          )}
          <div className="space-y-2 border-t border-border pt-3 text-sm">
            <div className="flex justify-between font-display text-xl">
              <span>{t("pos.grandTotal")}</span>
              <span>{formatMoney(priced.grandTotal, currency)}</span>
            </div>
            <div>
              <p className="mb-1 text-[11px] uppercase text-muted">{t("quickSale.changeTotal")}</p>
              <Input
                type="number"
                min={0}
                data-no-scan="true"
                value={billTotal ?? ""}
                placeholder={String(totals.grandTotal || 0)}
                onChange={(event) => useCartStore.getState().setBillTotal(event.target.value)}
              />
              <p className="mt-1 text-[11px] text-muted">
                {String(billTotal ?? "").trim()
                  ? `${t("quickSale.itemsTotal")}: ${formatMoney(totals.grandTotal, currency)}. `
                  : ""}
                {t("quickSale.changeTotalHint")}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {["cash", "card", "jazzcash", "easypaisa"].map((method) => (
                <button
                  key={method}
                  type="button"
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
                    onChange={(event) => useCartStore.getState().setCashReceived(event.target.value)}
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
          </div>
        </div>
        <div className="shrink-0 space-y-2 border-t border-border bg-card p-3">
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
          <Button size="lg" className="w-full" onClick={complete} disabled={completing || !items.length}>
            {completing ? t("pos.completing") : t("pos.complete")}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="md"
              variant="outline"
              disabled={!invoiceSale && !lastReceiptSale}
              onClick={() => {
                const sale = invoiceSale || lastReceiptSale;
                if (!sale) return;
                printSaleReceipt({ sale, t });
              }}
            >
              <Printer className="h-4 w-4" />
              {t("common.print")}
            </Button>
            <Button size="md" variant="outline" onClick={() => setClearOpen(true)}>
              {t("common.clear")}
            </Button>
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
        onConfirm={() => {
          useCartStore.getState().clearCart();
          setCode("");
          setArticle("");
          setPending(null);
          setStep("salesman");
        }}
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
