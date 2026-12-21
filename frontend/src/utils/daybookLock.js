/**
 * When yesterday's day book isn't closed, every store page is locked — except the
 * invoice and return pages, which stay open (with a warning) for a grace period so
 * billing can continue. The grace ends 1.5 days after the unclosed day began, i.e.
 * at 12:00 noon today. After that those pages lock too until the day book is closed.
 */
export const INVOICE_GRACE_HOURS = 36;

const IST = "Asia/Kolkata";

/** Invoice create / detail / edit / list and the invoice return pages. */
export const isInvoicePage = (pathname = "") => /^\/sales\/(invoices|returns)(\/|$)/.test(pathname);

/** The moment invoice pages lock for an unclosed day ("YYYY-MM-DD", IST). */
export const invoiceLockAt = (unclosedDate) =>
  new Date(new Date(`${unclosedDate}T00:00:00+05:30`).getTime() + INVOICE_GRACE_HOURS * 3600 * 1000);

/**
 * What an invoice / return page should do for a guard result.
 * reason: null | "missing_yesterday" | "pending_approval" | "check_failed"
 * Returns "open" | "warn" | "block".
 */
export const invoicePageAccess = (reason, unclosedDate, now = new Date()) => {
  if (!reason || reason === "pending_approval") return "open"; // closed (a late close only awaits approval)
  if (reason === "missing_yesterday") return now < invoiceLockAt(unclosedDate) ? "warn" : "block";
  return "block";
};

export const formatDayLabel = (date) =>
  new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: IST });

export const formatTimeLabel = (at) =>
  at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: IST });
