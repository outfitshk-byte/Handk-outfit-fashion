"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, Eye, Printer, Trash2, Undo2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { TableWrap, THead, Th, Td } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { Pagination, paginate } from "@/components/ui/pagination";
import { InvoicePreview } from "@/features/pos/invoice-preview";
import { printSaleReceipt } from "@/lib/print-invoice";
import { ReturnModal } from "@/features/sales/return-modal";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { salesService } from "@/services/sales.service";
import { userService } from "@/services/user.service";
import { canDeleteSale, canProcessReturn, canViewProfit } from "@/lib/permissions";
import { formatMoney } from "@/lib/currency";
import { profitToneClass } from "@/lib/profit-color";
import { formatDate, formatTime } from "@/lib/format";
import { ROUTES } from "@/constants/routes";
import { FEATURE_FLAGS } from "@/constants/feature-flags";
import { canReturnSale } from "@/lib/sales";
import { useRouter } from "next/navigation";
import { useReceiptDownload } from "@/hooks/use-receipt-download";
import { useBarcodeBuffer, useScanAutoSubmit } from "@/hooks/use-barcode";
import { cn } from "@/lib/utils";

function duplicateSale(sale, router) {
  sale.items.forEach((item) => {
    const product = useDataStore.getState().products.find((p) => p.id === item.productId);
    if (product) {
      useCartStore.getState().addProduct(product, undefined, {
        color: item.color,
        size: item.size,
        image: item.image,
        stock: product.stock,
      });
    }
  });
  useCartStore.getState().setSalesmanId(sale.salesmanId || "");
  router.push(ROUTES.pos);
}

