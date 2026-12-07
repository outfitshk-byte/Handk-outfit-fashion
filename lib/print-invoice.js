import { useSettingsStore } from "@/store/settings.store";
import { buildThermalReceiptDocument } from "@/lib/thermal-receipt-html";
import { printReceiptDocument } from "@/lib/print-document";
import { receiptLabels } from "@/lib/download-receipt";

/** Always prints the 80mm thermal receipt (NOT the 40×30 barcode label). */
export function printSaleReceipt({ sale, t }) {
  if (typeof document === "undefined" || !sale || typeof t !== "function") return;
  const settings = useSettingsStore.getState().settings;
  const labels = {
    ...receiptLabels(t, sale.paymentMethod),
    originalPrice: t("sales.originalPrice"),
    sellingPrice: t("sales.sellingPrice"),
    returned: t("sales.returned"),
    refund: t("sales.refund"),
  };
  printReceiptDocument(buildThermalReceiptDocument(sale, settings, labels));
}

/** Back-compat — always thermal when sale+t provided via printSaleReceipt. */
export function printInvoice() {
  // Prefer printSaleReceipt({ sale, t }). Kept so old imports do not crash.
  console.warn("printInvoice() is deprecated. Use printSaleReceipt({ sale, t }).");
}
