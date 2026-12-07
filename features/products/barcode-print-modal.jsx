"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Printer, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { BarcodeLabelPreview } from "@/components/barcode/label-preview";
import { useI18n } from "@/i18n/provider";
import { productService } from "@/services/product.service";
import { generateProductBarcode, productScanCode } from "@/lib/barcode";
import { printProductBarcodes } from "@/lib/print-barcode";
import { BRAND } from "@/config/brand";
import { splitLabels } from "@/lib/variants";
import { Select } from "@/components/ui/select";

export function BarcodePrintModal({ product, open, onOpenChange }) {
  const { t } = useI18n();
  const colors = splitLabels(product?.color, product?.colors);
  const sizes = splitLabels(product?.size, product?.sizes);
  const [copies, setCopies] = useState("1");
  const [code, setCode] = useState(() => productScanCode(product));
  const [color, setColor] = useState(() => colors[0] || product?.color || "");
  const [size, setSize] = useState(() => sizes[0] || product?.size || "");

  if (!product) return null;

  const saveCode = (nextCode) => {
    const cleaned = String(nextCode || "").trim();
    if (!cleaned) {
      toast.error(t("products.barcodePrintFailed"));
      return null;
    }
    const saved = productService.update(product.id, { barcode: cleaned });
    setCode(cleaned);
    return saved;
  };

  const generate = () => {
    const next = generateProductBarcode(product.articleNumber || product.name);
    saveCode(next);
    toast.success(`${t("products.barcodeGenerated")}: ${next}`);
  };

  const print = () => {
    const saved = saveCode(code || productScanCode(product));
    if (!saved) return;
    const ok = printProductBarcodes(saved, {
      copies: Math.max(1, Math.min(100, Number(copies) || 1)),
      color,
      size,
      barcode: String(code || "").trim(),
    });
    if (ok) {
      toast.success(t("products.barcodePrinted"));
      onOpenChange?.(false);
    } else {
      toast.error(t("products.barcodePrintFailed"));
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("products.barcodePanel")}
      description={t("barcodes.sizeHint")}
    >
      <div className="space-y-4">
        <div className="flex justify-center bg-[#f3f3f3] py-4">
          <BarcodeLabelPreview
            brand={BRAND.shortName}
            article={product.articleNumber}
            barcode={code}
            color={color}
            size={size}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("products.color")}>
            {colors.length > 1 ? (
              <Select value={color} onChange={(e) => setColor(e.target.value)}>
                {colors.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            ) : (
              <Input value={color} onChange={(e) => setColor(e.target.value)} />
            )}
          </Field>
          <Field label={t("products.size")}>
            {sizes.length > 1 ? (
              <Select value={size} onChange={(e) => setSize(e.target.value)}>
                {sizes.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            ) : (
              <Input value={size} onChange={(e) => setSize(e.target.value)} />
            )}
          </Field>
        </div>

        <Field label={`${t("products.barcode")} (${t("products.barcodeManual")})`}>
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="font-mono"
            placeholder={t("products.barcodePlaceholder")}
          />
        </Field>

        <Field label={t("products.barcodeCopies")}>
          <Input
            type="number"
            min={1}
            max={100}
            value={copies}
            onChange={(e) => setCopies(e.target.value)}
            className="w-28"
          />
        </Field>

        <p className="text-[11px] text-muted">{t("barcodes.printTip")}</p>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={generate}>
            <RefreshCw className="h-4 w-4" />
            {t("products.generateBarcode")}
          </Button>
          <Button type="button" onClick={print}>
            <Printer className="h-4 w-4" />
            {t("products.printBarcode")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
