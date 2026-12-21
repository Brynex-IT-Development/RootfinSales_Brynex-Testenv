/**
 * Rules for editing the payment details of a day book entry.
 *
 * Admin / Super Admin edits apply straight away. Everyone else's edit becomes a
 * request that an Admin must approve, and is checked again at approval time.
 *
 * These are plain functions (no database access) so they can be unit tested.
 */

export const PAYMENT_MODES = ["cash", "rbl", "bank", "upi"];
export const MODE_LABELS = { cash: "Cash", rbl: "RBL", bank: "Bank", upi: "UPI" };

// Money going out of the store: always stored as negative amounts.
const OUTFLOW_TYPES = new Set(["return", "cancel", "expense"]);
// Money coming in: amounts can never be negative.
const INFLOW_TYPES = new Set(["booking", "rentout", "income"]);

const APPROVER_ROLES = new Set(["admin", "super_admin", "superadmin"]);
const MAX_AMOUNT = 1e8; // anything above ₹10 crore is a typo
const EPSILON = 0.005;

const normalizeRole = (value) =>
    (value ?? "").toString().toLowerCase().trim().replace(/[\s-]+/g, "_");

/** Admin and Super Admin approve edits; their own edits apply without approval. */
export const isEditApprover = (user) =>
    Boolean(user) && (APPROVER_ROLES.has(normalizeRole(user.role)) || APPROVER_ROLES.has(normalizeRole(user.power)));

/** A non-admin may only touch entries from their own store (or a cluster's allowed stores). */
export const canAccessLocCode = (user, locCode) => {
    const code = (locCode ?? "").toString().trim();
    if (!user || !code) return false;
    if ((user.locCode ?? "").toString().trim() === code) return true;
    return (user.allowedLocCodes || []).some((c) => (c ?? "").toString().trim() === code);
};

export const rowTypeOf = (tx) => (tx?.type || "").toString().toLowerCase().trim();

const round2 = (n) => Math.round(n * 100) / 100;
const same = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < EPSILON;