export function SalesScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const role = useAuthStore((s) => s.user?.role);
  const salesTick = useDataStore((s) => s.sales);
  const currency = useSettingsStore((s) => s.settings.currency);
  const [query, setQuery] = useState("");
  const [cashierId, setCashierId] = useState("all");
  const [salesmanId, setSalesmanId] = useState("all");
  const [paymentMethod, setPaymentMethod] = useState("all");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useState(null);
  const [returning, setReturning] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { busy, downloadPdf } = useReceiptDownload();
  const showProfit = canViewProfit(role);
  const allowReturn = FEATURE_FLAGS.returns && canProcessReturn(role);
  const allowDelete = canDeleteSale(role);
  const cashiers = userService.cashiers();
  const salesmen = userService.salesmen();

  const rows = useMemo(
    () => {
      void salesTick;
      return salesService.list({ query, cashierId, salesmanId, paymentMethod, status, from: from || undefined, to: to || undefined });
    },
    [query, cashierId, salesmanId, paymentMethod, status, from, to, salesTick]
  );
  const table = paginate(rows, page, 10);
  const openedFromQuery = useRef(false);

  const openScannedInvoice = useCallback(
    (code) => {
      const sale = salesService.findByInvoice(code);
      if (!sale) {
        toast.error(`${t("sales.invoiceNotFound")} (${String(code || "").trim() || "—"})`);
        return;
      }
      setQuery(sale.invoiceNumber || String(code || "").trim());
      setPage(1);
      if (allowReturn && canReturnSale(sale)) {
        setReturning(sale);
        setView(null);
        toast.success(`${t("sales.scanOpenedReturn")} · ${sale.invoiceNumber}`);
        return;
      }
      setReturning(null);
      setView(sale);
      toast.success(`${t("sales.scanOpenedView")} · ${sale.invoiceNumber}`);
    },
    [allowReturn, t]
  );

  useBarcodeBuffer(openScannedInvoice, true);
  useScanAutoSubmit(query, openScannedInvoice, { minLength: 5, idleMs: 110 });

  useEffect(() => {
    if (openedFromQuery.current) return;
    const params = new URLSearchParams(window.location.search);
    const saleId = params.get("sale");
    const invoice = params.get("invoice");
    const wantReturn = params.get("return") === "1";
    if (!saleId && !invoice) return;
    const match = rows.find((s) => s.id === saleId || s.invoiceNumber === invoice);
    if (match) {
      if (wantReturn && allowReturn && canReturnSale(match)) setReturning(match);
      else setView(match);
      openedFromQuery.current = true;
    }
  }, [rows, allowReturn]);

  return (
    <div>
      <PageHeader title={t("sales.title")} subtitle={t("sales.subtitle")} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          placeholder={t("sales.scanSearch")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            openScannedInvoice(query);
          }}
        />
        <Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} />
        <Select className="w-44" value={cashierId} onChange={(e) => { setCashierId(e.target.value); setPage(1); }}>
          <option value="all">{t("sales.cashier")}</option>
          {cashiers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
        <Select className="w-44" value={salesmanId} onChange={(e) => { setSalesmanId(e.target.value); setPage(1); }}>
          <option value="all">{t("sales.salesman")}</option>
          {salesmen.map((u) => (
            <option key={u.id} value={u.id}>
              {u.code ? `${u.code} — ${u.name}` : u.name}
            </option>
          ))}
        </Select>
        <Select className="w-40" value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value); setPage(1); }}>
          <option value="all">{t("sales.payment")}</option>
          {["cash", "card", "jazzcash", "easypaisa"].map((m) => <option key={m} value={m}>{t(`pos.${m}`)}</option>)}
        </Select>
        <Select className="w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="all">{t("sales.status")}</option>
          <option value="completed">{t("sales.completed")}</option>
          <option value="partially_returned">{t("sales.partially_returned")}</option>
          <option value="returned">{t("sales.returned")}</option>
          <option value="voided">{t("sales.voided")}</option>
        </Select>
      </div>
      <TableWrap tableClassName="min-w-[1280px]">
        <THead>
          <tr>
            <Th>{t("sales.invoice")}</Th>
            <Th>{t("sales.date")}</Th>
            <Th>{t("sales.time")}</Th>
            <Th>{t("sales.cashier")}</Th>
            <Th>{t("sales.salesman")}</Th>
            <Th>{t("sales.items")}</Th>
            <Th>{t("sales.originalPrice")}</Th>
            <Th>{t("sales.sellingPrice")}</Th>
            <Th>{t("sales.discount")}</Th>
            <Th>{t("sales.total")}</Th>
            {showProfit ? <Th>{t("sales.profit")}</Th> : null}
            <Th>{t("sales.payment")}</Th>
            <Th>{t("sales.status")}</Th>
            <Th className="min-w-[320px]">{t("common.actions")}</Th>
          </tr>
        </THead>
        <tbody>
          {table.rows.map((s) => (
            <tr key={s.id}>
              <Td>
                <button
                  type="button"
                  className="font-mono text-xs font-semibold text-brand hover:underline"
                  onClick={() => setView(s)}
                >
                  {s.invoiceNumber}
                </button>
              </Td>
              <Td>{formatDate(s.createdAt)}</Td>
              <Td>{formatTime(s.createdAt)}</Td>
              <Td>{s.cashier?.name ?? "—"}</Td>
              <Td>
                {s.salesman?.name ?? "—"}
                {s.salesman?.code || s.salesmanCode ? (
                  <span className="block font-mono text-[11px] text-muted">
                    {s.salesman?.code || s.salesmanCode}
                  </span>
                ) : null}
              </Td>
              <Td>{s.totalQuantity}</Td>
              <Td>{formatMoney(s.originalTotal, currency)}</Td>
              <Td>{formatMoney(s.taxable, currency)}</Td>
              <Td className={cn(Number(s.priceDifference) < 0 && "font-medium text-loss")}>
                {formatMoney(s.priceDifference, currency)}
              </Td>
              <Td className="font-semibold">{formatMoney(s.netTotal ?? s.grandTotal, currency)}</Td>
              {showProfit ? (
                <Td className={profitToneClass(s.profit)}>{formatMoney(s.profit, currency)}</Td>
              ) : null}
              <Td>{t(`pos.${s.paymentMethod}`)}</Td>
              <Td>
                <Badge tone={saleStatusTone(s.status)}>{t(`sales.${s.status}`)}</Badge>
              </Td>
              <Td>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setView(s)}>
                    <Eye className="h-4 w-4" />
                    {t("sales.view")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setView(s);
                      window.setTimeout(() => printSaleReceipt({ sale: s, t }), 250);
                    }}
                  >
                    <Printer className="h-4 w-4" />
                    {t("sales.print")}
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => downloadPdf(s, { style: "thermal" })}>
                    <Download className="h-4 w-4" />
                    {t("sales.download")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => duplicateSale(s, router)}>
                    <Copy className="h-4 w-4" />
                    {t("sales.duplicate")}
                  </Button>
                  {allowReturn && canReturnSale(s) ? (
                    <Button size="sm" variant="ghost" onClick={() => setReturning(s)}>
                      <Undo2 className="h-4 w-4" />
                      {t("sales.return")}
                    </Button>
                  ) : null}
                  {allowDelete ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-error"
                      onClick={() => setDeleting(s)}
                    >
                      <Trash2 className="h-4 w-4" />
                      {t("common.delete")}
                    </Button>
                  ) : null}
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <Pagination page={table.page} pageCount={table.pageCount} onPage={setPage} />
      <Modal wide open={Boolean(view)} onOpenChange={(open) => !open && setView(null)} title={view?.invoiceNumber || t("invoice.title")}>
        {view ? (
          <InvoicePreview
            sale={view}
            onPrint={() => printSaleReceipt({ sale: view, t })}
          />
        ) : null}
      </Modal>
      <ReturnModal
        sale={returning}
        open={Boolean(returning)}
        onOpenChange={(open) => !open && setReturning(null)}
        onReturned={(next) => {
          if (view?.id === next?.id) setView(next);
          setReturning(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("sales.deleteTitle")}
        body={t("sales.deleteBody")}
        confirmLabel={t("common.delete")}
        danger
        onConfirm={async () => {
          const result = await salesService.remove(deleting.id);
          if (!result.ok) {
            toast.error(t(`sales.${result.error}`) || t("sales.deleteFailed"));
            return;
          }
          if (view?.id === deleting.id) setView(null);
          if (returning?.id === deleting.id) setReturning(null);
          toast.success(t("sales.deleted"));
        }}
      />
    </div>
  );
}

function saleStatusTone(status) {
  if (status === "completed") return "success";
  if (status === "returned") return "error";
  if (status === "partially_returned") return "info";
  return "warning";
}
