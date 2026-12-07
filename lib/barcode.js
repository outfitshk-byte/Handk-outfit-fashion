/** Normalize scanned / typed barcodes for reliable matching. */
export function normalizeBarcode(value) {
  return String(value || "")
    .replace(/[\s\-_]/g, "")
    .trim()
    .toLowerCase();
}

export function barcodePrintValue(value) {
  return String(value || "")
    .replace(/[\s\-_]/g, "")
    .trim();
}

function ean13CheckDigit(body12) {
  const digits = body12.split("").map((d) => Number(d));
  const sum = digits.reduce((acc, n, i) => acc + n * (i % 2 === 0 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
}

/** Auto-generate a scannable barcode (EAN-13 style digits). */
export function generateProductBarcode(seed = "") {
  const digits = String(seed || "").replace(/\D/g, "");
  if (digits.length >= 12) {
    const body = digits.slice(0, 12);
    return body + ean13CheckDigit(body);
  }
  if (digits.length >= 8) {
    const body = digits.padStart(12, "0").slice(-12);
    return body + ean13CheckDigit(body);
  }
  const stamp = `${Date.now()}`.slice(-9);
  const rand = String(Math.floor(Math.random() * 1000)).padStart(3, "0");
  const body = `${digits}${stamp}${rand}`.padStart(12, "0").slice(-12);
  return body + ean13CheckDigit(body);
}

export function productScanCode(product) {
  return barcodePrintValue(product?.barcode) || barcodePrintValue(product?.articleNumber);
}

export function barcodeCandidates(value) {
  const raw = normalizeBarcode(value);
  if (!raw) return [];
  const out = [raw];
  if (/^02\d{11}$/.test(raw)) {
    const plu = raw.slice(2, 7);
    out.push(plu);
    out.push(plu.replace(/^0+/, "") || "0");
  }
  if (raw.length === 13 || raw.length === 12) out.push(raw.slice(0, 12));
  if (raw.length === 8) out.push(raw.slice(0, 7));
  return [...new Set(out.filter(Boolean))];
}

export function barcodesMatch(stored, scanned) {
  const left = barcodeCandidates(stored);
  const right = barcodeCandidates(scanned);
  if (!left.length || !right.length) return false;
  return left.some((a) => right.includes(a));
}
