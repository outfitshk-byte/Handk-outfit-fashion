"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { format } from "date-fns";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TableWrap, THead, Th, Td } from "@/components/ui/table";
import { StockBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { reportsService } from "@/services/reports.service";
import { canViewProfit, canViewReports } from "@/lib/permissions";
import { formatMoney } from "@/lib/currency";
import { profitToneClass } from "@/lib/profit-color";
import { formatDate, formatDateTime } from "@/lib/format";
import { downloadStatementCsv, printStatement } from "@/lib/download-statement";
import { Banknote, BarChart3, Download, Printer, Receipt, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

const Charts = dynamic(() => import("@/features/dashboard/charts").then((m) => m.DashboardCharts), { ssr: false });

const TABS = ["statement", "daily", "monthly", "product", "cashier", "salesman", "returns", "discounts", "profit", "inventory", "lowStock"];
const PERIODS = ["thisWeek", "lastWeek", "thisMonth", "lastMonth", "custom"];

export function ReportsScreen() {
  const { t } = useI18n();
  const role = useAuthStore((s) => s.user?.role);
  const currency = useSettingsStore((s) => s.settings.currency);
  const companyName = useSettingsStore((s) => s.settings.companyName);
  const salesTick = useDataStore((s) => s.sales);
  const [tab, setTab] = useState("statement");
  const [period, setPeriod] = useState("thisMonth");
  const [customFrom, setCustomFrom] = useState(() => format(new Date(), "yyyy-MM-01"));
  const [customTo, setCustomTo] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const allowed = canViewReports(role);
  const showProfit = canViewProfit(role);

  const range = useMemo(
    () => reportsService.periodRange(period, customFrom, customTo),
    [period, customFrom, customTo]
  );
  const from = range.from;
  const to = range.to;

  const dash = useMemo(() => {
    void salesTick;
    return reportsService.dashboard(from, to);
  }, [from, to, salesTick]);

  const statement = useMemo(() => {
    void salesTick;
    return reportsService.statement(from, to, dash);
  }, [from, to, salesTick, dash]);

  const series = useMemo(() => {
    void salesTick;
    return tab === "monthly" ? reportsService.monthlySeries() : reportsService.dailySeries(14);
  }, [tab, salesTick]);
  const productRows = statement.products;
  const inventory = useMemo(() => {
    void salesTick;
    return reportsService.inventoryReport();
  }, [salesTick]);
  const returnRows = useMemo(() => {
    void salesTick;
    return reportsService.returns(from, to);
  }, [from, to, salesTick]);
  const discountRows = useMemo(() => {
    void salesTick;
    return reportsService.discounts(from, to);
  }, [from, to, salesTick]);

  const statementLabels = {
    title: t("reports.statementTitle"),
    period: t("reports.period"),
    generated: t("reports.generated"),
    summary: t("reports.summary"),
    revenue: t("reports.revenue"),
    profit: t("reports.profit"),
    tickets: t("reports.tickets"),
    units: t("reports.units"),
    returns: t("reports.returns"),
    discounts: t("reports.discounts"),
    products: t("reports.productsSold"),
    product: t("pos.product"),
    article: t("pos.article"),
    qty: t("pos.qty"),
    sales: t("reports.salesList"),
    invoice: t("sales.invoice"),
    date: t("sales.date"),
    cashier: t("sales.cashier"),
    salesman: t("sales.salesman"),
    payment: t("sales.payment"),
    empty: t("common.empty"),
  };

  function handleDownloadCsv() {
    downloadStatementCsv(statement, { currency, labels: statementLabels, showProfit });
    toast.success(t("reports.downloadedCsv"));
  }

  function handlePrint() {
    try {
      printStatement(statement, {
        currency,
        labels: statementLabels,
        showProfit,
        companyName,
      });
    } catch {
      toast.error(t("reports.printFailed"));
    }
  }

  if (!allowed) {
    return <EmptyState icon={BarChart3} title={t("reports.noAccess")} />;
  }

  return (
    <div>
      <PageHeader title={t("reports.title")} subtitle={t("reports.subtitle")} />

      <Card className="mb-4 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">{t("reports.statement")}</p>
            <p className="text-xs text-muted">
              {t("reports.period")}: {formatDate(from)} — {formatDate(to)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleDownloadCsv}>
              <Download className="h-3.5 w-3.5" />
              {t("reports.downloadCsv")}
            </Button>
            <Button size="sm" onClick={handlePrint}>
              <Printer className="h-3.5 w-3.5" />
              {t("reports.printPdf")}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((key) => (
            <button
              key={key}
              type="button"
              className={`rounded-full border px-3 py-1 text-xs ${period === key ? "border-brand bg-brand text-on-brand" : "border-border"}`}
              onClick={() => setPeriod(key)}
            >
              {t(`reports.${key}`)}
            </button>
          ))}
        </div>
        {period === "custom" ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Input type="date" className="w-44" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
            <Input type="date" className="w-44" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
          </div>
        ) : null}
      </Card>

      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((key) => (
          <button
            key={key}
            className={`rounded-full border px-3 py-1 text-xs ${tab === key ? "border-brand bg-brand text-on-brand" : "border-border"}`}
            onClick={() => setTab(key)}
          >
            {t(`reports.${key}`)}
          </button>
        ))}
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("reports.revenue")} value={formatMoney(dash.revenue, currency)} icon={Banknote} />
        <StatCard label={t("reports.tickets")} value={dash.tickets} icon={Receipt} tone="info" />
        <StatCard label={t("reports.units")} value={dash.units} icon={ShoppingBag} tone="accent" />
        <StatCard
          label={t("reports.profit")}
          value={
            showProfit ? (
              <span className={cn(profitToneClass(dash.profit))}>
                {formatMoney(dash.profit, currency)}
              </span>
            ) : (
              "••••"
            )
          }
          icon={BarChart3}
          tone={showProfit && Number(dash.profit) < 0 ? "accent" : "success"}
        />
      </div>
      {(tab === "daily" || tab === "monthly" || tab === "profit") && (
        <Card className="mb-4">
          <Charts data={series} currency={currency} showProfit={showProfit} />
        </Card>
      )}
      {tab === "statement" || tab === "product" || tab === "profit" ? (
        <div className="mb-4">
          <h3 className="mb-2 text-sm font-semibold">{t("reports.productsSold")}</h3>
          <TableWrap>
            <THead>
              <tr>
                <Th>{t("pos.product")}</Th>
                <Th>{t("pos.article")}</Th>
                <Th>{t("pos.qty")}</Th>
                <Th>{t("reports.revenue")}</Th>
                {showProfit ? <Th>{t("reports.profit")}</Th> : null}
              </tr>
            </THead>
            <tbody>
              {productRows.length === 0 ? (
                <tr>
                  <Td colSpan={showProfit ? 5 : 4} className="text-muted">
                    {t("common.empty")}
                  </Td>
                </tr>
              ) : (
                productRows.map((r) => (
                  <tr key={r.articleNumber}>
                    <Td>{r.name}</Td>
                    <Td className="font-mono text-xs">{r.articleNumber}</Td>
                    <Td>{r.qty}</Td>
                    <Td>{formatMoney(r.revenue, currency)}</Td>
                    {showProfit ? (
                      <Td className={profitToneClass(r.profit)}>{formatMoney(r.profit, currency)}</Td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </TableWrap>
        </div>
      ) : null}
      {tab === "statement" ? (
        <div className="mb-4">
          <h3 className="mb-2 text-sm font-semibold">{t("reports.salesList")}</h3>
          <TableWrap tableClassName="min-w-[960px]">
            <THead>
              <tr>
                <Th>{t("sales.invoice")}</Th>
                <Th>{t("sales.date")}</Th>
                <Th>{t("sales.cashier")}</Th>
                <Th>{t("sales.salesman")}</Th>
                <Th>{t("pos.qty")}</Th>
                <Th>{t("reports.revenue")}</Th>
                {showProfit ? <Th>{t("reports.profit")}</Th> : null}
                <Th>{t("sales.payment")}</Th>
              </tr>
            </THead>
            <tbody>
              {statement.sales.length === 0 ? (
                <tr>
                  <Td colSpan={showProfit ? 8 : 7} className="text-muted">
                    {t("common.empty")}
                  </Td>
                </tr>
              ) : (
                statement.sales.map((sale) => {
                  const qty = (sale.items ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
                  return (
                    <tr key={sale.id}>
                      <Td className="font-mono text-xs">{sale.invoiceNumber}</Td>
                      <Td>{formatDateTime(sale.createdAt)}</Td>
                      <Td>{sale.cashierName}</Td>
                      <Td>{sale.salesmanName}</Td>
                      <Td>{qty}</Td>
                      <Td>{formatMoney(sale.netTotal, currency)}</Td>
                      {showProfit ? (
                        <Td className={profitToneClass(sale.profit)}>
                          {formatMoney(sale.profit, currency)}
                        </Td>
                      ) : null}
                      <Td>{sale.paymentMethod}</Td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </TableWrap>
        </div>
      ) : null}
      {tab === "cashier" ? (
        <Card>
          {dash.byCashier.map((r) => (
            <div key={r.name} className="flex justify-between border-b border-border py-3 last:border-0">
              <span>{r.name}</span>
              <strong>{formatMoney(r.total, currency)}</strong>
            </div>
          ))}
        </Card>
      ) : null}
      {tab === "salesman" ? (
        <Card>
          {dash.bySalesman.map((r) => (
            <div key={r.name} className="flex justify-between border-b border-border py-3 last:border-0">
              <span>{r.name}</span>
              <strong>{formatMoney(r.total, currency)}</strong>
            </div>
          ))}
        </Card>
      ) : null}
      {tab === "returns" ? (
        <TableWrap>
          <THead>
            <tr>
              <Th>{t("sales.invoice")}</Th>
              <Th>{t("sales.date")}</Th>
              <Th>{t("sales.cashier")}</Th>
              <Th>{t("sales.salesman")}</Th>
              <Th>{t("sales.items")}</Th>
              <Th>{t("sales.refund")}</Th>
            </tr>
          </THead>
          <tbody>
            {returnRows.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono text-xs">{r.invoiceNumber}</Td>
                <Td>{formatDateTime(r.createdAt)}</Td>
                <Td>{r.cashier}</Td>
                <Td>{r.salesman}</Td>
                <Td>{(r.items ?? []).reduce((sum, item) => sum + (item.quantity || 0), 0)}</Td>
                <Td className="font-semibold text-loss">{formatMoney(r.totalRefund, currency)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : null}
      {tab === "discounts" ? (
        <TableWrap>
          <THead>
            <tr>
              <Th>{t("sales.invoice")}</Th>
              <Th>{t("sales.cashier")}</Th>
              <Th>{t("sales.salesman")}</Th>
              <Th>{t("sales.originalPrice")}</Th>
              <Th>{t("sales.sellingPrice")}</Th>
              <Th>{t("sales.priceDifference")}</Th>
            </tr>
          </THead>
          <tbody>
            {discountRows.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono text-xs">{r.invoiceNumber}</Td>
                <Td>{r.cashierName}</Td>
                <Td>{r.salesmanName}</Td>
                <Td>{formatMoney(r.originalTotal, currency)}</Td>
                <Td>{formatMoney(r.taxable, currency)}</Td>
                <Td className={cn("font-semibold", Number(r.difference) > 0 && "text-loss")}>
                  {formatMoney(r.difference, currency)}
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : null}
      {(tab === "inventory" || tab === "lowStock") && (
        <TableWrap>
          <THead>
            <tr>
              <Th>{t("pos.product")}</Th>
              <Th>{t("pos.article")}</Th>
              <Th>{t("products.category")}</Th>
              <Th>{t("inventory.stock")}</Th>
              <Th>{t("common.status")}</Th>
              {showProfit ? <Th>{t("inventory.cost")}</Th> : null}
              <Th>{t("inventory.sale")}</Th>
            </tr>
          </THead>
          <tbody>
            {inventory
              .filter((p) => (tab === "lowStock" ? p.stockStatus !== "in" : true))
              .map((p) => (
                <tr key={p.id}>
                  <Td>{p.name}</Td>
                  <Td className="font-mono text-xs">{p.articleNumber}</Td>
                  <Td>{p.category}</Td>
                  <Td>{p.stock}</Td>
                  <Td>
                    <StockBadge status={p.stockStatus} labels={{ in: t("inventory.in"), low: t("inventory.low"), out: t("inventory.out") }} />
                  </Td>
                  {showProfit ? <Td>{formatMoney(p.costValue, currency)}</Td> : null}
                  <Td>{formatMoney(p.retailValue, currency)}</Td>
                </tr>
              ))}
          </tbody>
        </TableWrap>
      )}
    </div>
  );
}
