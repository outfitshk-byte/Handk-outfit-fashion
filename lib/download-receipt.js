import { BRAND } from "@/config/brand";
import { changeDue } from "@/lib/calculations";
import { formatMoney } from "@/lib/currency";
import { formatDate, formatTime } from "@/lib/format";
import { itemOriginalAmount, itemOriginalPrice, saleReceiptAmounts } from "@/lib/sales";

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function ascii(text) {
  const str = String(text);
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) bytes[i] = str.charCodeAt(i) & 0xff;
  return bytes;
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  parts.forEach((part) => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

function dataUrlToBytes(dataUrl) {
  const b64 = dataUrl.split(",")[1] || "";
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function pdfEscape(text) {
  return String(text ?? "")
    .replace(/[—–]/g, "-")
    .replace(/[^\x09\x20-\x7E]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapLine(text, max = 42) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  words.forEach((word) => {
    const next = current ? `${current} ${word}` : word;
    if (next.length > max) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = next;
    }
  });
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function assemblePdf(objectBodies) {
  const parts = [ascii("%PDF-1.4\n")];
  const offsets = [0];
  let size = parts[0].length;
  objectBodies.forEach((body, index) => {
    offsets.push(size);
    const prefix = ascii(`${index + 1} 0 obj\n`);
    const suffix = ascii("\nendobj\n");
    const bodyBytes = body instanceof Uint8Array ? body : ascii(body);
    parts.push(prefix, bodyBytes, suffix);
    size += prefix.length + bodyBytes.length + suffix.length;
  });
  const xrefAt = size;
  let xref = `xref\n0 ${objectBodies.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    xref += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const tail = ascii(
    `${xref}trailer\n<< /Size ${objectBodies.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`
  );
  return new Blob([concatBytes([...parts, tail])], { type: "application/pdf" });
}

function jpegToPdfBlob(dataUrl, pixelWidth, pixelHeight, thermal) {
  const jpeg = dataUrlToBytes(dataUrl);
  const pageWidth = thermal ? 226.77 : 595.28;
  const margin = thermal ? 10 : 28;
  const imgWidth = pageWidth - margin * 2;
  const imgHeight = (pixelHeight / Math.max(pixelWidth, 1)) * imgWidth;
  const pageHeight = thermal ? imgHeight + margin * 2 : Math.max(841.89, imgHeight + margin * 2);
  const x = margin;
  const y = pageHeight - margin - imgHeight;
  const stream = `q\n${imgWidth.toFixed(2)} 0 0 ${imgHeight.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ`;
  const imageObject = concatBytes([
    ascii(
      `<< /Type /XObject /Subtype /Image /Width ${Math.round(pixelWidth)} /Height ${Math.round(pixelHeight)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
    ),
    jpeg,
    ascii("\nendstream"),
  ]);
  return assemblePdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
    imageObject,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ]);
}

function textReceiptPdf(sale, settings, labels, thermal) {
  const currency = settings.currency || "PKR";
  const receipt = saleReceiptAmounts(sale);
  const change = changeDue(receipt.grandTotal, sale.cashReceived);
  const pageWidth = thermal ? 226.77 : 595.28;
  const margin = thermal ? 16 : 48;
  const fontSize = thermal ? 8 : 11;
  const leading = thermal ? 11 : 15;
  const maxChars = thermal ? 34 : 78;
  const lines = [];
  const add = (text = "", size = fontSize) => {
    wrapLine(text, maxChars).forEach((line) => lines.push({ text: line, size }));
  };

  add(settings.companyName || BRAND.name, thermal ? 11 : 16);
  if (!thermal) {
    add(BRAND.address);
    add(`${BRAND.phone}  ${BRAND.email}`);
  }
  add("");
  add(`${labels.number}: ${sale.invoiceNumber}`);
  add(`${labels.date}: ${formatDate(sale.createdAt)} ${formatTime(sale.createdAt)}`);
  add(`${labels.billedBy}: ${sale.cashier?.name ?? "—"}`);
  add(`${labels.servedBy}: ${sale.salesman?.name ?? "—"}`);
  add("-".repeat(Math.min(maxChars, 42)));
  (sale.items || []).forEach((item) => {
    add(item.name);
    add(`${item.articleNumber}  ${item.color} / ${item.size}`);
    add(
      `${item.quantity} x ${formatMoney(itemOriginalPrice(item), currency)} = ${formatMoney(itemOriginalAmount(item), currency)}`
    );
  });
  add("-".repeat(Math.min(maxChars, 42)));
  add(`${labels.subtotal}: ${formatMoney(receipt.receiptSubtotal, currency)}`);
  add(`${labels.discount}: ${formatMoney(receipt.receiptDiscount, currency)}`);
  if (receipt.tax > 0) add(`${labels.tax}: ${formatMoney(receipt.tax, currency)}`);
  add(`${labels.grandTotal}: ${formatMoney(receipt.grandTotal, currency)}`, thermal ? 10 : 13);
  add(`${labels.payment}: ${labels.paymentMethod || sale.paymentMethod}`);
  if (sale.paymentMethod === "cash") {
    add(`${labels.cashReceived}: ${formatMoney(sale.cashReceived, currency)}`);
    add(`${labels.change}: ${formatMoney(change, currency)}`);
  }
  add("");
  add(settings.receiptFooter || labels.thanks);

  const contentHeight = 48 + lines.length * leading;
  const pageHeight = thermal ? Math.max(400, contentHeight) : Math.max(841.89, contentHeight + 80);
  let y = pageHeight - margin - 8;
  const commands = ["BT"];
  lines.forEach((line) => {
    commands.push(`/F1 ${line.size} Tf`);
    commands.push(`1 0 0 1 ${margin.toFixed(2)} ${y.toFixed(2)} Tm`);
    commands.push(`(${pdfEscape(line.text)}) Tj`);
    y -= leading;
  });
  commands.push("ET");
  const stream = commands.join("\n");
  return assemblePdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ]);
}

