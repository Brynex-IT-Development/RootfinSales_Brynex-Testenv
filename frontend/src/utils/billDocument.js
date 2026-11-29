// Printable / downloadable purchase-bill document, built from bill data with inline
// styles so it looks the same in a print window, a PDF and anywhere else.
import { findStore, getStoreGstin } from "./storeService";

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const money = (v) =>
  `₹${(parseFloat(v) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (d) => {
  if (!d) return "-";
  const x = new Date(d);
  if (isNaN(x.getTime())) return "-";
  return `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`;
};

export const BILL_DOC_CSS = `
  .bill-doc { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 12px; background: #fff; padding: 24px; }
  .bill-doc + .bill-doc { page-break-before: always; break-before: page; }
  .bill-doc .head { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 14px; }
  .bill-doc h1 { font-size: 18px; margin: 0 0 4px; }
  .bill-doc h2 { font-size: 22px; margin: 0; letter-spacing: 1px; }
  .bill-doc .muted { color: #555; }
  .bill-doc .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; margin-bottom: 14px; }
  .bill-doc .meta b { display: inline-block; min-width: 92px; color: #333; }
  .bill-doc table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  .bill-doc th, .bill-doc td { border: 1px solid #bbb; padding: 5px 6px; text-align: left; vertical-align: top; }
  .bill-doc th { background: #f1f1f1; font-size: 11px; text-transform: uppercase; }
  .bill-doc .r { text-align: right; white-space: nowrap; }
  .bill-doc .totals { margin-left: auto; margin-top: 12px; width: 300px; }
  .bill-doc .totals div { display: flex; justify-content: space-between; padding: 3px 0; }
  .bill-doc .totals .grand { border-top: 2px solid #111; font-weight: bold; font-size: 14px; margin-top: 4px; padding-top: 6px; }
  .bill-doc .notes { margin-top: 14px; }
  .bill-doc tr { break-inside: avoid; page-break-inside: avoid; }
`;

export const buildBillHtml = (bill, stores) => {
  const store = findStore(bill.warehouse, stores) || findStore(bill.branch, stores) || findStore(bill.locCode, stores);
  const gstin = getStoreGstin(stores, bill.locCode, bill.warehouse, bill.branch);
  const items = Array.isArray(bill.items) ? bill.items : [];
  const rows = items
    .map(
      (it, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${esc(it.itemName)}${it.size ? ` <span class="muted">(${esc(it.size)})</span>` : ""}${
          it.itemSku || it.sku ? `<div class="muted">SKU: ${esc(it.itemSku || it.sku)}</div>` : ""
        }</td>
        <td>${esc(it.hsnCode || "")}</td>
        <td class="r">${esc(parseFloat(it.quantity) || 0)}</td>
        <td class="r">${money(it.rate)}</td>
        <td class="r">${esc(it.taxPercent ? `${it.taxPercent}%` : "-")}</td>
        <td class="r">${money(it.lineTotal || it.amount || (parseFloat(it.quantity) || 0) * (parseFloat(it.rate) || 0))}</td>
      </tr>`
    )
    .join("");

  const line = (label, value, show = true) => (show ? `<div><span>${label}</span><span>${value}</span></div>` : "");

  return `
  <div class="bill-doc">
    <div class="head">
      <div>
        <h1>${esc(store?.locName || bill.warehouse || bill.branch || "")}</h1>
        ${store?.address ? `<div class="muted">${esc(store.address)}</div>` : ""}
        ${gstin ? `<div>GSTIN: ${esc(gstin)}</div>` : ""}
      </div>
      <div style="text-align:right">
        <h2>BILL</h2>
        <div><b>${esc(bill.billNumber)}</b></div>
        <div class="muted">${esc((bill.status || "").toString().toUpperCase())}</div>
      </div>
    </div>
    <div class="meta">
      <div><b>Vendor:</b> ${esc(bill.vendorName)}</div>
      <div><b>Bill Date:</b> ${fmtDate(bill.billDate)}</div>
      <div><b>Order No:</b> ${esc(bill.orderNumber || "-")}</div>
      <div><b>Due Date:</b> ${fmtDate(bill.dueDate)}</div>
      <div><b>Warehouse:</b> ${esc(bill.warehouse || bill.branch || "-")}</div>
      <div><b>Terms:</b> ${esc(bill.paymentTerms || "-")}</div>
    </div>
    <table>
      <thead><tr><th>#</th><th>Item</th><th>HSN</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Tax</th><th class="r">Amount</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="7" style="text-align:center" class="muted">No items</td></tr>`}</tbody>
    </table>
    <div class="totals">
      ${line("Sub Total", money(bill.subTotal))}
      ${line("Discount", `- ${money(bill.discountAmount)}`, parseFloat(bill.discountAmount) > 0)}
      ${line("Tax", money(bill.totalTax || bill.totalTaxAmount), parseFloat(bill.totalTax || bill.totalTaxAmount) > 0)}
      ${line(bill.tdsTcsType || "TDS/TCS", `- ${money(bill.tdsTcsAmount)}`, parseFloat(bill.tdsTcsAmount) > 0)}
      ${line("Adjustment", money(bill.adjustment), parseFloat(bill.adjustment) !== 0 && !isNaN(parseFloat(bill.adjustment)))}
      <div class="grand"><span>Total</span><span>${money(bill.finalTotal)}</span></div>
    </div>
    ${bill.notes ? `<div class="notes"><b>Notes:</b> ${esc(bill.notes)}</div>` : ""}
  </div>`;
};

export const buildBillsDocument = (bills, stores, { autoPrint = false } = {}) => `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(bills.length === 1 ? `Bill ${bills[0].billNumber}` : `${bills.length} Bills`)}</title>
<style>@page { size: A4; margin: 10mm; } body { margin: 0; } ${BILL_DOC_CSS}</style></head>
<body>${bills.map((b) => buildBillHtml(b, stores)).join("")}
${autoPrint ? `<script>window.onload=function(){setTimeout(function(){window.print();},300);};window.onafterprint=function(){window.close();};</script>` : ""}
</body></html>`;

/**
 * Prints every bill (each on its own page) from a hidden frame in the current page.
 * No pop-up window is needed, so the browser's pop-up blocker can't stop it.
 */
export const printBills = (bills, stores) => {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.appendChild(frame);
  const doc = frame.contentWindow.document;
  doc.open();
  doc.write(buildBillsDocument(bills, stores));
  doc.close();
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  frame.contentWindow.onafterprint = cleanup;
  setTimeout(() => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } finally {
      // Fallback in browsers that don't fire afterprint
      setTimeout(() => frame.isConnected && frame.remove(), 60000);
    }
  }, 300);
  return true;
};

/** Downloads the bills as a PDF file (one bill per page). */
export const downloadBillsPdf = async (bills, stores) => {
  const mod = await import("html2pdf.js");
  const html2pdf = mod.default || mod;
  const holder = document.createElement("div");
  holder.innerHTML = `<style>${BILL_DOC_CSS}</style>${bills.map((b) => buildBillHtml(b, stores)).join("")}`;
  holder.style.position = "fixed";
  holder.style.left = "-10000px";
  holder.style.top = "0";
  holder.style.width = "794px"; // A4 width at 96dpi
  document.body.appendChild(holder);
  try {
    const filename =
      bills.length === 1 ? `Bill-${(bills[0].billNumber || "bill").replace(/[^\w.-]+/g, "_")}.pdf` : `Bills-${new Date().toISOString().slice(0, 10)}.pdf`;
    await html2pdf()
      .set({
        margin: 8,
        filename,
        image: { type: "jpeg", quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: { mode: ["css", "legacy"] },
      })
      .from(holder)
      .save();
  } finally {
    holder.remove();
  }
};
