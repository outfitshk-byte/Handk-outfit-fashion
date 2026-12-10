/**
 * Print helpers from the version that actually burned barcode stickers.
 * Keep window open until afterprint — early close = blank/wrong jobs.
 */

function openPrintWindow(html, { width = 480, height = 360, waitImages = false, waitFonts = false } = {}) {
  if (typeof window === "undefined") return;

  // Never use "noopener" — Chrome returns null → blank print.
  const win = window.open("", "_blank", `width=${width},height=${height}`);
  if (!win) {
    printViaIframe(html, { width, height, waitImages, waitFonts });
    return;
  }

  try {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } catch {
    try {
      win.close();
    } catch {
      /* ignore */
    }
    printViaIframe(html, { width, height, waitImages, waitFonts });
    return;
  }

  const run = () => {
    const ready = Promise.all([
      waitImages ? waitForImages(win.document) : Promise.resolve(),
      waitFonts ? waitForFonts(win.document) : Promise.resolve(),
    ]);
    ready.then(() => {
      window.setTimeout(() => {
        try {
          win.focus();
          win.print();
        } finally {
          const close = () => {
            window.setTimeout(() => {
              try {
                win.close();
              } catch {
                /* ignore */
              }
            }, 500);
          };
          win.addEventListener("afterprint", close, { once: true });
          window.setTimeout(close, 120_000);
        }
      }, 250);
    });
  };

  if (win.document.readyState === "complete") run();
  else win.onload = run;
}

function printViaIframe(html, { width = 480, height = 360, waitImages = false, waitFonts = false } = {}) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "print");
  Object.assign(iframe.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: `${width}px`,
    height: `${height}px`,
    border: "0",
    opacity: "1",
    visibility: "visible",
    pointerEvents: "none",
  });
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => window.setTimeout(() => iframe.remove(), 2000);
  const ready = Promise.all([
    waitImages ? waitForImages(doc) : Promise.resolve(),
    waitFonts ? waitForFonts(doc) : Promise.resolve(),
  ]);
  ready.then(() => {
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        iframe.contentWindow?.addEventListener("afterprint", cleanup, { once: true });
        window.setTimeout(cleanup, 120_000);
      }
    }, 250);
  });
}

function waitForFonts(doc) {
  const fonts = doc.fonts;
  const markup = doc.documentElement?.innerHTML || "";
  if (!fonts?.ready || !markup.includes("Noto Nastaliq Urdu")) return Promise.resolve();
  return Promise.race([
    fonts.ready.then(() => fonts.load('400 13px "Noto Nastaliq Urdu"')).catch(() => {}),
    new Promise((resolve) => window.setTimeout(resolve, 2500)),
  ]);
}

function waitForImages(doc) {
  const images = [...(doc.images || [])];
  if (!images.length) return Promise.resolve();
  return Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          img.onload = () => resolve();
          img.onerror = () => resolve();
          window.setTimeout(resolve, 2000);
        })
    )
  );
}

/** Barcode labels (40×30 horizontal HTML). */
export function printHtmlDocument(html) {
  openPrintWindow(html, { width: 480, height: 360, waitImages: false });
}

/** 80mm receipts — separate size, wait for logo (no remote font fetch). */
export function printReceiptDocument(html) {
  openPrintWindow(html, { width: 360, height: 900, waitImages: true, waitFonts: false });
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`
  );
}
