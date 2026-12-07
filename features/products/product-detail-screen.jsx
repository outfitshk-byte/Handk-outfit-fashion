/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Copy,
  Package,
  Pencil,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge, StockBadge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/modal";
import { ProductThumb } from "@/components/products/product-thumb";
import { ProductFormModal } from "@/features/products/product-form-modal";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { productService } from "@/services/product.service";
import {
  canCreateSale,
  canManageProducts,
  canViewCostPrice,
  canViewProfit,
} from "@/lib/permissions";
import { formatMoney } from "@/lib/currency";
import { priceMarginClass, profitToneClass } from "@/lib/profit-color";
import { formatDate } from "@/lib/format";
import { stockStatus } from "@/mock/products";
import { colorHex, galleryFor, isUploadedImage, relatedStyles } from "@/lib/product-media";
import { cn } from "@/lib/utils";
import { ROUTES, productPath } from "@/constants/routes";
import { groupedStock, splitLabels, stockRows, totalStock } from "@/lib/variants";

function GalleryImage({ src, alt, priority = false, sizes }) {
  if (isUploadedImage(src)) {
    return <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" />;
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      priority={priority}
      className="object-cover"
      sizes={sizes}
    />
  );
}

function StockMatrix({ product, t }) {
  const colors = splitLabels(product.color, product.colors);
  const sizes = splitLabels(product.size, product.sizes);
  const rows = stockRows(product);
  if (!colors.length || !sizes.length) return null;
  const colorTotals = groupedStock(rows, "color");
  const sizeTotals = groupedStock(rows, "size");
  return (
    <div className="rounded-[14px] border border-border bg-surface p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
        {t("products.stockByVariant")}
      </p>
      <p className="mt-1 text-xs text-muted">{t("products.stockByVariantHint")}</p>
      {rows.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[240px] text-sm">
            <thead>
              <tr>
                <th className="px-2 py-1 text-start text-[11px] uppercase text-muted">{t("products.color")}</th>
                {sizes.map((size) => (
                  <th key={size} className="px-2 py-1 text-start text-[11px] uppercase text-muted">
                    {size}
                  </th>
                ))}
                <th className="px-2 py-1 text-start text-[11px] uppercase text-muted">{t("products.stockTotal")}</th>
              </tr>
            </thead>
            <tbody>
              {colors.map((color) => (
                <tr key={color}>
                  <td className="px-2 py-1 font-medium">{color}</td>
                  {sizes.map((size) => {
                    const cell = rows.find((row) => row.color === color && row.size === size);
                    return (
                      <td key={size} className="px-2 py-1">
                        {cell ? cell.stock : "—"}
                      </td>
                    );
                  })}
                  <td className="px-2 py-1 font-semibold">
                    {colorTotals.find((item) => item.label === color)?.stock ?? 0}
                  </td>
                </tr>
              ))}
              <tr>
                <td className="px-2 py-1 text-muted">{t("products.stockTotal")}</td>
                {sizes.map((size) => (
                  <td key={size} className="px-2 py-1 font-semibold">
                    {sizeTotals.find((item) => item.label === size)?.stock ?? 0}
                  </td>
                ))}
                <td className="px-2 py-1 font-display">{totalStock(rows)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-[11px] uppercase text-muted">{t("products.byColor")}</p>
            <p className="mt-1 text-sm">{colors.join(", ")}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase text-muted">{t("products.bySize")}</p>
            <p className="mt-1 text-sm">{sizes.join(", ")}</p>
          </div>
          <p className="text-xs text-muted sm:col-span-2">
            {t("products.unitsOnHand")}: {product.stock}. {t("products.unsplitHint")}
          </p>
        </div>
      )}
    </div>
  );
}

function Fact({ label, value, mono }) {
  return (
    <div className="rounded-[10px] border border-border bg-surface px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className={cn("mt-1 text-sm", mono && "font-mono text-xs")}>{value || "—"}</p>
    </div>
  );
}

