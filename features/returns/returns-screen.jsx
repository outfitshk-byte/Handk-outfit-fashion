"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from "date-fns";
import { Banknote, Package, Receipt, Undo2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { TableWrap, THead, Th, Td } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, paginate } from "@/components/ui/pagination";
import { useI18n } from "@/i18n/provider";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { reportsService } from "@/services/reports.service";
import { formatMoney, formatNumber } from "@/lib/currency";
import { formatDate, formatTime } from "@/lib/format";
import { salesPath } from "@/constants/routes";
import { cn } from "@/lib/utils";

const PAYMENTS = ["cash", "card", "jazzcash", "easypaisa"];
const PRESETS = ["all", "today", "week", "month"];

function dayStamp(date = new Date()) {
  return format(date, "yyyy-MM-dd");
}

function rangeFor(preset) {
  const now = new Date();
  if (preset === "all") {
    return { from: "", to: "" };
  }
  if (preset === "week") {
    return {
      from: dayStamp(startOfWeek(now, { weekStartsOn: 1 })),
      to: dayStamp(endOfWeek(now, { weekStartsOn: 1 })),
    };
  }
  if (preset === "month") {
    return {
      from: dayStamp(startOfMonth(now)),
      to: dayStamp(endOfMonth(now)),
    };
  }
  return { from: dayStamp(now), to: dayStamp(now) };
}