export const formatRupees = (n) =>
    `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const parseAmount = (value, label) => {
    if (value === undefined || value === null) return 0;
    const text = typeof value === "number" ? value : String(value).trim();
    if (text === "" || text === "-") return 0;
    const n = Number(text);
    if (!Number.isFinite(n)) throw new Error(`${label} must be a number.`);
    if (Math.abs(n) > MAX_AMOUNT) throw new Error(`${label} is too large.`);
    return round2(n);
};

/** The payment values currently stored on a transaction. */
export const paymentValuesOf = (tx) => ({
    cash: Number(tx?.cash) || 0,
    rbl: Number(tx?.rbl) || 0,
    bank: Number(tx?.bank) || 0,
    upi: Number(tx?.upi) || 0,
    securityAmount: Number(tx?.securityAmount) || 0,
    Balance: Number(tx?.Balance) || 0,
});

/**
 * Reads only the payment fields from a request body (nothing else on the entry can
 * be changed through an edit) and applies the sign rules for the entry's type.
 * Fields left out keep their stored value. Throws on non-numeric input.
 */
export const readPaymentEdit = (tx, body = {}) => {
    const current = paymentValuesOf(tx);
    const type = rowTypeOf(tx);
    const next = {};
    for (const mode of PAYMENT_MODES) {
        const raw = body[mode] === undefined ? current[mode] : body[mode];
        const n = parseAmount(raw, MODE_LABELS[mode]);
        next[mode] = OUTFLOW_TYPES.has(type) ? (n === 0 ? 0 : -Math.abs(n)) : n;
    }
    if (type === "rentout") {
        next.securityAmount = parseAmount(body.securityAmount === undefined ? current.securityAmount : body.securityAmount, "Security");
        next.Balance = parseAmount(body.Balance === undefined ? current.Balance : body.Balance, "Balance");
    } else {
        next.securityAmount = current.securityAmount;
        next.Balance = current.Balance;
    }
    return next;
};

/** Money in (positive parts), money out (negative parts) and the net of the payment modes. */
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

/** The bill value an entry was created with (0 when it has none). */
export const billValueOf = (tx) => Number(tx?.billValue) || Number(tx?.invoiceAmount) || 0;

/** True when the stored entry no longer matches what the request was based on. */
export const isStaleRequest = (request, tx) => {
    const now = paymentValuesOf(tx);
    const then = request?.oldValues || {};
    return [...PAYMENT_MODES, "securityAmount", "Balance"].some((k) => !same(now[k], then[k]));
};

/**
 * Returns a list of problems (empty when the edit may be saved / requested).
 *
 *  - Every person: amounts are numbers, money-in entries have no negative amounts,
 *    the total can't be raised above the bill value, and a Rent Out entry's payment
 *    modes must still add up to security + balance.
 *  - Everyone except Admin / Super Admin: only the payment method can change. The
 *    amount received (and paid out) must stay exactly the same and security and
 *    balance can't change. The Admin sees any drop in drawer cash when approving.
 *  - Everyone: a reason is required.
 */
export const validatePaymentEdit = ({ tx, next, isApprover, reason = "" }) => {
    const errors = [];
    const type = rowTypeOf(tx);
    const before = paymentValuesOf(tx);
    const beforeTotals = paymentTotals(before);
    const afterTotals = paymentTotals(next);

    if ((reason || "").trim().length < 5) {
        errors.push("Enter a reason for this edit (at least 5 characters).");
    }

    if (INFLOW_TYPES.has(type) && PAYMENT_MODES.some((m) => next[m] < 0)) {
        errors.push("Payment amounts can't be negative.");
    }

    const unchanged = [...PAYMENT_MODES, "securityAmount", "Balance"].every((k) => same(before[k], next[k]));
    if (unchanged) errors.push("Nothing was changed.");

    if (type === "rentout") {
        if (next.securityAmount < 0 || next.Balance < 0) errors.push("Security and balance can't be negative.");
        // Only enforce when the entry reconciled to begin with, so old data can still be fixed.
        const reconciledBefore = same(beforeTotals.net, before.securityAmount + before.Balance);
        if (reconciledBefore && !same(afterTotals.net, next.securityAmount + next.Balance)) {
            errors.push(
                `Cash + RBL + Bank + UPI (${formatRupees(afterTotals.net)}) must equal security + balance (${formatRupees(next.securityAmount + next.Balance)}).`
            );
        }
    }

    // Bill value check: the amount on an entry can never be pushed above its bill.
    // (A Rent Out also collects a security deposit on top of the bill, so it's exempt.)
    const billValue = billValueOf(tx);
    const newMagnitude = Math.abs(afterTotals.net);
    if (type !== "rentout" && type !== "money transfer" && billValue > 0 &&
        newMagnitude > billValue + EPSILON && newMagnitude > Math.abs(beforeTotals.net) + EPSILON) {
        errors.push(`Total payment ${formatRupees(newMagnitude)} is more than the bill value ${formatRupees(billValue)}.`);
    }

    if (!isApprover) {
        if (!same(afterTotals.inflow, beforeTotals.inflow) || !same(afterTotals.outflow, beforeTotals.outflow)) {
            errors.push(
                `The payment modes must still add up to ${formatRupees(beforeTotals.net)}, the amount recorded for this bill ` +
                `(you entered ${formatRupees(afterTotals.net)}). You can change how it was paid, not how much. ` +
                `Ask an Admin if the amount itself is wrong.`
            );
        }
        if (type === "rentout" && (!same(next.securityAmount, before.securityAmount) || !same(next.Balance, before.Balance))) {
            errors.push("Security and balance amounts can only be changed by an Admin.");
        }
    }

    return errors;
};

/** Short, safe text for reasons and review notes. */
export const cleanText = (value, max = 500) =>
    (value ?? "").toString().replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
