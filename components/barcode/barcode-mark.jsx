"use client";

import { useLayoutEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

export function BarcodeMark({
  value,
  format = "CODE128",
  height = 48,
  width = 1.6,
  displayValue = false,
  className,
  background = "#ffffff",
  lineColor = "#000000",
}) {
  const svgRef = useRef(null);
  const code = String(value || "").trim();

  useLayoutEffect(() => {
    if (!svgRef.current || !code) return;
    try {
      JsBarcode(svgRef.current, code, {
        format,
        height,
        width,
        displayValue,
        margin: 0,
        background,
        lineColor,
        valid: () => true,
      });
    } catch {
      svgRef.current.innerHTML = "";
    }
  }, [code, format, height, width, displayValue, background, lineColor]);

  if (!code) return null;
  return <svg ref={svgRef} className={className} role="img" aria-label={code} />;
}
