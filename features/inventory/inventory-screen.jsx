"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Eye, SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { TableWrap, THead, Th, Td } from "@/components/ui/table";
import { StockBadge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Pagination, paginate } from "@/components/ui/pagination";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { inventoryService } from "@/services/inventory.service";
import { stockAdjustSchema } from "@/schemas/forms";
import { canManageInventory, canViewCostPrice, canViewProfit } from "@/lib/permissions";
import { formatMoney } from "@/lib/currency";
import { priceMarginClass } from "@/lib/profit-color";
import { formatDateTime } from "@/lib/format";
import { ProductThumb } from "@/components/products/product-thumb";
import { productPath } from "@/constants/routes";
import { editableMatrix, groupedStock, splitLabels, stockRows, totalStock } from "@/lib/variants";
import { cn } from "@/lib/utils";

export function InventoryScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const role = useAuthStore((s) => s.user?.role);
  const products = useDataStore((s) => s.products);
  const categories = useDataStore((s) => s.categories);
  const currency = useSettingsStore((s) => s.settings.currency);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [adjusting, setAdjusting] = useState(null);
  const [variantDraft, setVariantDraft] = useState([]);
  const showCost = canViewCostPrice(role);
  const showProfit = canViewProfit(role);
  const canAdjust = canManageInventory(role);
  const form = useForm({
    resolver: zodResolver(stockAdjustSchema),
    defaultValues: { stock: 0, reason: "" },
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    const stockStatus = params.get("status");
    if (q) setQuery(q);
    if (stockStatus) setStatus(stockStatus);
  }, []);

  const rows = useMemo(() => {
    let list = inventoryService.list({ query, categoryId, status });
    void products;
    list = [...list].sort((a, b) => {
      if (sort === "stock") return a.stock - b.stock;
      if (sort === "sale") return b.salePrice - a.salePrice;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [query, categoryId, status, sort, products]);
  const table = paginate(rows, page, 10);

  return (
    <div>
      <PageHeader title={t("inventory.title")} subtitle={t("inventory.subtitle")} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder={t("common.search")} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
        <Select className="w-44" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
          <option value="all">{t("common.all")}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select className="w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="all">{t("common.all")}</option>
          <option value="in">{t("inventory.in")}</option>
          <option value="low">{t("inventory.low")}</option>
          <option value="out">{t("inventory.out")}</option>
        </Select>
        <Select className="w-40" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="name">{t("pos.product")}</option>
          <option value="stock">{t("inventory.stock")}</option>
          <option value="sale">{t("inventory.sale")}</option>
        </Select>
      </div>
      <TableWrap>
        <THead>
          <tr>
            <Th>{t("inventory.product")}</Th>
            <Th>{t("inventory.article")}</Th>
            <Th>{t("inventory.category")}</Th>
            <Th>{t("inventory.color")}</Th>
            <Th>{t("inventory.size")}</Th>
            {showCost ? <Th>{t("inventory.cost")}</Th> : null}
            <Th>{t("inventory.sale")}</Th>
            <Th>{t("inventory.stock")}</Th>
            <Th>{t("inventory.threshold")}</Th>
            <Th>{t("inventory.stockStatus")}</Th>
            <Th>{t("inventory.updated")}</Th>
            <Th>{t("common.actions")}</Th>
          </tr>
        </THead>
        <tbody>
          {table.rows.map((p) => (
            <tr key={p.id}>
              <Td>
                <button
                  type="button"
                  className="flex items-center gap-3 text-start"
                  onClick={() => router.push(productPath(p.id))}
                >
                  <ProductThumb product={p} className="h-12 w-12 shrink-0 rounded-lg" sizes="48px" />
                  <span className="font-medium">{p.name}</span>
                </button>
              </Td>
              <Td className="font-mono text-xs">{p.articleNumber}</Td>
              <Td>{categories.find((c) => c.id === p.categoryId)?.name}</Td>
              <Td>
                {stockRows(p).length ? (
                  <div className="space-y-0.5 text-xs">
                    {groupedStock(stockRows(p), "color").map((item) => (
                      <div key={item.label}>
                        {item.label} · {item.stock}
                      </div>
                    ))}
                  </div>
                ) : (
                  p.color
                )}
              </Td>
              <Td>
                {stockRows(p).length ? (
                  <div className="space-y-0.5 text-xs">
                    {groupedStock(stockRows(p), "size").map((item) => (
                      <div key={item.label}>
                        {item.label} · {item.stock}
                      </div>
                    ))}
                  </div>
                ) : (
                  p.size
                )}
              </Td>
              {showCost ? <Td>{formatMoney(p.costPrice, currency)}</Td> : null}
              <Td
                className={cn(
                  showProfit && "font-medium",
                  priceMarginClass(p.salePrice, p.costPrice, { canView: showProfit })
                )}
              >
                {formatMoney(p.salePrice, currency)}
              </Td>
              <Td>{p.stock}</Td>
              <Td>{p.lowStockThreshold}</Td>
              <Td>
                <StockBadge status={p.stockStatus} labels={{ in: t("inventory.in"), low: t("inventory.low"), out: t("inventory.out") }} />
              </Td>
              <Td className="text-xs text-muted">{formatDateTime(p.updatedAt)}</Td>
              <Td>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => router.push(productPath(p.id))}>
                    <Eye className="h-4 w-4" />
                    {t("common.view")}
                  </Button>
                  {canAdjust ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const colors = splitLabels(p.color, p.colors);
                        const sizes = splitLabels(p.size, p.sizes);
                        const rows = editableMatrix(p, colors, sizes);
                        setVariantDraft(rows.length > 1 ? rows : []);
                        setAdjusting(p);
                        form.reset({ stock: rows.length > 1 ? totalStock(rows) : p.stock, reason: "" });
                      }}
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      {t("inventory.adjust")}
                    </Button>
                  ) : null}
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <Pagination page={table.page} pageCount={table.pageCount} onPage={setPage} />
      <Modal
        open={Boolean(adjusting)}
        onOpenChange={(open) => !open && setAdjusting(null)}
        title={t("inventory.adjust")}
        description={adjusting?.name}
      >
        <form
          className="space-y-3"
          onSubmit={form.handleSubmit((values) => {
            if (variantDraft.length > 1) {
              inventoryService.adjustVariants(adjusting.id, variantDraft, values.reason);
            } else {
              inventoryService.adjust(adjusting.id, values.stock, values.reason);
            }
            toast.success(t("inventory.adjusted"));
            setAdjusting(null);
          })}
        >
          {variantDraft.length > 1 ? (
            <div className="space-y-2">
              <p className="text-xs text-muted">{t("inventory.eachVariant")}</p>
              {variantDraft.map((row) => (
                <Field key={`${row.color}-${row.size}`} label={`${row.color} · ${row.size}`}>
                  <Input
                    type="number"
                    min={0}
                    value={row.stock}
                    onChange={(event) => {
                      const stock = Math.max(0, Math.floor(Number(event.target.value) || 0));
                      setVariantDraft((current) =>
                        current.map((item) =>
                          item.color === row.color && item.size === row.size ? { ...item, stock } : item
                        )
                      );
                    }}
                  />
                </Field>
              ))}
              <p className="text-sm font-semibold">
                {t("products.stockTotal")}: {totalStock(variantDraft)}
              </p>
              <input type="hidden" {...form.register("stock")} />
            </div>
          ) : (
            <Field label={t("inventory.newQty")} error={form.formState.errors.stock ? t(form.formState.errors.stock.message) : ""}>
              <Input type="number" {...form.register("stock")} />
            </Field>
          )}
          <Field label={t("inventory.reason")} error={form.formState.errors.reason ? t(form.formState.errors.reason.message) : ""}>
            <Input {...form.register("reason")} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setAdjusting(null)}>{t("common.cancel")}</Button>
            <Button type="submit">{t("common.save")}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
