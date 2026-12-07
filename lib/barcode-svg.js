import JsBarcode from "jsbarcode";

/** SVG barcode markup with xmlns so it survives document.write / print. */
export function barcodeSvgMarkup(value, options = {}) {
  if (typeof document === "undefined") return "";
  const code = String(value || "").trim();
  if (!code) return "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  try {
    JsBarcode(svg, code, {
      format: options.format || "CODE128",
      height: options.height ?? 56,
      width: options.width ?? 1.5,
      displayValue: false,
      margin: 0,
      background: "#ffffff",
      lineColor: "#000000",
      valid: () => true,
    });
  } catch {
    return "";
  }
  return svg.outerHTML;
}

/** PNG data-URL barcode — backup when a driver skips SVG. */
export function barcodePngDataUrl(value, options = {}) {
  if (typeof document === "undefined") return "";
  const code = String(value || "").trim();
  if (!code) return "";
  const canvas = document.createElement("canvas");
  try {
    JsBarcode(canvas, code, {
      format: options.format || "CODE128",
      height: options.height ?? 56,
      width: options.width ?? 1.5,
      displayValue: false,
      margin: 0,
      background: "#ffffff",
      lineColor: "#000000",
      valid: () => true,
    });
  } catch {
    return "";
  }
  try {
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}
