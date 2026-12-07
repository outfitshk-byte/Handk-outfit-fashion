"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { productService } from "@/services/product.service";
import { categoryService } from "@/services/category.service";
import { productSchema } from "@/schemas/forms";
import { canViewCostPrice } from "@/lib/permissions";
import { generateProductBarcode } from "@/lib/barcode";
import { cn } from "@/lib/utils";
import { editableMatrix, groupedStock, matrixFor, totalStock } from "@/lib/variants";

const COLOR_PRESETS = ["Black", "White", "Navy", "Charcoal", "Brown", "Olive", "Grey", "Beige", "Maroon", "Burgundy", "Camel", "Ivory"];
const SIZE_PRESETS = ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "One Size"];
const empty = {
  name: "",
  articleNumber: "",
  barcode: "",
  categoryId: "cat_shirts",
  brand: "H&K",
  color: "Black",
  size: "M",
  costPrice: 0,
  salePrice: 0,
  stock: 0,
  lowStockThreshold: 5,
  description: "",
  status: "active",
};

function splitList(value, list) {
  if (Array.isArray(list) && list.length) return list.map((item) => String(item).trim()).filter(Boolean);
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function uniqueLabels(items) {
  const seen = new Set();
  const next = [];
  for (const item of items) {
    const label = String(item || "").trim().replace(/\s+/g, " ");
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    next.push(label);
  }
  return next;
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode"));
      img.onload = () => {
        const max = 960;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function MultiValueField({ label, hint, placeholder, addLabel, values, suggestions, onChange, error }) {
  const [draft, setDraft] = useState("");

  const add = (raw) => {
    const labelText = String(raw || "").trim().replace(/\s+/g, " ");
    if (!labelText) return;
    onChange(uniqueLabels([...values, labelText]));
    setDraft("");
  };

  const remove = (item) => {
    onChange(values.filter((value) => value.toLowerCase() !== item.toLowerCase()));
  };

  const selected = new Set(values.map((value) => value.toLowerCase()));

  return (
    <Field label={label} error={error}>
      <div className="flex gap-2">
        <Input
          value={draft}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(draft);
            }
          }}
        />
        <Button type="button" variant="outline" onClick={() => add(draft)}>
          {addLabel}
        </Button>
      </div>
      <p className="mt-1.5 text-[11px] text-muted">{hint}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {suggestions.map((item) => {
          const on = selected.has(item.toLowerCase());
          return (
            <button
              key={item}
              type="button"
              onClick={() => (on ? remove(item) : add(item))}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs",
                on ? "border-brand bg-brand text-on-brand" : "border-border bg-surface hover:bg-surface-2"
              )}
            >
              {item}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

export function ProductFormModal({ editing, onClose, onSaved }) {
  const { t } = useI18n();
  const role = useAuthStore((s) => s.user?.role);
  const products = useDataStore((s) => s.products);
  const sales = useDataStore((s) => s.sales);
  const categories = useDataStore((s) => s.categories);
  const showCost = canViewCostPrice(role);
  const fileRef = useRef(null);
  const [colors, setColors] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [cells, setCells] = useState([]);
  const [unsplitHint, setUnsplitHint] = useState(false);
  const [images, setImages] = useState([]);
  const [colorImages, setColorImages] = useState([]);
  const imageColorRef = useRef("");
  const [colorError, setColorError] = useState("");
  const [sizeError, setSizeError] = useState("");
  const [categoryDraft, setCategoryDraft] = useState("");
  const [existingId, setExistingId] = useState(null);
  const form = useForm({
    resolver: zodResolver(productSchema),
    defaultValues: empty,
  });

  const fillFromProduct = (current) => {
    if (!current) return;
    form.reset(current);
    const nextColors = splitList(current.color, current.colors);
    const nextSizes = splitList(current.size, current.sizes);
    setColors(nextColors);
    setSizes(nextSizes);
    setCells(editableMatrix(current, nextColors, nextSizes));
    setUnsplitHint(
      !(Array.isArray(current.variants) && current.variants.length) &&
        nextColors.length * nextSizes.length > 1 &&
        Number(current.stock) > 0
    );
    const uploaded = [...(current.images ?? [])];
    if (current.image && !uploaded.includes(current.image)) uploaded.unshift(current.image);
    setImages(uploaded.filter((src) => src && !String(src).startsWith("/products/")));
    setColorImages(
      (Array.isArray(current.colorImages) ? current.colorImages : [])
        .map((row) => ({ color: String(row.color || "").trim(), image: row.image || "" }))
        .filter((row) => row.color && row.image)
    );
    setColorError("");
    setSizeError("");
  };

  const loadArticle = (raw) => {
    if (editing !== "new") return;
    const query = String(raw || "").trim();
    if (!query) {
      setExistingId(null);
      return;
    }
    const found = productService.findByArticle(query);
    if (!found) {
      if (existingId) {
        form.reset({ ...empty, articleNumber: query });
        setColors([]);
        setSizes([]);
        setCells([]);
        setUnsplitHint(false);
        setImages([]);
        setColorImages([]);
        setColorError("");
        setSizeError("");
      }
      setExistingId(null);
      return;
    }
    setExistingId(found.id);
    fillFromProduct(found);
    form.setValue("articleNumber", found.articleNumber);
  };

  useEffect(() => {
    if (!editing) return;
    if (editing === "new") {
      form.reset(empty);
      setColors([]);
      setSizes([]);
      setCells([]);
      setUnsplitHint(false);
      setImages([]);
      setColorImages([]);
      setColorError("");
      setSizeError("");
      setCategoryDraft("");
      setExistingId(null);
      return;
    }
    setExistingId(null);
    setCategoryDraft("");
    const current = productService.get(editing);
    if (!current) {
      form.reset(empty);
      return;
    }
    fillFromProduct(current);
  }, [editing, form]);

  useEffect(() => {
    form.setValue("stock", totalStock(cells));
  }, [cells, form]);

  const colorSuggestions = useMemo(
    () => uniqueLabels([...COLOR_PRESETS, ...products.flatMap((product) => splitList(product.color, product.colors)), ...colors]),
    [products, colors]
  );
  const sizeSuggestions = useMemo(
    () => uniqueLabels([...SIZE_PRESETS, ...products.flatMap((product) => splitList(product.size, product.sizes)), ...sizes]),
    [products, sizes]
  );

  const onSubmit = (values) => {
    if (!colors.length) {
      setColorError(t("products.needColor"));
      return;
    }
    if (!sizes.length) {
      setSizeError(t("products.needSize"));
      return;
    }
    const targetId = editing === "new" ? existingId : editing;
    const taken = products.some(
      (p) =>
        p.articleNumber.toLowerCase() === values.articleNumber.toLowerCase() &&
        p.id !== targetId
    );
    if (taken) {
      toast.error(t("validation.articleTaken"));
      return;
    }
    const photos = colors
      .map((color) => ({
        color,
        image: colorImages.find((row) => row.color.toLowerCase() === color.toLowerCase())?.image || "",
      }))
      .filter((row) => row.image);
    const barcode =
      String(values.barcode || "").trim() || generateProductBarcode(values.articleNumber);
    const payload = {
      ...values,
      barcode,
      color: colors.join(", "),
      size: sizes.join(", "),
      colors,
      sizes,
      variants: cells,
      stock: totalStock(cells),
      colorImages: photos,
      images: photos.length ? photos.map((row) => row.image) : images,
      image: photos[0]?.image ?? images[0] ?? null,
    };
    const saved = targetId ? productService.update(targetId, payload) : productService.create(payload);
    toast.success(targetId ? t("products.updated") : t("products.created"));
    onClose?.();
    onSaved?.(saved);
  };

  const productId = editing === "new" ? existingId : editing;

  const colorHasSales = (color) => {
    if (!productId) return false;
    const key = String(color || "").trim().toLowerCase();
    return sales.some((sale) =>
      (sale.items ?? []).some(
        (item) => item.productId === productId && String(item.color || "").trim().toLowerCase() === key
      )
    );
  };

  const photoFor = (color) =>
    colorImages.find((row) => row.color.toLowerCase() === String(color || "").toLowerCase())?.image || "";

  const setPhoto = (color, image) => {
    setColorImages((current) => {
      const rest = current.filter((row) => row.color.toLowerCase() !== color.toLowerCase());
      return image ? [...rest, { color, image }] : rest;
    });
  };

  const addColorPhoto = async (fileList) => {
    const file = [...(fileList ?? [])].find((item) => item.type.startsWith("image/"));
    const color = imageColorRef.current;
    if (!file || !color) {
      toast.error(t("products.imageFailed"));
      return;
    }
    try {
      setPhoto(color, await compressImage(file));
    } catch {
      toast.error(t("products.imageFailed"));
    }
  };

  return (
    <Modal
      open={Boolean(editing)}
      onOpenChange={(open) => !open && onClose?.()}
      title={editing === "new" && !existingId ? t("products.create") : t("products.edit")}
      wide
    >
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)}>
        <Field
          className="sm:col-span-2"
          label={t("products.article")}
          error={form.formState.errors.articleNumber ? t(form.formState.errors.articleNumber.message) : ""}
        >
          <Input
            {...form.register("articleNumber", {
              onBlur: (event) => loadArticle(event.target.value),
            })}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || editing !== "new") return;
              event.preventDefault();
              loadArticle(event.currentTarget.value);
            }}
          />
          <p className="mt-1.5 text-[11px] text-muted">{t("products.articleHint")}</p>
          {existingId ? <p className="mt-1 text-sm text-success">{t("products.articleExists")}</p> : null}
        </Field>
        <Field
          label={t("products.name")}
          error={form.formState.errors.name ? t(form.formState.errors.name.message) : ""}
        >
          <Input {...form.register("name")} />
        </Field>
        <Field
          label={t("products.barcode")}
          error={form.formState.errors.barcode ? t(form.formState.errors.barcode.message) : ""}
        >
          <div className="flex gap-2">
            <Input
              {...form.register("barcode")}
              className="min-w-0 flex-1 font-mono"
              placeholder={t("products.barcodePlaceholder")}
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => {
                const article = form.getValues("articleNumber");
                const code = generateProductBarcode(article);
                form.setValue("barcode", code, { shouldDirty: true, shouldValidate: true });
                toast.success(t("products.barcodeGenerated"));
              }}
            >
              {t("products.generateBarcode")}
            </Button>
          </div>
          <p className="mt-1.5 text-[11px] text-muted">{t("products.barcodeFieldHint")}</p>
        </Field>
        <Field
          label={t("products.brand")}
          error={form.formState.errors.brand ? t(form.formState.errors.brand.message) : ""}
        >
          <Input {...form.register("brand")} />
        </Field>
        <MultiValueField
          label={t("products.color")}
          hint={t("products.colorsHint")}
          placeholder={t("products.colorPlaceholder")}
          addLabel={t("products.addValue")}
          values={colors}
          suggestions={colorSuggestions}
          error={colorError}
          onChange={(next) => {
            const removed = colors.filter(
              (color) => !next.some((item) => item.toLowerCase() === color.toLowerCase())
            );
            const blocked = removed.filter((color) => colorHasSales(color));
            const kept = blocked.length ? uniqueLabels([...next, ...blocked]) : next;
            if (blocked.length) toast.error(t("products.colorHasSales"));
            setColors(kept);
            setCells((prev) => matrixFor(kept, sizes, prev));
            setColorImages((current) =>
              current.filter((row) => kept.some((color) => color.toLowerCase() === row.color.toLowerCase()))
            );
            setColorError("");
            form.setValue("color", kept[0] || "Black");
          }}
        />
        <MultiValueField
          label={t("products.size")}
          hint={t("products.sizesHint")}
          placeholder={t("products.sizePlaceholder")}
          addLabel={t("products.addValue")}
          values={sizes}
          suggestions={sizeSuggestions}
          error={sizeError}
          onChange={(next) => {
            setSizes(next);
            setCells((prev) => matrixFor(colors, next, prev));
            setSizeError("");
            form.setValue("size", next[0] || "M");
          }}
        />
        <Field label={t("products.category")}>
          <Select {...form.register("categoryId")}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <div className="mt-2 flex gap-2">
            <Input
              value={categoryDraft}
              placeholder={t("products.categoryPlaceholder")}
              onChange={(event) => setCategoryDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                const created = categoryService.create(categoryDraft);
                if (!created) return;
                form.setValue("categoryId", created.id, { shouldValidate: true });
                setCategoryDraft("");
                toast.success(`${t("products.categoryAdded")} · ${created.name}`);
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const created = categoryService.create(categoryDraft);
                if (!created) return;
                form.setValue("categoryId", created.id, { shouldValidate: true });
                setCategoryDraft("");
                toast.success(`${t("products.categoryAdded")} · ${created.name}`);
              }}
            >
              {t("products.addValue")}
            </Button>
          </div>
          <p className="mt-1.5 text-[11px] text-muted">{t("products.categoryHint")}</p>
        </Field>
        <Field label={t("products.status")}>
          <Select {...form.register("status")}>
            <option value="active">{t("common.active")}</option>
            <option value="disabled">{t("common.disabled")}</option>
          </Select>
        </Field>
        {showCost ? (
          <Field label={t("products.cost")}>
            <Input type="number" {...form.register("costPrice")} />
          </Field>
        ) : null}
        <Field label={t("products.sale")}>
          <Input type="number" {...form.register("salePrice")} />
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1 text-sm text-secondary">{t("products.stockByVariant")}</p>
          <p className="text-[11px] text-muted">{t("products.stockByVariantHint")}</p>
          {unsplitHint ? <p className="mt-1 text-[11px] text-warning">{t("products.unsplitHint")}</p> : null}
          {colors.length && sizes.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[280px] text-sm">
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
                  {colors.map((color) => {
                    const rowTotal = cells
                      .filter((cell) => cell.color === color)
                      .reduce((sum, cell) => sum + (Number(cell.stock) || 0), 0);
                    return (
                      <tr key={color}>
                        <td className="px-2 py-1 font-medium">{color}</td>
                        {sizes.map((size) => {
                          const cell = cells.find((item) => item.color === color && item.size === size);
                          return (
                            <td key={`${color}-${size}`} className="px-2 py-1">
                              <Input
                                type="number"
                                min={0}
                                className="h-9 w-20"
                                value={cell?.stock ?? 0}
                                onChange={(event) => {
                                  const stock = Math.max(0, Math.floor(Number(event.target.value) || 0));
                                  setCells((prev) =>
                                    prev.map((item) =>
                                      item.color === color && item.size === size ? { ...item, stock } : item
                                    )
                                  );
                                  setUnsplitHint(false);
                                }}
                              />
                            </td>
                          );
                        })}
                        <td className="px-2 py-1 font-semibold">{rowTotal}</td>
                      </tr>
                    );
                  })}
                  <tr>
                    <td className="px-2 py-1 text-muted">{t("products.stockTotal")}</td>
                    {sizes.map((size) => (
                      <td key={size} className="px-2 py-1 font-semibold">
                        {groupedStock(cells, "size").find((item) => item.label === size)?.stock ?? 0}
                      </td>
                    ))}
                    <td className="px-2 py-1 font-display text-base">{totalStock(cells)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">{t("products.stockNeedsVariant")}</p>
          )}
        </div>
        <Field label={t("products.threshold")}>
          <Input type="number" {...form.register("lowStockThreshold")} />
        </Field>
        <Field label={t("products.images")} className="sm:col-span-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              addColorPhoto(event.target.files);
              event.target.value = "";
            }}
          />
          <p className="text-[11px] text-muted">{t("products.imagesHint")}</p>
          {colors.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[280px] text-sm">
                <thead>
                  <tr>
                    <th className="px-2 py-1 text-start text-[11px] uppercase text-muted">{t("products.color")}</th>
                    <th className="px-2 py-1 text-start text-[11px] uppercase text-muted">{t("products.image")}</th>
                    <th className="px-2 py-1 text-start text-[11px] uppercase text-muted">{t("products.stockTotal")}</th>
                  </tr>
                </thead>
                <tbody>
                  {colors.map((color) => {
                    const photo = photoFor(color);
                    const rowTotal = cells
                      .filter((cell) => cell.color.toLowerCase() === color.toLowerCase())
                      .reduce((sum, cell) => sum + (Number(cell.stock) || 0), 0);
                    return (
                      <tr key={color}>
                        <td className="px-2 py-2 font-medium">{color}</td>
                        <td className="px-2 py-2">
                          <div className="flex items-center gap-2">
                            {photo ? (
                              <span className="relative h-12 w-12 overflow-hidden rounded-[8px] border border-border">
                                <img src={photo} alt={color} className="h-full w-full object-cover" />
                              </span>
                            ) : (
                              <span className="flex h-12 w-12 items-center justify-center rounded-[8px] border border-dashed border-border text-muted">
                                <ImagePlus className="h-4 w-4" />
                              </span>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                imageColorRef.current = color;
                                fileRef.current?.click();
                              }}
                            >
                              {photo ? t("products.addImages") : t("products.addImages")}
                            </Button>
                            {photo ? (
                              <button
                                type="button"
                                aria-label={t("products.removeImage")}
                                className="text-error"
                                onClick={() => setPhoto(color, "")}
                              >
                                <X className="h-4 w-4" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-2 py-2 font-semibold">{rowTotal}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">{t("products.needColor")}</p>
          )}
        </Field>
        <Field label={t("products.description")} className="sm:col-span-2">
          <Textarea className="sm:col-span-2" {...form.register("description")} />
        </Field>
        <div className="sm:col-span-2 flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={() => onClose?.()}>
            {t("common.cancel")}
          </Button>
          <Button type="submit">{t("common.save")}</Button>
        </div>
      </form>
    </Modal>
  );
}