export function receiptFilename(sale, ext = "pdf") {
  const number = String(sale?.invoiceNumber || "invoice").replace(/[^\w.-]+/g, "-");
  return `${number}-invoice.${ext}`;
}

function withTimeout(promise, ms, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(message)), ms);
    }),
  ]);
}

export async function captureReceiptImage(element, thermal = false) {
  const html2canvas = (await import("html2canvas")).default;
  return withTimeout(
    html2canvas(element, {
      scale: thermal ? 2 : 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      allowTaint: true,
      logging: false,
      imageTimeout: 8000,
      onclone(clonedDoc) {
        clonedDoc.documentElement.classList.remove("dark");
        clonedDoc.documentElement.style.colorScheme = "light";
        clonedDoc.documentElement.style.background = "#ffffff";
        clonedDoc.body.style.background = "#ffffff";
        clonedDoc.body.style.color = "#111111";
        const clone = clonedDoc.getElementById(element.id);
        if (clone) {
          clone.style.background = "#ffffff";
          clone.style.color = "#111111";
        }
      },
    }),
    12000,
    "Receipt capture timed out"
  );
}

export function receiptLabels(t, paymentMethod) {
  return {
    number: t("invoice.number"),
    date: t("sales.date"),
    billedBy: t("invoice.billedBy"),
    servedBy: t("invoice.servedBy"),
    subtotal: t("pos.subtotal"),
    discount: t("pos.discount"),
    tax: t("pos.tax"),
    grandTotal: t("pos.grandTotal"),
    payment: t("pos.payment"),
    paymentMethod: t(`pos.${paymentMethod}`),
    cashReceived: t("pos.cashReceived"),
    change: t("pos.change"),
    thanks: t("invoice.thanks"),
  };
}

export async function downloadReceiptPdf({ sale, settings, labels, style = "thermal", element }) {
  void style;
  const filename = receiptFilename(sale, "pdf");
  if (element) {
    const canvas = await captureReceiptImage(element, true);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
    const blob = jpegToPdfBlob(dataUrl, canvas.width, canvas.height, true);
    triggerDownload(blob, filename);
    return filename;
  }
  const blob = textReceiptPdf(sale, settings, labels, true);
  triggerDownload(blob, filename);
  return filename;
}

export async function downloadReceiptPng({ sale, element, style = "thermal" }) {
  void style;
  if (!element) throw new Error("Receipt preview is not ready.");
  const canvas = await captureReceiptImage(element, true);
  const filename = receiptFilename(sale, "png");
  triggerDownload(
    await new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png")),
    filename
  );
  return filename;
}
