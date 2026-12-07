"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ReceiptDocument } from "@/features/pos/receipt-document";

const InvoiceCaptureContext = createContext({
  captureNode: async () => {
    throw new Error("Invoice capture is not ready.");
  },
  release: () => {},
  busy: false,
});

function waitForImages(root) {
  const images = [...(root?.querySelectorAll("img") ?? [])];
  return Promise.all(
    images.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve;
          })
    )
  );
}

export function InvoiceCaptureProvider({ children }) {
  const [job, setJob] = useState(null);
  const jobRef = useRef(null);
  jobRef.current = job;

  const captureNode = useCallback((sale, style = "thermal") => {
    return new Promise((resolve, reject) => {
      setJob({ sale, style: "thermal", resolve, reject });
    });
  }, []);

  const release = useCallback(() => setJob(null), []);

  useEffect(() => {
    if (!job) return undefined;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const node = document.getElementById("invoice-capture");
      if (!node) {
        job.reject(new Error("Invoice template was not ready."));
        return;
      }
      await waitForImages(node);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!cancelled) job.resolve(node);
    }, 40);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [job]);

  return (
    <InvoiceCaptureContext.Provider value={{ captureNode, release, busy: Boolean(job) }}>
      {children}
      {job?.sale ? (
        <div
          aria-hidden
          className="pointer-events-none fixed left-0 top-0"
          style={{ opacity: 0.01, zIndex: 0, width: "72mm" }}
        >
          <ReceiptDocument sale={job.sale} style="thermal" id="invoice-capture" />
        </div>
      ) : null}
    </InvoiceCaptureContext.Provider>
  );
}

export function useInvoiceCapture() {
  return useContext(InvoiceCaptureContext);
}
