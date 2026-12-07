"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { endOfDay, startOfDay, subDays } from "date-fns";
import {
  AlertTriangle,
  Banknote,
  Boxes,
  Package,
  Receipt,
  TrendingUp,
  Undo2,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { StockBadge } from "@/components/ui/badge";
import { ProductThumb } from "@/components/products/product-thumb";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useSettingsStore } from "@/store/settings.store";
import { reportsService } from "@/services/reports.service";
import { canViewProfit } from "@/lib/permissions";
import { formatMoney, formatNumber } from "@/lib/currency";
import { profitToneClass } from "@/lib/profit-color";
import { useDataStore } from "@/store/data.store";
import { productPath, ROUTES } from "@/constants/routes";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const Charts = dynamic(() => import("@/features/dashboard/charts").then((m) => m.DashboardCharts), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse rounded-[10px] bg-surface-2" />,
});

const RANGES = {
  today: () => ({ from: startOfDay(new Date()).toISOString(), to: endOfDay(new Date()).toISOString() }),
  week: () => ({ from: startOfDay(subDays(new Date(), 6)).toISOString(), to: endOfDay(new Date()).toISOString() }),
  month: () => ({ from: startOfDay(subDays(new Date(), 29)).toISOString(), to: endOfDay(new Date()).toISOString() }),
};

