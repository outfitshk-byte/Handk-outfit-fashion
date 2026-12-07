import { BRAND } from "@/config/brand";
import { productScanCode, barcodePrintValue } from "@/lib/barcode";
import { barcodeSvgMarkup } from "@/lib/barcode-svg";
import { printReceiptDocument } from "@/lib/print-document";

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Driver uses a LARGE page; tiny @page 40×30 was blanking.
 * Place the real 4cm×3cm sticker at TOP-CENTER of that large page
 * so it lands on the physical small label correctly.
 */
function buildLabelDocument(cardsHtml) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Barcode 4x3 top-center</title>
  <style>
    /* Do NOT force 40×30 here — let printer stock define the page. */
    @page {
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #fff;
      color: #000;
      font-family: Helvetica, Arial, sans-serif;
    }
    /* Full driver page; sticker pinned TOP + CENTER */
    .sheet {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      display: flex;
      justify-content: center;   /* horizontal center */
      align-items: flex-start;   /* TOP of the large page */
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      overflow: hidden;
    }
    .sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    /* Physical sticker size: 4 cm × 3 cm */
    .card {
      width: 40mm;
      height: 30mm;
      margin: 0;
      padding: 1.2mm;
      flex: 0 0 auto;
      overflow: hidden;
    }
    .label {
      width: 100%;
      height: 100%;
      border: 0.3mm solid #000;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: #fff;
    }
    .top, .bottom {
      display: flex;
      flex: 0 0 auto;
      width: 100%;
    }
    .top { border-bottom: 0.25mm solid #000; }
    .bottom { border-top: 0.25mm solid #000; }
    .cell {
      flex: 1 1 50%;
      width: 50%;
      padding: 0.55mm 0.7mm;
      font-size: 7px;
      font-weight: 700;
      line-height: 1.1;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      color: #000;
    }
    .cell + .cell { border-left: 0.25mm solid #000; }
    .mid {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 0.4mm;
      text-align: center;
    }
    .mid svg {
      display: block;
      width: 34mm;
      max-width: 100%;
      height: 10mm;
    }
    .code {
      margin-top: 0.35mm;
      font-size: 6.5px;
      font-family: ui-monospace, Menlo, monospace;
      font-weight: 700;
      color: #000;
    }
  </style>
</head>
<body>
${cardsHtml}
</body>
</html>`;
}

function buildOneCard({ brand, article, barcode, color, size }) {
  const code = barcodePrintValue(barcode);
  if (!code) return "";
  const svg = barcodeSvgMarkup(code, { height: 42, width: 1.35 });
  if (!svg) return "";

  return `
    <div class="sheet">
      <div class="card">
        <div class="label">
          <div class="top">
            <div class="cell">${esc(brand || BRAND.shortName)}</div>
            <div class="cell">${esc(article || "")}</div>
          </div>
          <div class="mid">
            ${svg}
            <div class="code">${esc(code)}</div>
          </div>
          <div class="bottom">
            <div class="cell">${esc(color || "—")}</div>
            <div class="cell">${esc(size || "—")}</div>
          </div>
        </div>
      </div>
    </div>`;
}

function runPrint(cards) {
  if (!cards.length) return false;
  printReceiptDocument(buildLabelDocument(cards.join("")));
  return true;
}

export function printProductBarcodes(products, { copies = 1, color, size, barcode } = {}) {
  const list = (Array.isArray(products) ? products : [products]).filter(Boolean);
  if (!list.length) return false;

  const cards = [];
  list.forEach((product) => {
    const code = barcodePrintValue(barcode) || productScanCode(product);
    if (!code) return;
    const count = Math.max(1, Math.min(100, Number(copies) || 1));
    for (let i = 0; i < count; i += 1) {
      const html = buildOneCard({
        brand: BRAND.shortName,
        article: product.articleNumber || product.name,
        barcode: code,
        color: color ?? product.color,
        size: size ?? product.size,
      });
      if (html) cards.push(html);
    }
  });

  return runPrint(cards);
}

export function printBarcodeLabels(entries, { copies = 1 } = {}) {
  const list = (Array.isArray(entries) ? entries : [entries]).filter(Boolean);
  if (!list.length) return false;
  const cards = [];
  list.forEach((entry) => {
    const count = Math.max(1, Math.min(100, Number(copies) || 1));
    for (let i = 0; i < count; i += 1) {
      const html = buildOneCard(entry);
      if (html) cards.push(html);
    }
  });
  return runPrint(cards);
}

export function buildBarcodeLabelHtml(fields) {
  return buildOneCard(fields);
}
