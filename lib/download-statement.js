import { format } from "date-fns";
import { formatMoney } from "@/lib/currency";
import { formatDate, formatDateTime } from "@/lib/format";

function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function downloadBlob(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function fileStamp(from, to) {
  return `${format(new Date(from), "yyyyMMdd")}-${format(new Date(to), "yyyyMMdd")}`;
}

export function downloadStatementCsv(statement, { currency, labels, showProfit }) {
  const lines = [];
  const push = (row) => lines.push(row.map(csvEscape).join(","));

  push([labels.title]);
  push([labels.period, `${formatDate(statement.from)} - ${formatDate(statement.to)}`]);
  push([labels.generated, formatDateTime(statement.generatedAt)]);
  push([]);
  push([labels.summary]);
  push([labels.revenue, statement.summary.revenue]);
  if (showProfit) push([labels.profit, statement.summary.profit]);
  push([labels.tickets, statement.summary.tickets]);
  push([labels.units, statement.summary.units]);
  push([labels.returns, statement.summary.returnsAmount]);
  push([labels.discounts, statement.summary.discountAmount]);
  push([]);

  push([labels.products]);
  push([
    labels.product,
    labels.article,
    labels.qty,
    labels.revenue,
    ...(showProfit ? [labels.profit] : []),
  ]);
  for (const row of statement.products) {
    push([
      row.name,
      row.articleNumber,
      row.qty,
      round2(row.revenue),
      ...(showProfit ? [round2(row.profit)] : []),
    ]);
  }
  push([]);

  push([labels.sales]);
  push([
    labels.invoice,
    labels.date,
    labels.cashier,
    labels.salesman,
    labels.qty,
    labels.revenue,
    ...(showProfit ? [labels.profit] : []),
    labels.payment,
  ]);
  for (const sale of statement.sales) {
    const qty = (sale.items ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    push([
      sale.invoiceNumber,
      formatDateTime(sale.createdAt),
      sale.cashierName,
      sale.salesmanName,
      qty,
      round2(sale.netTotal),
      ...(showProfit ? [round2(sale.profit)] : []),
      sale.paymentMethod,
    ]);
  }

  downloadBlob(
    `hk-statement-${fileStamp(statement.from, statement.to)}.csv`,
    `\uFEFF${lines.join("\n")}`,
    "text/csv;charset=utf-8"
  );
}

export function printStatement(statement, { currency, labels, showProfit, companyName }) {
  const money = (value) => formatMoney(value, currency);
  const productRows = statement.products
    .map(
      (row) => `
      <tr>
        <td>${escapeHtml(row.name)}</td>
        <td>${escapeHtml(row.articleNumber)}</td>
        <td>${row.qty}</td>
        <td>${money(row.revenue)}</td>
        ${
          showProfit
            ? `<td class="${Number(row.profit) > 0 ? "gain" : Number(row.profit) < 0 ? "loss" : ""}">${money(row.profit)}</td>`
            : ""
        }
      </tr>`
    )
    .join("");
  const saleRows = statement.sales
    .map((sale) => {
      const qty = (sale.items ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
      return `
      <tr>
        <td>${escapeHtml(sale.invoiceNumber)}</td>
        <td>${escapeHtml(formatDateTime(sale.createdAt))}</td>
        <td>${escapeHtml(sale.cashierName)}</td>
        <td>${escapeHtml(sale.salesmanName)}</td>
        <td>${qty}</td>
        <td>${money(sale.netTotal)}</td>
        ${
          showProfit
            ? `<td class="${Number(sale.profit) > 0 ? "gain" : Number(sale.profit) < 0 ? "loss" : ""}">${money(sale.profit)}</td>`
            : ""
        }
        <td>${escapeHtml(sale.paymentMethod)}</td>
      </tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(labels.title)}</title>
  <style>
    body { font-family: Helvetica, Arial, sans-serif; color: #111; margin: 32px; font-size: 12px; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    h2 { font-size: 14px; margin: 28px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
    .muted { color: #666; margin: 0 0 4px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 24px; margin: 16px 0 8px; }
    .card { border: 1px solid #ddd; border-radius: 8px; padding: 10px 12px; }
    .label { color: #666; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    .value { font-size: 16px; font-weight: 700; margin-top: 4px; }
    .gain { color: #1f7a4d; }
    .loss { color: #111; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border-bottom: 1px solid #e5e5e5; padding: 6px 4px; text-align: left; vertical-align: top; }
    th { font-size: 11px; text-transform: uppercase; color: #666; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(companyName || labels.title)}</h1>
  <p class="muted">${escapeHtml(labels.title)}</p>
  <p class="muted">${escapeHtml(labels.period)}: ${escapeHtml(formatDate(statement.from))} — ${escapeHtml(formatDate(statement.to))}</p>
  <p class="muted">${escapeHtml(labels.generated)}: ${escapeHtml(formatDateTime(statement.generatedAt))}</p>

  <h2>${escapeHtml(labels.summary)}</h2>
  <div class="grid">
    <div class="card"><div class="label">${escapeHtml(labels.revenue)}</div><div class="value">${money(statement.summary.revenue)}</div></div>
    ${
      showProfit
        ? `<div class="card"><div class="label">${escapeHtml(labels.profit)}</div><div class="value ${Number(statement.summary.profit) > 0 ? "gain" : Number(statement.summary.profit) < 0 ? "loss" : ""}">${money(statement.summary.profit)}</div></div>`
        : ""
    }
    <div class="card"><div class="label">${escapeHtml(labels.tickets)}</div><div class="value">${statement.summary.tickets}</div></div>
    <div class="card"><div class="label">${escapeHtml(labels.units)}</div><div class="value">${statement.summary.units}</div></div>
    <div class="card"><div class="label">${escapeHtml(labels.returns)}</div><div class="value">${money(statement.summary.returnsAmount)}</div></div>
    <div class="card"><div class="label">${escapeHtml(labels.discounts)}</div><div class="value">${money(statement.summary.discountAmount)}</div></div>
  </div>

  <h2>${escapeHtml(labels.products)}</h2>
  <table>
    <thead>
      <tr>
        <th>${escapeHtml(labels.product)}</th>
        <th>${escapeHtml(labels.article)}</th>
        <th>${escapeHtml(labels.qty)}</th>
        <th>${escapeHtml(labels.revenue)}</th>
        ${showProfit ? `<th>${escapeHtml(labels.profit)}</th>` : ""}
      </tr>
    </thead>
    <tbody>${productRows || `<tr><td colspan="5">${escapeHtml(labels.empty)}</td></tr>`}</tbody>
  </table>

  <h2>${escapeHtml(labels.sales)}</h2>
  <table>
    <thead>
      <tr>
        <th>${escapeHtml(labels.invoice)}</th>
        <th>${escapeHtml(labels.date)}</th>
        <th>${escapeHtml(labels.cashier)}</th>
        <th>${escapeHtml(labels.salesman)}</th>
        <th>${escapeHtml(labels.qty)}</th>
        <th>${escapeHtml(labels.revenue)}</th>
        ${showProfit ? `<th>${escapeHtml(labels.profit)}</th>` : ""}
        <th>${escapeHtml(labels.payment)}</th>
      </tr>
    </thead>
    <tbody>${saleRows || `<tr><td colspan="8">${escapeHtml(labels.empty)}</td></tr>`}</tbody>
  </table>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;

  const popup = window.open("", "_blank", "noopener,noreferrer,width=960,height=720");
  if (!popup) throw new Error("popup");
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
}

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
