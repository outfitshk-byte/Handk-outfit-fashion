"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Barcode, Eye, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { TableWrap, THead, Th, Td } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/modal";
import { Pagination, paginate } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { ProductThumb } from "@/components/products/product-thumb";
import { ProductFormModal } from "@/features/products/product-form-modal";
import { BarcodePrintModal } from "@/features/products/barcode-print-modal";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { productService } from "@/services/product.service";
import { canManageProducts, canViewCostPrice, canViewProfit } from "@/lib/permissions";
import { formatMoney } from "@/lib/currency";
import { priceMarginClass } from "@/lib/profit-color";
import { productPath } from "@/constants/routes";
import { productScanCode } from "@/lib/barcode";
import { groupedStock, stockRows } from "@/lib/variants";
import { cn } from "@/lib/utils";

function StockBreakdown({ product, axis }) {
  const rows = stockRows(product);
  if (!rows.length) return product[axis] || "—";
  const totals = groupedStock(rows, axis);
  return (
    <div className="space-y-0.5 text-xs">
      {totals.map((item) => (
        <div key={item.label}>
          {item.label} · {item.stock}
        </div>
      ))}
    </div>
  );
}

export function ProductsScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const role = useAuthStore((s) => s.user?.role);
  const products = useDataStore((s) => s.products);
  const categories = useDataStore((s) => s.categories);
  const currency = useSettingsStore((s) => s.settings.currency);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [barcodeProduct, setBarcodeProduct] = useState(null);
  const allowed = canManageProducts(role);
  const showCost = canViewCostPrice(role);
  const showProfit = canViewProfit(role);

  const filtered = useMemo(() => {
    void products;
    return productService.list({ query, categoryId });
  }, [query, categoryId, products]);
  const table = paginate(filtered, page, 10);

  if (!allowed) {
    return <EmptyState icon={Package} title={t("products.noAccess")} />;
  }

  return (
    <div>
      <PageHeader
        title={t("products.title")}
        subtitle={t("products.barcodePanelHint")}
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" />
            {t("products.create")}
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          placeholder={t("common.search")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        <Select
          className="w-48"
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">{t("common.all")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>
      <TableWrap tableClassName="min-w-[1180px]">
        <THead>
          <tr>
            <Th>{t("products.name")}</Th>
            <Th>{t("products.article")}</Th>
            <Th>{t("products.barcode")}</Th>
            <Th>{t("products.category")}</Th>
            <Th>{t("products.color")}</Th>
            <Th>{t("products.size")}</Th>
            {showCost ? <Th>{t("products.cost")}</Th> : null}
            <Th>{t("products.sale")}</Th>
            <Th>{t("products.stock")}</Th>
            <Th>{t("common.status")}</Th>
            <Th className="min-w-[340px]">{t("common.actions")}</Th>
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
              <Td className="font-mono text-xs">{productScanCode(p) || "—"}</Td>
              <Td>{categories.find((c) => c.id === p.categoryId)?.name}</Td>
              <Td>
                <StockBreakdown product={p} axis="color" />
              </Td>
              <Td>
                <StockBreakdown product={p} axis="size" />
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
              <Td>
                <Badge tone={p.status === "active" ? "success" : "muted"}>
                  {t(`common.${p.status === "active" ? "active" : "disabled"}`)}
                </Badge>
              </Td>
              <Td>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" onClick={() => setBarcodeProduct(p)}>
                    <Barcode className="h-4 w-4" />
                    {t("products.barcodeShort")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => router.push(productPath(p.id))}>
                    <Eye className="h-4 w-4" />
                    {t("common.view")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditing(p.id)}>
                    <Pencil className="h-4 w-4" />
                    {t("common.edit")}
                  </Button>
                  <Button size="sm" variant="outline" className="text-error" onClick={() => setDeleting(p)}>
                    <Trash2 className="h-4 w-4" />
                    {t("common.delete")}
                  </Button>
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <Pagination page={table.page} pageCount={table.pageCount} onPage={setPage} />

      <ProductFormModal editing={editing} onClose={() => setEditing(null)} />

      {barcodeProduct ? (
        <BarcodePrintModal
          key={barcodeProduct.id}
          product={barcodeProduct}
          open
          onOpenChange={(open) => !open && setBarcodeProduct(null)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("products.deleteTitle")}
        body={t("products.deleteBody")}
        confirmLabel={t("common.delete")}
        danger
        onConfirm={async () => {
          const result = await productService.remove(deleting.id);
          if (!result.ok) {
            toast.error(t("products.deleteFailed"));
            return;
          }
          toast.success(t("products.deleted"));
        }}
      />
    </div>
  );
}