export function ProductDetailScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useParams();
  const id = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const role = useAuthStore((s) => s.user?.role);
  const products = useDataStore((s) => s.products);
  const categories = useDataStore((s) => s.categories);
  const currency = useSettingsStore((s) => s.settings.currency);
  const allowNegativeStock = useSettingsStore((s) => s.settings.allowNegativeStock);
  const [activeImage, setActiveImage] = useState(0);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedSize, setSelectedSize] = useState("");

  const product = useMemo(() => {
    void products;
    return id ? productService.get(id) : null;
  }, [id, products]);

  const variants = useMemo(
    () => (product ? productService.variants(product) : []),
    [product, products]
  );
  const gallery = product ? galleryFor(product, selectedColor) : [];
  const category = categories.find((c) => c.id === product?.categoryId);
  const status = product ? stockStatus(product) : "out";
  const showCost = canViewCostPrice(role);
  const showProfit = canViewProfit(role);
  const allowedManage = canManageProducts(role);
  const allowedSale = canCreateSale(role);
  const articleColors = useMemo(
    () => (product ? splitLabels(product.color, product.colors) : []),
    [product]
  );
  const articleSizes = useMemo(
    () => (product ? splitLabels(product.size, product.sizes) : []),
    [product]
  );
  const articleRows = useMemo(() => (product ? stockRows(product) : []), [product]);
  const colorKey = articleColors.join("\0");
  const sizeKey = articleSizes.join("\0");
  const related = relatedStyles(product, products, 4);
  const margin = product ? product.salePrice - product.costPrice : 0;
  const marginPct = product?.salePrice ? Math.round((margin / product.salePrice) * 100) : 0;
  const stockCap = Math.max(product?.lowStockThreshold ?? 5, 1) * 4;
  const stockFill = product ? Math.min(100, Math.round((product.stock / stockCap) * 100)) : 0;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveImage(0);
  }, [id, selectedColor]);

  useEffect(() => {
    setSelectedColor(articleColors.length === 1 ? articleColors[0] : "");
    setSelectedSize(articleSizes.length === 1 ? articleSizes[0] : "");
  }, [product?.id, colorKey, sizeKey, articleColors, articleSizes]);

  const sizeInStock = (size) => {
    const color = selectedColor.trim().toLowerCase();
    const scoped = articleRows.filter(
      (row) => !color || row.color.toLowerCase() === color
    );
    if (!scoped.length) return (product?.stock ?? 0) > 0;
    return scoped.some((row) => row.size.toLowerCase() === size.toLowerCase() && row.stock > 0);
  };

  const copyValue = async (value, label) => {
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`${label} · ${value}`);
    } catch {
      toast.message(String(value));
    }
  };

  const addToSale = () => {
    if (!product) return;
    const rows = stockRows(product);
    if (rows.length > 1) {
      toast.message(t("quickSale.pickOnQuickSale"));
      router.push(ROUTES.quickSale);
      return;
    }
    const pick = rows[0];
    const available = pick ? pick.stock : product.stock;
    if (available <= 0 && !allowNegativeStock) {
      toast.error(t("pos.outOfStock"));
      return;
    }
    useCartStore.getState().addProduct(
      product,
      role,
      pick ? { color: pick.color, size: pick.size, stock: pick.stock } : undefined
    );
    toast.success(t("products.addedToSale"));
    router.push(ROUTES.pos);
  };

  if (!product) {
    return (
      <div>
        <Button variant="ghost" className="mb-4" onClick={() => router.push(ROUTES.products)}>
          <ArrowLeft className="h-4 w-4" />
          {t("products.back")}
        </Button>
        <EmptyState icon={Package} title={t("products.notFound")} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={product.name}
        subtitle={`${product.articleNumber} · ${category?.name ?? ""}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => router.push(ROUTES.products)}>
              <ArrowLeft className="h-4 w-4" />
              {t("products.back")}
            </Button>
            {allowedSale ? (
              <Button onClick={addToSale}>
                <ShoppingBag className="h-4 w-4" />
                {t("products.addToSale")}
              </Button>
            ) : null}
            {allowedManage ? (
              <>
                <Button variant="outline" onClick={() => setEditing(product.id)}>
                  <Pencil className="h-4 w-4" />
                  {t("common.edit")}
                </Button>
                <Button variant="outline" className="text-error" onClick={() => setDeleting(true)}>
                  <Trash2 className="h-4 w-4" />
                  {t("common.delete")}
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(280px,420px)_minmax(0,1fr)] xl:grid-cols-[minmax(320px,480px)_minmax(0,1fr)]">
        <section>
          <div className="relative h-[min(68vh,560px)] overflow-hidden rounded-[16px] border border-border bg-surface-2">
            {gallery[activeImage] ?? gallery[0] ? (
              <GalleryImage
                src={gallery[activeImage] ?? gallery[0]}
                alt={selectedColor ? `${product.name} ${selectedColor}` : product.name}
                priority
                sizes="(max-width: 1024px) 100vw, 480px"
              />
            ) : null}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent p-4">
              <div className="flex flex-wrap items-center gap-2">
                <StockBadge
                  status={status}
                  labels={{ in: t("inventory.in"), low: t("inventory.low"), out: t("inventory.out") }}
                />
                <Badge tone={product.status === "active" ? "success" : "muted"}>
                  {t(`common.${product.status === "active" ? "active" : "disabled"}`)}
                </Badge>
                <Badge tone="accent">{product.brand}</Badge>
              </div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {gallery.map((src, index) => (
              <button
                key={`${src}-${index}`}
                type="button"
                onClick={() => setActiveImage(index)}
                className={cn(
                  "relative aspect-square overflow-hidden rounded-[10px] border",
                  index === activeImage ? "border-brand ring-2 ring-brand/30" : "border-border"
                )}
              >
                <GalleryImage src={src} alt="" sizes="120px" />
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              {category?.name} · {t("products.sku")} {product.articleNumber}
            </p>
            <p className="mt-3 text-sm leading-6 text-secondary">{product.description}</p>
          </div>

          <div className="rounded-[14px] border border-border bg-surface p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted">{t("products.sale")}</p>
            <p
              className={cn(
                "mt-1 font-display text-4xl tracking-wide",
                priceMarginClass(product.salePrice, product.costPrice, { canView: showProfit })
              )}
            >
              {formatMoney(product.salePrice, currency)}
            </p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-secondary">
              {showCost ? (
                <span>
                  {t("products.cost")}: {formatMoney(product.costPrice, currency)}
                </span>
              ) : null}
              {showProfit ? (
                <span className={profitToneClass(margin)}>
                  {t("products.margin")}: {formatMoney(margin, currency)} ({marginPct}%)
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {allowedSale ? (
              <Button className="min-w-40 flex-1" onClick={addToSale}>
                <ShoppingBag className="h-4 w-4" />
                {t("products.addToSale")}
              </Button>
            ) : null}
            {allowedManage ? (
              <Button variant="outline" onClick={() => setEditing(product.id)}>
                <Pencil className="h-4 w-4" />
                {t("common.edit")}
              </Button>
            ) : null}
          </div>

          {articleColors.length ? (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                {t("products.selectColor")}
              </p>
              <div className="flex flex-wrap gap-2">
                {articleColors.map((color) => {
                  const selected = selectedColor.toLowerCase() === color.toLowerCase();
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSelectedColor(color)}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
                        selected ? "border-brand bg-brand-soft" : "border-border hover:bg-surface-2"
                      )}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/20"
                        style={{ background: colorHex(color) }}
                      />
                      {color}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {articleSizes.length ? (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                {t("products.selectSize")}
              </p>
              <div className="flex flex-wrap gap-2">
                {articleSizes.map((size) => {
                  const selected = selectedSize.toLowerCase() === size.toLowerCase();
                  const available = sizeInStock(size);
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={cn(
                        "min-w-12 rounded-[10px] border px-3 py-2 text-sm font-medium",
                        selected ? "border-brand bg-brand text-on-brand" : "border-border hover:bg-surface-2",
                        !available && !selected && "opacity-50"
                      )}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <StockMatrix product={product} t={t} />

          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-medium">{t("products.unitsOnHand")}</span>
              <span className="font-display text-lg">{product.stock}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div
                className={cn(
                  "h-full rounded-full",
                  status === "out" ? "bg-error" : status === "low" ? "bg-warning" : "bg-success"
                )}
                style={{ width: `${status === "out" ? 6 : stockFill}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-muted">
              {t("products.lowAt")} {product.lowStockThreshold}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Fact label={t("products.article")} value={product.articleNumber} mono />
            <Fact label={t("products.barcode")} value={product.barcode} mono />
            <Fact label={t("products.color")} value={product.color} />
            <Fact label={t("products.size")} value={product.size} />
            <Fact label={t("products.brand")} value={product.brand} />
            <Fact label={t("common.status")} value={formatDate(product.updatedAt)} />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => copyValue(product.articleNumber, t("products.article"))}
            >
              <Copy className="h-4 w-4" />
              {t("products.copyArticle")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => copyValue(product.barcode, t("products.barcode"))}>
              <Copy className="h-4 w-4" />
              {t("products.copyBarcode")}
            </Button>
          </div>
        </section>
      </div>

      {variants.length > 1 ? (
        <Card className="mt-6">
          <CardHeader title={t("products.variants")} subtitle={t("products.variantsHint")} />
          <div className="grid gap-2 sm:grid-cols-2">
            {variants.map((item) => {
              const itemStatus = stockStatus(item);
              const selected = item.id === product.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => router.push(productPath(item.id))}
                  className={cn(
                    "flex items-center gap-3 rounded-[12px] border p-3 text-start",
                    selected ? "border-brand bg-brand-soft" : "border-border hover:bg-surface-2"
                  )}
                >
                  <ProductThumb product={item} className="h-14 w-14 shrink-0 rounded-lg" sizes="56px" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {item.color} · {item.size}
                    </p>
                    <p className="font-mono text-[11px] text-muted">{item.articleNumber}</p>
                    <p
                      className={cn(
                        "mt-1 text-xs",
                        priceMarginClass(item.salePrice, item.costPrice, { canView: showProfit })
                      )}
                    >
                      {formatMoney(item.salePrice, currency)}
                    </p>
                  </div>
                  <StockBadge
                    status={itemStatus}
                    labels={{ in: t("inventory.in"), low: t("inventory.low"), out: t("inventory.out") }}
                  />
                </button>
              );
            })}
          </div>
        </Card>
      ) : null}

      {related.length ? (
        <div className="mt-6">
          <h2 className="mb-3 font-display text-xl tracking-wide">{t("products.related")}</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {related.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => router.push(productPath(item.id))}
                className="card-surface overflow-hidden p-0 text-start hover:border-brand"
              >
                <ProductThumb product={item} className="aspect-[4/5] w-full" sizes="240px" />
                <div className="p-3">
                  <p className="line-clamp-1 text-sm font-semibold">{item.name}</p>
                  <p className="mt-1 text-xs text-secondary">
                    {item.color} · {item.size}
                  </p>
                  <p
                    className={cn(
                      "mt-2 font-display",
                      priceMarginClass(item.salePrice, item.costPrice, { canView: showProfit })
                    )}
                  >
                    {formatMoney(item.salePrice, currency)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <ProductFormModal editing={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("products.deleteTitle")}
        body={t("products.deleteBody")}
        confirmLabel={t("common.delete")}
        danger
        onConfirm={async () => {
          const result = await productService.remove(product.id);
          if (!result.ok) {
            toast.error(t("products.deleteFailed"));
            return;
          }
          toast.success(t("products.deleted"));
          router.push(ROUTES.products);
        }}
      />
    </div>
  );
}
