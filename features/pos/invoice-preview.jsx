"use client";

import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReceiptDocument } from "@/features/pos/receipt-document";
import { useI18n } from "@/i18n/provider";
import { useReceiptDownload } from "@/hooks/use-receipt-download";
import { printSaleReceipt } from "@/lib/print-invoice";

export { ReceiptDocument } from "@/features/pos/receipt-document";

/** Single project-wide receipt format (80mm thermal slip). */
export function InvoicePreview({ sale, onPrint }) {
  const { t } = useI18n();
  const { busy, downloadPdf, downloadPng } = useReceiptDownload();
  if (!sale) return null;
  const visibleNode = () => document.getElementById("invoice-print");

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    printSaleReceipt({ sale, t });
  };

  return (
    <div>
      <p className="no-print mb-2 text-xs text-muted">{t("invoice.thermalPrintTip")}</p>
      <div className="overflow-auto rounded-[10px] border border-border bg-white">
        <ReceiptDocument sale={sale} style="thermal" />
      </div>
      <div className="no-print mt-4 flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => downloadPng(sale, { style: "thermal", element: visibleNode() })}
        >
          <Download className="h-4 w-4" />
          {t("invoice.downloadPng")}
        </Button>
        <Button
          disabled={busy}
          onClick={() => downloadPdf(sale, { style: "thermal", element: visibleNode() })}
        >
          <Download className="h-4 w-4" />
          {t("invoice.download")}
        </Button>
        <Button variant="outline" onClick={handlePrint}>
          <Printer className="h-4 w-4" />
          {t("invoice.print")}
        </Button>
      </div>
    </div>
  );
}
