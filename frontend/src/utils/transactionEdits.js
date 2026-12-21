import baseUrl from "../api/api.js";
import { isAdminOrSuperAdmin } from "./roleUtils.js";

/**
 * Day book edits. Admin / Super Admin edits apply straight away; everyone else's
 * edit is sent to an Admin for approval and changes nothing until approved.
 * The backend (backend/utils/paymentEdit.js) enforces every rule — the checks here
 * only explain problems before the edit is sent.
 */

export const PAYMENT_MODES = ["cash", "rbl", "bank", "upi"];
export const MODE_LABELS = { cash: "Cash", rbl: "RBL", bank: "Bank", upi: "UPI", securityAmount: "Security", Balance: "Balance" };

const OUTFLOW_TYPES = new Set(["return", "cancel", "expense"]);
const INFLOW_TYPES = new Set(["booking", "rentout", "income"]);
const EPSILON = 0.005;

export const NOTHING_CHANGED = "Nothing was changed.";

export const canApproveEdits = (user) => isAdminOrSuperAdmin(user);

export const formatINR = (n) =>
  `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const signInAgain = () => {
  localStorage.removeItem("rootfinuser");
  localStorage.removeItem("rootfin_auth_token");
  window.location.assign("/login");
};

const request = async (path, options = {}) => {
  const token = localStorage.getItem("rootfin_auth_token");
  if (!token) {
    const err = new Error("Your session has expired. Please sign in again.");
    err.status = 401;
    throw err;
  }
  const res = await fetch(`${baseUrl.baseUrl}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  let json = {};
  try { json = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const err = new Error(json.message || json.error || `Request failed (${res.status}).`);
    err.status = res.status;
    err.errors = json.errors;
    throw err;
  }
  return json;
};

/** Copies a TWS day book row into the database so it can be edited (returns the stored row). */
export const syncTransaction = (row) =>
  request("user/syncTransaction", { method: "POST", body: JSON.stringify(row) });

/** Resolves to { status: "applied" | "pending", message, data }. */
export const submitTransactionEdit = (id, payload) =>
  request(`user/editTransaction/${id}`, { method: "PUT", body: JSON.stringify(payload) });

export const fetchEditRequests = ({ status = "pending", locCode } = {}) =>
  request(`user/editRequests?status=${encodeURIComponent(status)}${locCode ? `&locCode=${encodeURIComponent(locCode)}` : ""}`);

export const approveEditRequest = (id, note = "") =>
  request(`user/editRequests/${id}/approve`, { method: "PUT", body: JSON.stringify({ note }) });

export const rejectEditRequest = (id, note = "") =>
  request(`user/editRequests/${id}/reject`, { method: "PUT", body: JSON.stringify({ note }) });

const round2 = (n) => Math.round(n * 100) / 100;
const same = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < EPSILON;
const typeKey = (type) => (type || "").toString().toLowerCase().trim();

/** Applies the same sign rules as the server (money-out rows are stored negative). */
export const normalizeEditValues = (type, values) => {
  const out = { ...values };
  for (const mode of PAYMENT_MODES) {
    const n = round2(Number(values?.[mode]) || 0);
    out[mode] = OUTFLOW_TYPES.has(typeKey(type)) ? (n === 0 ? 0 : -Math.abs(n)) : n;
  }
  out.securityAmount = round2(Number(values?.securityAmount) || 0);
  out.Balance = round2(Number(values?.Balance) || 0);
  return out;
};

export const paymentTotals = (values) => {
  let inflow = 0;
  let outflow = 0;
  for (const mode of PAYMENT_MODES) {
    const n = Number(values?.[mode]) || 0;
    if (n > 0) inflow += n;
    else outflow += n;
  }
  return { inflow: round2(inflow), outflow: round2(outflow), net: round2(inflow + outflow) };
};

/** True when the edit lowers the cash expected in the drawer. */
export const cashDecrease = (before, after) => {
  const drop = (Number(before?.cash) || 0) - (Number(after?.cash) || 0);
  return drop > EPSILON ? round2(drop) : 0;
};

/** Problems with the payment values (reason and reference are checked separately). */
export const checkPaymentEdit = ({ type, before, after, billValue, isApprover }) => {
  const errors = [];
  const t = typeKey(type);
  const b = paymentTotals(before);
  const a = paymentTotals(after);

  if (INFLOW_TYPES.has(t) && PAYMENT_MODES.some((m) => after[m] < 0)) errors.push("Payment amounts can't be negative.");

  const keys = [...PAYMENT_MODES, "securityAmount", "Balance"];
  if (keys.every((k) => same(before[k], after[k]))) errors.push(NOTHING_CHANGED);

  if (t === "rentout") {
    const reconciledBefore = same(b.net, (Number(before.securityAmount) || 0) + (Number(before.Balance) || 0));
    const target = (Number(after.securityAmount) || 0) + (Number(after.Balance) || 0);
    if (reconciledBefore && !same(a.net, target)) {
      errors.push(`Cash + RBL + Bank + UPI (${formatINR(a.net)}) must equal security + balance (${formatINR(target)}).`);
    }
  }

  const bill = Number(billValue) || 0;
  const newMag = Math.abs(a.net);
  if (t !== "rentout" && t !== "money transfer" && bill > 0 && newMag > bill + EPSILON && newMag > Math.abs(b.net) + EPSILON) {
    errors.push(`Total payment ${formatINR(newMag)} is more than the bill value ${formatINR(bill)}.`);
  }

  if (!isApprover) {
    if (!same(a.inflow, b.inflow) || !same(a.outflow, b.outflow)) {
      const gap = round2(Math.abs(b.net) - Math.abs(a.net));
      const fix = gap > 0
        ? ` Close this, put the other ${formatINR(gap)} under RBL, Bank or UPI in the row, and save again.`
        : gap < 0
          ? ` Close this and take ${formatINR(-gap)} off one of the payment modes in the row.`
          : "";
      errors.push(
        `The payment modes must add up to ${formatINR(b.net)} (now ${formatINR(a.net)}). ` +
        `You can change how it was paid, not how much.${fix} If the amount itself is wrong, ask an Admin to correct it.`
      );
    }
    if (t === "rentout" && (!same(after.securityAmount, before.securityAmount) || !same(after.Balance, before.Balance))) {
      errors.push("Security and balance can only be changed by an Admin.");
    }
  }
  return errors;
};

const pendingKey = (invoiceNo, type) => `${String(invoiceNo || "").trim()}|${typeKey(type)}`;

/** Lookup for "is there a pending edit for this day book row?" */
export const buildPendingLookup = (requests = []) => {
  const byId = new Map();
  const byKey = new Map();
  requests.forEach((r) => {
    if (r.status !== "pending") return;
    byId.set(String(r.transactionId), r);
    if (r.invoiceNo) byKey.set(pendingKey(r.invoiceNo, r.type), r);
  });
  return (row) =>
    (row?._id && byId.get(String(row._id))) ||
    byKey.get(pendingKey(row?.invoiceNo, row?.Category || row?.type)) ||
    null;
};