export function ReturnsScreen() {
  const { t } = useI18n();
  const salesTick = useDataStore((s) => s.sales);
  const currency = useSettingsStore((s) => s.settings.currency);
  // Default to all-time so completed returns always show.
  const initial = rangeFor("all");
  const [preset, setPreset] = useState("all");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [query, setQuery] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("all");
  const [page, setPage] = useState(1);

  const report = useMemo(() => {
    void salesTick;
    const start = from && to && from > to ? to : from;
    const end = from && to && from > to ? from : to;
    // One pass for the period, then filter in memory (was scanning all sales 3×).
    const periodLines = reportsService.returnLines({
      from: start || undefined,
      to: end || undefined,
    });
    const q = String(query || "").trim().toLowerCase();
    const lines = periodLines.filter((row) => {
      if (paymentMethod !== "all" && row.paymentMethod !== paymentMethod) return false;
      if (!q) return true;
      const invoice = String(row.invoiceNumber || "").toLowerCase();
      const looksLikeInvoice = q.includes("-") || /^\d+$/.test(q);
      if (looksLikeInvoice) {
        const seq = invoice.split("-").pop() || "";
        return (
          invoice === q ||
          invoice.includes(q) ||
          (/^\d+$/.test(q) && (seq === q || seq.replace(/^0+/, "") === q.replace(/^0+/, "")))
        );
      }
      const hay = [row.name, row.articleNumber, row.invoiceNumber, row.reason, row.cashier, row.salesman]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
    let allTimeCount = periodLines.length;
    if (!periodLines.length && (start || end)) {
      allTimeCount = reportsService.returnLines({}).length;
    }
    return {
      lines,
      periodHasReturns: periodLines.length > 0,
      allTimeCount,
      summary: reportsService.summarizeReturns(periodLines),
    };
  }, [salesTick, from, to, query, paymentMethod]);

  const table = paginate(report.lines, page, 12);

  const applyPreset = (next) => {
    const range = rangeFor(next);
    setPreset(next);
    setFrom(range.from);
    setTo(range.to);
    setPage(1);
  };

  const pickProduct = (articleNumber) => {
    setQuery((current) => (current === articleNumber ? "" : articleNumber));
    setPage(1);
  };

  return (
    <div>
      <PageHeader title={t("returnsPage.title")} subtitle={t("returnsPage.subtitle")} />

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((key) => (
            <button
              key={key}
              type="button"
              className={cn(
                "h-10 rounded-full border px-4 text-xs font-semibold",
                preset === key ? "border-brand bg-brand text-on-brand" : "border-border bg-surface hover:bg-surface-2"
              )}
              onClick={() => applyPreset(key)}
            >
              {t(`returnsPage.${key}`)}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {t("returnsPage.from")}
          </span>
          <Input
            type="date"
            className="w-40"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPreset("custom");
              setPage(1);
            }}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {t("returnsPage.to")}
          </span>
          <Input
            type="date"
            className="w-40"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPreset("custom");
              setPage(1);
            }}
          />
        </label>
        <Input
          className="max-w-xs"
          placeholder={t("returnsPage.search")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        <Select
          className="w-44"
          value={paymentMethod}
          onChange={(e) => {
            setPaymentMethod(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">{t("returnsPage.allPayments")}</option>
          {PAYMENTS.map((method) => (
            <option key={method} value={method}>
              {t(`pos.${method}`)}
            </option>
          ))}
        </Select>
        {query ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQuery("");
              setPage(1);
            }}
          >
            {t("returnsPage.clearProduct")}
          </Button>
        ) : null}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("returnsPage.productsReturned")}
          value={formatNumber(report.summary.qty)}
          hint={t("dashboard.units")}
          icon={Package}
          tone="warning"
        />
        <StatCard
          label={t("returnsPage.returnPayments")}
          value={formatNumber(report.summary.payments)}
          icon={Receipt}
          tone="info"
        />
        <StatCard
          label={t("returnsPage.refundTotal")}
          value={
            <span className="text-loss">{formatMoney(report.summary.refund, currency)}</span>
          }
          icon={Banknote}
          tone="warning"
        />
        <StatCard
          label={t("returnsPage.distinctProducts")}
          value={formatNumber(report.summary.productsCount)}
          icon={Undo2}
        />
      </div>

      <Card className="mb-4">
        <CardHeader title={t("returnsPage.paymentBreakdown")} />
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {PAYMENTS.map((method) => {
            const row = report.summary.byPayment[method] ?? { payments: 0, qty: 0, refund: 0 };
            const active = paymentMethod === method;
            return (
              <button
                key={method}
                type="button"
                className={cn(
                  "rounded-[10px] border px-3 py-3 text-start transition-colors",
                  active ? "border-brand bg-brand-soft" : "border-border hover:bg-surface-2"
                )}
                onClick={() => {
                  setPaymentMethod(active ? "all" : method);
                  setPage(1);
                }}
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t(`pos.${method}`)}</p>
                <p className={cn("mt-1 font-display text-xl", row.refund > 0 && "text-loss")}>
                  {formatMoney(row.refund, currency)}
                </p>
                <p className="mt-1 text-xs text-secondary">
                  {formatNumber(row.payments)} {t("returnsPage.payments")} · {formatNumber(row.qty)} {t("dashboard.units")}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      {report.lines.length ? (
      <Card className="mb-4">
        <CardHeader title={t("returnsPage.productSummary")} subtitle={t("returnsPage.productSummaryHint")} />
          <TableWrap compact tableClassName="min-w-[640px]">
            <THead>
              <tr>
                <Th>{t("pos.product")}</Th>
                <Th>{t("pos.article")}</Th>
                <Th>{t("pos.qty")}</Th>
                <Th>{t("returnsPage.returnPayments")}</Th>
                <Th>{t("sales.refund")}</Th>
              </tr>
            </THead>
            <tbody>
              {report.summary.products.map((product) => {
                const selected = query === product.articleNumber;
                return (
                  <tr
                    key={product.productId}
                    className={cn("cursor-pointer", selected ? "bg-brand-soft" : "hover:bg-surface-2")}
                    onClick={() => pickProduct(product.articleNumber)}
                  >
                    <Td className="font-semibold">{product.name}</Td>
                    <Td className="font-mono text-xs">{product.articleNumber}</Td>
                    <Td>{formatNumber(product.qty)}</Td>
                    <Td>{formatNumber(product.payments)}</Td>
                    <Td className="font-semibold text-loss">{formatMoney(product.refund, currency)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
      </Card>
      ) : (
        <EmptyState
          icon={Undo2}
          title={
            report.periodHasReturns
              ? t("returnsPage.emptyFilter")
              : report.allTimeCount > 0
                ? t("returnsPage.emptyPeriodHasOlder")
                : t("returnsPage.empty")
          }
        />
      )}

      {report.lines.length ? (
      <Card>
        <CardHeader title={t("returnsPage.history")} subtitle={t("returnsPage.historyHint")} />
            <TableWrap tableClassName="min-w-[1100px]">
              <THead>
                <tr>
                  <Th>{t("sales.date")}</Th>
                  <Th>{t("sales.time")}</Th>
                  <Th>{t("sales.invoice")}</Th>
                  <Th>{t("pos.product")}</Th>
                  <Th>{t("pos.article")}</Th>
                  <Th>{t("pos.qty")}</Th>
                  <Th>{t("sales.refund")}</Th>
                  <Th>{t("sales.payment")}</Th>
                  <Th>{t("sales.cashier")}</Th>
                  <Th>{t("sales.salesman")}</Th>
                  <Th>{t("returnsPage.reason")}</Th>
                </tr>
              </THead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={row.id}>
                    <Td>{formatDate(row.createdAt)}</Td>
                    <Td>{formatTime(row.createdAt)}</Td>
                    <Td>
                      <Link href={salesPath({ saleId: row.saleId })} className="font-mono text-xs font-semibold text-brand hover:underline">
                        {row.invoiceNumber}
                      </Link>
                    </Td>
                    <Td className="font-semibold">
                      <div>{row.name}</div>
                      {(row.color || row.size) && (
                        <div className="text-[11px] font-normal text-muted">
                          {[row.color, row.size].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </Td>
                    <Td className="font-mono text-xs">{row.articleNumber}</Td>
                    <Td>{formatNumber(row.quantity)}</Td>
                    <Td className="font-semibold text-loss">{formatMoney(row.refundAmount, currency)}</Td>
                    <Td>{t(`pos.${row.paymentMethod}`)}</Td>
                    <Td>{row.cashier}</Td>
                    <Td>{row.salesman}</Td>
                    <Td className="text-secondary">{row.reason || "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <Pagination page={table.page} pageCount={table.pageCount} onPage={setPage} />
      </Card>
      ) : null}
    </div>
  );
}