export function DashboardScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const role = useAuthStore((s) => s.user?.role);
  const currency = useSettingsStore((s) => s.settings.currency);
  const products = useDataStore((s) => s.products);
  const [range, setRange] = useState("today");
  const salesTick = useDataStore((s) => s.sales);
  const productsTick = products;
  const data = useMemo(() => {
    void salesTick;
    void productsTick;
    const { from, to } = RANGES[range]();
    return reportsService.dashboard(from, to);
  }, [range, salesTick, productsTick]);
  const series = useMemo(() => {
    void salesTick;
    return reportsService.dailySeries(range === "today" ? 7 : range === "week" ? 7 : 30);
  }, [range, salesTick]);
  const showProfit = canViewProfit(role);

  return (
    <div>
      <PageHeader
        title={t("dashboard.title")}
        subtitle={t("dashboard.subtitle")}
        actions={
          <Select value={range} onChange={(e) => setRange(e.target.value)} className="w-40">
            <option value="today">{t("common.today")}</option>
            <option value="week">{t("common.week")}</option>
            <option value="month">{t("common.month")}</option>
          </Select>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label={t("dashboard.todaySales")}
          value={formatMoney(data.revenue, currency)}
          icon={Banknote}
          tone="brand"
          hint={`${data.tickets} ${t("dashboard.todayTransactions").toLowerCase()}`}
        />
        <StatCard
          label={t("dashboard.todayProfit")}
          value={
            showProfit ? (
              <span className={cn(profitToneClass(data.profit))}>
                {formatMoney(data.profit, currency)}
              </span>
            ) : (
              "••••"
            )
          }
          icon={TrendingUp}
          tone={showProfit && Number(data.profit) < 0 ? "accent" : "success"}
          hint={showProfit ? undefined : t("dashboard.noPermission")}
        />
        <StatCard
          label={t("dashboard.totalProducts")}
          value={data.productCount}
          icon={Package}
          tone="accent"
        />
        <StatCard
          label={t("dashboard.lowStock")}
          value={data.lowStockCount}
          icon={AlertTriangle}
          tone="warning"
          hint={`${data.outCount} ${t("inventory.out").toLowerCase()}`}
        />
        <StatCard
          label={t("dashboard.todayTransactions")}
          value={data.tickets}
          icon={Receipt}
          tone="info"
        />
        <StatCard
          label={t("dashboard.returns")}
          value={formatMoney(data.returnsAmount || 0, currency)}
          icon={Undo2}
          tone="warning"
          hint={`${formatNumber(data.returnsCount || 0)} ${t("dashboard.returnTickets")} · ${formatNumber(data.returnsQty || 0)} ${t("dashboard.units")}`}
        />
        <StatCard
          label={t("dashboard.stockValue")}
          value={formatMoney(showProfit ? data.stockValue : data.retailValue, currency)}
          icon={Boxes}
          tone="accent"
        />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("dashboard.salesOverview")} />
          <Charts data={series} currency={currency} showProfit={showProfit} />
        </Card>
        <Card>
          <CardHeader title={t("dashboard.byCategory")} />
          <div className="space-y-3">
            {data.byCategory.map((row) => (
              <div key={row.name}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{row.name}</span>
                  <span>{formatMoney(row.total, currency)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className="h-full bg-brand"
                    style={{
                      width: `${Math.max(8, (row.total / (data.byCategory[0]?.total || 1)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("dashboard.topProducts")} />
          <div className="divide-y divide-border rounded-[10px] border border-border">
            {data.topProducts.map((p) => {
              const product = products.find((item) => item.id === p.id) ?? p;
              return (
                <button
                  key={p.articleNumber}
                  type="button"
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-start hover:bg-surface-2"
                  onClick={() => p.id && router.push(productPath(p.id))}
                >
                  <ProductThumb product={product} className="h-11 w-11 shrink-0 rounded-lg" sizes="44px" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <p className="truncate font-mono text-[11px] text-muted">{p.articleNumber}</p>
                  </div>
                  <div className="shrink-0 text-end">
                    <p className="text-sm font-semibold">{formatMoney(p.total, currency)}</p>
                    <p className="text-[11px] text-muted">
                      {p.qty} {t("dashboard.units")}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
        <Card>
          <CardHeader title={t("dashboard.lowStockList")} />
          <div className="divide-y divide-border rounded-[10px] border border-border">
            {data.lowStock.slice(0, 8).map((p) => (
              <button
                key={p.id}
                type="button"
                className="flex w-full items-center gap-3 px-3 py-2.5 text-start hover:bg-surface-2"
                onClick={() => router.push(productPath(p.id))}
              >
                <ProductThumb product={p} className="h-11 w-11 shrink-0 rounded-lg" sizes="44px" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="truncate font-mono text-[11px] text-muted">
                    {p.articleNumber} · {p.stock} {t("dashboard.units")}
                  </p>
                </div>
                <StockBadge
                  status={p.stockStatus}
                  className="shrink-0"
                  labels={{
                    in: t("inventory.in"),
                    low: t("inventory.lowShort"),
                    out: t("inventory.outShort"),
                  }}
                />
              </button>
            ))}
          </div>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("dashboard.byCashier")} />
          {data.byCashier.map((row) => (
            <div key={row.name} className="flex justify-between border-b border-border py-2 text-sm last:border-0">
              <span>{row.name}</span>
              <span className="font-semibold">{formatMoney(row.total, currency)}</span>
            </div>
          ))}
        </Card>
        <Card>
          <CardHeader title={t("dashboard.bySalesman")} />
          {data.bySalesman.map((row) => (
            <div key={row.name} className="flex justify-between border-b border-border py-2 text-sm last:border-0">
              <span>{row.name}</span>
              <span className="font-semibold">{formatMoney(row.total, currency)}</span>
            </div>
          ))}
        </Card>
      </div>
      <div className="mt-4">
        <Card>
          <CardHeader
            title={t("dashboard.recentReturns")}
            action={
              <button
                type="button"
                className="text-sm font-medium text-brand hover:underline"
                onClick={() => router.push(ROUTES.returns)}
              >
                {t("nav.returns")}
              </button>
            }
          />
          {(data.recentReturns ?? []).length === 0 ? (
            <p className="px-1 py-6 text-center text-sm text-muted">{t("dashboard.noReturns")}</p>
          ) : (
            <div className="divide-y divide-border rounded-[10px] border border-border">
              {(data.recentReturns ?? []).map((entry) => {
                const qty = (entry.items ?? []).reduce(
                  (sum, item) => sum + (Number(item.quantity) || 0),
                  0
                );
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-start hover:bg-surface-2"
                    onClick={() => router.push(ROUTES.returns)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{entry.invoiceNumber}</p>
                      <p className="truncate text-[11px] text-muted">
                        {formatDate(entry.createdAt)} · {formatTime(entry.createdAt)}
                        {entry.cashier ? ` · ${entry.cashier}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-end">
                      <p className="text-sm font-semibold text-loss">
                        −{formatMoney(entry.totalRefund || 0, currency)}
                      </p>
                      <p className="text-[11px] text-muted">
                        {qty} {t("dashboard.units")}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
