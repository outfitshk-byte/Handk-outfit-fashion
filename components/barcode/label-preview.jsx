"use client";

import { BRAND } from "@/config/brand";
import { BarcodeMark } from "@/components/barcode/barcode-mark";
import { barcodePrintValue } from "@/lib/barcode";

/** On-screen preview — landscape 4×3 cm sticker (slightly inset like print). */
export function BarcodeLabelPreview({
  brand = BRAND.shortName,
  article = "",
  barcode = "",
  color = "",
  size = "",
  className = "",
}) {
  const code = barcodePrintValue(barcode);
  return (
    <div
      className={className}
      style={{
        width: 200,
        height: 150,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#fff",
        color: "#000",
        border: "1px solid #d4d4d4",
        fontFamily: "Helvetica, Arial, sans-serif",
      }}
    >
      <div
        style={{
          width: 170,
          height: 120,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", border: "1px solid #000" }}>
          <div style={cellStyle}>{brand || BRAND.shortName}</div>
          <div style={{ ...cellStyle, borderLeft: "1px solid #000" }}>{article || "—"}</div>
        </div>
        <div
          style={{
            flex: "1 1 auto",
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            borderLeft: "1px solid #000",
            borderRight: "1px solid #000",
            padding: "2px 4px",
          }}
        >
          {code ? (
            <>
              <BarcodeMark value={code} height={28} width={0.95} />
              <div
                style={{
                  marginTop: 2,
                  fontSize: 9,
                  fontFamily: "ui-monospace, Menlo, monospace",
                  fontWeight: 700,
                }}
              >
                {code}
              </div>
            </>
          ) : (
            <div style={{ fontSize: 10, color: "#666" }}>Barcode</div>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", border: "1px solid #000" }}>
          <div style={cellStyle}>{color || "—"}</div>
          <div style={{ ...cellStyle, borderLeft: "1px solid #000" }}>{size || "—"}</div>
        </div>
      </div>
    </div>
  );
}

const cellStyle = {
  padding: "3px 4px",
  fontSize: 10,
  fontWeight: 700,
  lineHeight: 1.15,
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
};
