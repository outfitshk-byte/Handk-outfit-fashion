import { BRAND } from "@/config/brand";
import { changeDue } from "@/lib/calculations";
import { formatMoney } from "@/lib/currency";
import { formatDate, formatTime } from "@/lib/format";
import { itemOriginalAmount, itemOriginalPrice, saleReceiptAmounts, saleRefundedTotal } from "@/lib/sales";
import { RECEIPT_POLICY_UR } from "@/lib/receipt-policy";
import { barcodePngDataUrl } from "@/lib/barcode-svg";

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function abs(src) {
  if (!src || typeof window === "undefined") return src || "";
  if (/^(data:|blob:|https?:)/i.test(src)) return src;
  try {
    return new URL(src, window.location.origin).href;
  } catch {
    return src;
  }
}

/**
 * Build a standalone 80mm thermal receipt HTML document for SPEED-X SP-200U.
 * Printed in its own window so the app layout cannot shrink/blank the slip.
 */
export function buildThermalReceiptDocument(sale, settings, labels) {
  const currency = settings.currency || "PKR";
  const receipt = saleReceiptAmounts(sale);
  const change = changeDue(receipt.grandTotal, sale.cashReceived);
  const showOriginal = sale.showOriginalPrice === true;
  const logoSrc = abs(BRAND.thermalLogoSrc || BRAND.logoSrc);

  const items = (sale.items || [])
    .map((item) => {
      const meta = [item.articleNumber, item.color, item.size].filter(Boolean).join(" · ");
      const originalPrice = itemOriginalPrice(item);
      const sellingPrice = Number(item.unitPrice) || 0;
      const original = showOriginal || originalPrice !== sellingPrice
        ? `<div class="muted">${esc(labels.originalPrice)} ${esc(formatMoney(originalPrice, currency))} · ${esc(labels.sellingPrice)} ${esc(formatMoney(item.unitPrice, currency))}</div>`
        : "";
      const returned = item.returnedQty
        ? `<div class="bold">${esc(labels.returned)}: ${esc(item.returnedQty)}</div>`
        : "";
      return `
        <div class="item">
          <div class="bold">${esc(item.name)}</div>
          <div class="muted">${esc(meta)}</div>
          ${original}
          <div class="row">
            <span>${esc(item.quantity)} x ${esc(formatMoney(originalPrice, currency))}</span>
            <span class="bold">${esc(formatMoney(itemOriginalAmount(item), currency))}</span>
          </div>
          ${returned}
        </div>`;
    })
    .join("");

  const cashBlock =
    sale.paymentMethod === "cash"
      ? `<div class="row"><span>${esc(labels.cashReceived)}</span><span>${esc(formatMoney(sale.cashReceived, currency))}</span></div>
         <div class="row"><span>${esc(labels.change)}</span><span>${esc(formatMoney(change, currency))}</span></div>`
      : "";

  const refund =
    saleRefundedTotal(sale) > 0
      ? `<div class="row bold"><span>${esc(labels.refund)}</span><span>${esc(formatMoney(saleRefundedTotal(sale), currency))}</span></div>`
      : "";

  const salesmanCode = sale.salesman?.code || sale.salesmanCode;
  const salesman = `${sale.salesman?.name ?? "-"}${salesmanCode ? ` (${salesmanCode})` : ""}`;
  const invoiceBarcode = barcodePngDataUrl(sale.invoiceNumber, { height: 42, width: 1.35 });
  const barcodeHtml = invoiceBarcode
    ? `<div class="barcode-wrap center">
        <img class="invoice-barcode" src="${esc(invoiceBarcode)}" alt="${esc(sale.invoiceNumber)}" />
        <div class="barcode-caption">${esc(sale.invoiceNumber)}</div>
      </div>`
    : "";

  const policyHtml = RECEIPT_POLICY_UR.map(
    (line) => `<div class="policy-line">• ${esc(line)}</div>`
  ).join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(sale.invoiceNumber || "Receipt")}</title>
  <style>
    /* Receipt ONLY — 80mm roll. Do not use barcode-label stock / 4BARCODE 40×30. */
    @page { size: 80mm auto; margin: 0; }
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 80mm;
      min-width: 80mm;
      background: #fff;
      color: #000;
      font-family: Helvetica, Arial, sans-serif;
    }
    .slip {
      width: 76mm;
      max-width: 76mm;
      margin: 0 auto;
      padding: 3mm 2mm 10mm;
      box-sizing: border-box;
      font-size: 13px;
      line-height: 1.4;
    }
    .center { text-align: center; }
    .logo {
      display: block;
      width: 50mm;
      max-width: 100%;
      height: auto;
      margin: 0 auto 2mm;
      background: #fff;
      image-rendering: crisp-edges;
    }
    .addr, .phone { font-size: 11px; margin: 1px 0 0; }
    .line { border-top: 1px dashed #000; margin: 3mm 0; }
    .thick { border-top: 2px solid #000; margin: 2mm 0; }
    .item { padding: 2mm 0; border-bottom: 1px dashed #000; }
    .row { display: flex; justify-content: space-between; gap: 4px; margin-top: 1px; }
    .bold { font-weight: 700; }
    .muted { font-size: 12px; }
    .total { font-size: 17px; font-weight: 700; margin-top: 2mm; }
    .barcode-wrap { margin: 2mm 0 1.5mm; }
    .invoice-barcode {
      display: block;
      margin: 0 auto;
      width: 62mm;
      max-width: 100%;
      height: 12mm;
      object-fit: fill;
      background: #fff;
    }
    .barcode-caption { font-size: 11px; margin-top: 1mm; letter-spacing: 0.4px; }
    .policy {
      margin-top: 4mm;
      direction: rtl;
      text-align: right;
      font-family: "Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", "Noto Naskh Arabic", "Segoe UI", Tahoma, sans-serif;
      font-size: 13px;
      font-weight: 400;
      line-height: 2.5;
    }
    .policy-line { margin: 1.8mm 0; }
  </style>
</head>
<body>
  <div class="slip">
    ${
      settings.receiptShowLogo !== false
        ? `<img class="logo" src="${esc(logoSrc)}" alt="${esc(BRAND.logoAlt)}" />`
        : ""
    }
    <p class="addr center">${esc(BRAND.address)}</p>
    <p class="phone center">${esc(BRAND.phone)}</p>
    <div class="line"></div>
    <div>${esc(labels.number)}: <span class="bold">${esc(sale.invoiceNumber)}</span></div>
    <div>${esc(labels.date)}: ${esc(formatDate(sale.createdAt))} ${esc(formatTime(sale.createdAt))}</div>
    <div>${esc(labels.billedBy)}: ${esc(sale.cashier?.name ?? "-")}</div>
    <div>${esc(labels.servedBy)}: ${esc(salesman)}</div>
    <div class="line"></div>
    ${items}
    <div class="thick"></div>
    <div class="row"><span>${esc(labels.subtotal)}</span><span>${esc(formatMoney(receipt.receiptSubtotal, currency))}</span></div>
    <div class="row"><span>${esc(labels.discount)}</span><span>${esc(formatMoney(receipt.receiptDiscount, currency))}</span></div>
    <div class="row total"><span>${esc(labels.grandTotal)}</span><span>${esc(formatMoney(receipt.grandTotal, currency))}</span></div>
    ${refund}
    <div class="row"><span>${esc(labels.payment)}</span><span>${esc(labels.paymentMethod || sale.paymentMethod)}</span></div>
    ${cashBlock}
    <div class="line"></div>
    ${barcodeHtml}
    <div class="policy" lang="ur">${policyHtml}</div>
  </div>
</body>
</html>`;
}
