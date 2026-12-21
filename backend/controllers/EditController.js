import mongoose from "mongoose";
import Transaction from "../model/Transaction.js";
import TransactionHistory from "../model/Transactionhistory.js";
import TransactionEditRequest from "../model/TransactionEditRequest.js";
import CloseTransaction from "../model/Closing.js";
import { propagateCashDiff, calculateTotalCashForDate } from "../utils/cashPropagation.js";
import {
  PAYMENT_MODES,
  isEditApprover,
  canAccessLocCode,
  readPaymentEdit,
  validatePaymentEdit,
  paymentValuesOf,
  billValueOf,
  isStaleRequest,
  rowTypeOf,
  cleanText,
} from "../utils/paymentEdit.js";

const personOf = (user) => ({
  id: String(user._id ?? user.id),
  email: user.email || "",
  name: user.username || user.name || "",
  role: user.role || user.power || "",
});

/**
 * Writes an edit to a transaction: payment fields only. Records the change in
 * TransactionHistory and carries any cash difference into the following closings.
 *
 * `changedBy` is the person who made the edit; `approvedBy` is set when an Admin
 * approved someone else's edit request.
 */
export const applyTransactionEdit = async (originalTransaction, next, { changedBy, approvedBy = null, reason, editRequestId = null }) => {
  const rowType = rowTypeOf(originalTransaction);
  const isRentOut = rowType === "rentout";
  const isRefund = rowType === "return" || rowType === "cancel";
  const isExpense = rowType === "expense";

  const payTotal = PAYMENT_MODES.reduce((sum, mode) => sum + (Number(next[mode]) || 0), 0);
  let amount = isRentOut ? (Number(next.securityAmount) || 0) + (Number(next.Balance) || 0) : payTotal;
  if (isRefund || isExpense) amount = -Math.abs(amount);

  const updates = {
    cash: String(next.cash),
    rbl: String(next.rbl),
    bank: String(next.bank),
    upi: String(next.upi),
    amount,
    totalTransaction: amount,
    editedBy: String(changedBy),
    editedAt: new Date(),
    editReason: reason,
  };

  // Preserve the original bill value — never change it.
  // Income/expense entries used to be saved without a bill value (0), so the day book
  // showed the amount instead and the "bill value" followed every edit. Freeze it to the
  // entry's original amount (from its first edit history if it was edited before).
  const storedBillValue = Number(originalTransaction.billValue);
  if (originalTransaction.billValue != null && storedBillValue !== 0) {
    updates.billValue = originalTransaction.billValue;
  } else if (Number(originalTransaction.invoiceAmount)) {
    updates.billValue = Number(originalTransaction.invoiceAmount);
  } else {
    const firstEdit = await TransactionHistory.findOne({
      originalTransactionId: originalTransaction._id,
      historyType: "EDIT",
    }).sort({ createdAt: 1 }).lean();
    updates.billValue = Number(firstEdit?.oldData?.amount ?? originalTransaction.amount) || 0;
  }

  if (isRentOut) {
    updates.securityAmount = Number(next.securityAmount) || 0;
    updates.Balance = Number(next.Balance) || 0;
    updates.subCategory1 = originalTransaction.subCategory1 || "Balance Payable";
  } else {
    updates.securityAmount = 0;
    updates.Balance = 0;
    updates.subCategory1 = "";
  }

  const oldData = originalTransaction.toObject();
  await TransactionHistory.create({
    originalTransactionId: originalTransaction._id,
    invoiceNo: originalTransaction.invoiceNo || "-",
    historyType: "EDIT",
    changedBy,
    approvedBy,
    editRequestId,
    reason,
    oldData,
    newData: { ...oldData, ...updates },
  });

  const updatedTransaction = await Transaction.findByIdAndUpdate(
    originalTransaction._id,
    { $set: updates },
    { new: true }
  );

  // Propagate cash difference to all CloseTransaction documents on or after transaction date
  const cashDiff = (Number(updates.cash) || 0) - (Number(originalTransaction.cash) || 0);
  if (cashDiff !== 0) {
    await propagateCashDiff(originalTransaction.locCode, originalTransaction.date, cashDiff, true);
  }

  return updatedTransaction;
};

/**
 * PUT /user/editTransaction/:id   (signed-in users)
 *
 * Admin / Super Admin: the edit is validated and applied immediately.
 * Anyone else: the edit is validated and saved as a pending request; the entry
 * doesn't change until an Admin approves it.
 */
export const editTransaction = async (req, res) => {
  try {
    const user = req.user;
    const approver = isEditApprover(user);
    const transactionId = req.params.id;

    if (!mongoose.isValidObjectId(transactionId)) {
      return res.status(400).json({ message: "Invalid transaction ID." });
    }
    const originalTransaction = await Transaction.findById(transactionId);
    if (!originalTransaction) {
      return res.status(404).json({ message: "Transaction not found." });
    }
    if (!approver && !canAccessLocCode(user, originalTransaction.locCode)) {
      return res.status(403).json({ message: "You can only edit entries from your own store." });
    }

    const body = req.body || {};
    const reason = cleanText(body.editReason ?? body.reason, 500);

    let next;
    try {
      next = readPaymentEdit(originalTransaction, body);
    } catch (err) {
      return res.status(400).json({ message: err.message });
    }

    const errors = validatePaymentEdit({ tx: originalTransaction, next, isApprover: approver, reason });
    if (errors.length) {
      return res.status(400).json({ message: errors.join(" "), errors });
    }

    if (approver) {
      const updatedTransaction = await applyTransactionEdit(originalTransaction, next, {
        changedBy: user._id,
        reason,
      });
      return res.status(200).json({
        status: "applied",
        message: "Transaction updated successfully",
        data: updatedTransaction,
      });
    }

    const pendingFilter = { transactionId: originalTransaction._id, status: "pending" };
    if (await TransactionEditRequest.exists(pendingFilter)) {
      return res.status(409).json({ message: "An edit for this entry is already waiting for admin approval." });
    }

    let request;
    try {
      request = await TransactionEditRequest.create({
        transactionId: originalTransaction._id,
        locCode: originalTransaction.locCode,
        invoiceNo: originalTransaction.invoiceNo || "",
        type: originalTransaction.type || "",
        category: originalTransaction.subCategory || originalTransaction.category || "",
        customerName: originalTransaction.customerName || "",
        transactionDate: originalTransaction.date,
        billValue: billValueOf(originalTransaction),
        oldValues: paymentValuesOf(originalTransaction),
        newValues: next,
        reason,
        requestedBy: personOf(user),
      });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({ message: "An edit for this entry is already waiting for admin approval." });
      }
      throw err;
    }

    return res.status(202).json({
      status: "pending",
      message: "Edit sent to Admin for approval. The day book will change only after it is approved.",
      data: request,
    });
  } catch (error) {
    console.error("Edit transaction error:", error);
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};

/**
 * GET /user/editRequests?status=pending|approved|rejected|all&locCode=
 *
 * Admins see every store; everyone else only sees requests for their own store(s).
 * Pending requests carry `isStale` when the entry changed after the request was made.
 */
export const listEditRequests = async (req, res) => {
  try {
    const user = req.user;
    const status = (req.query.status || "pending").toString();
    const locCode = (req.query.locCode || "").toString().trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 500);

    const filter = {};
    if (["pending", "approved", "rejected"].includes(status)) filter.status = status;
    else if (status !== "all") return res.status(400).json({ message: "Invalid status." });

    if (isEditApprover(user)) {
      if (locCode) filter.locCode = locCode;
    } else {
      const allowed = [user.locCode, ...(user.allowedLocCodes || [])]
        .map((c) => (c ?? "").toString().trim())
        .filter(Boolean);
      if (locCode) {
        if (!allowed.includes(locCode)) return res.status(403).json({ message: "You can only view your own store's requests." });
        filter.locCode = locCode;
      } else {
        filter.locCode = { $in: allowed };
      }
    }

    const requests = await TransactionEditRequest.find(filter).sort({ createdAt: -1 }).limit(limit).lean();

    const pendingIds = requests.filter((r) => r.status === "pending").map((r) => r.transactionId);
    const current = new Map();
    if (pendingIds.length) {
      const txs = await Transaction.find({ _id: { $in: pendingIds } })
        .select("cash rbl bank upi securityAmount Balance")
        .lean();
      txs.forEach((tx) => current.set(String(tx._id), tx));
    }

    const data = requests.map((r) => {
      if (r.status !== "pending") return r;
      const tx = current.get(String(r.transactionId));
      return { ...r, isStale: !tx || isStaleRequest(r, tx), transactionMissing: !tx };
    });

    return res.status(200).json({ data });
  } catch (error) {
    console.error("listEditRequests error:", error);
    return res.status(500).json({ message: "Error fetching edit requests", error: error.message });
  }
};

/** PUT /user/editRequests/:id/approve   (Admin / Super Admin) */
export const approveEditRequest = async (req, res) => {
  try {
    const user = req.user;
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid request ID." });

    const request = await TransactionEditRequest.findById(id);
    if (!request) return res.status(404).json({ message: "Edit request not found." });
    if (request.status !== "pending") {
      return res.status(409).json({ message: `This request was already ${request.status}.` });
    }
    if (request.requestedBy?.id === String(user._id)) {
      return res.status(403).json({ message: "You can't approve your own edit request." });
    }

    const originalTransaction = await Transaction.findById(request.transactionId);
    if (!originalTransaction) {
      return res.status(404).json({ message: "The day book entry for this request no longer exists. Reject the request." });
    }
    if (isStaleRequest(request, originalTransaction)) {
      return res.status(409).json({
        message: "This entry changed after the request was made. Reject this request and ask the store to send a new one.",
      });
    }

    const next = {};
    for (const key of [...PAYMENT_MODES, "securityAmount", "Balance"]) next[key] = Number(request.newValues?.[key]) || 0;

    // Same rules as when the request was made (requester was not an admin).
    const errors = validatePaymentEdit({
      tx: originalTransaction,
      next,
      isApprover: false,
      reason: request.reason,
    });
    if (errors.length) return res.status(400).json({ message: errors.join(" "), errors });

    // Claim the request first so two admins can't apply it twice.
    const reviewNote = cleanText(req.body?.note, 500);
    const claimed = await TransactionEditRequest.findOneAndUpdate(
      { _id: id, status: "pending" },
      { $set: { status: "approved", reviewedBy: personOf(user), reviewedAt: new Date(), reviewNote } },
      { new: true }
    );
    if (!claimed) return res.status(409).json({ message: "This request was already reviewed." });

    let updatedTransaction;
    try {
      updatedTransaction = await applyTransactionEdit(originalTransaction, next, {
        changedBy: request.requestedBy.id,
        approvedBy: user._id,
        reason: `${request.reason} (approved by ${user.username || user.email})`,
        editRequestId: request._id,
      });
    } catch (err) {
      await TransactionEditRequest.updateOne(
        { _id: id },
        { $set: { status: "pending", reviewNote: "" }, $unset: { reviewedBy: "", reviewedAt: "" } }
      );
      throw err;
    }

    return res.status(200).json({
      message: "Edit approved and applied to the day book.",
      data: claimed,
      transaction: updatedTransaction,
    });
  } catch (error) {
    console.error("approveEditRequest error:", error);
    return res.status(500).json({ message: "Error approving edit request", error: error.message });
  }
};

/** PUT /user/editRequests/:id/reject   (Admin / Super Admin) */
export const rejectEditRequest = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid request ID." });

    const reviewNote = cleanText(req.body?.note, 500);
    const rejected = await TransactionEditRequest.findOneAndUpdate(
      { _id: id, status: "pending" },
      { $set: { status: "rejected", reviewedBy: personOf(req.user), reviewedAt: new Date(), reviewNote } },
      { new: true }
    );
    if (!rejected) {
      const exists = await TransactionEditRequest.exists({ _id: id });
      return exists
        ? res.status(409).json({ message: "This request was already reviewed." })
        : res.status(404).json({ message: "Edit request not found." });
    }
    return res.status(200).json({ message: "Edit request rejected. The day book was not changed.", data: rejected });
  } catch (error) {
    console.error("rejectEditRequest error:", error);
    return res.status(500).json({ message: "Error rejecting edit request", error: error.message });
  }
};


export const getEditedTransactions = async (req, res) => {
  const { fromDate, toDate, locCode } = req.query;

  try {
    const from = new Date(fromDate);
    from.setHours(0, 0, 0, 0);
    const to = new Date(toDate);
    to.setHours(23, 59, 59, 999);

    const edited = await Transaction.find({
      locCode,
      date: { $gte: from, $lte: to },
      editedBy: { $exists: true }
    });

    // Edited entries saved without a bill value (old income/expense rows): use the amount
    // they had before their first edit, so the day book's bill value doesn't follow edits
    const needOriginal = edited.filter((tx) => !Number(tx.billValue) && !Number(tx.invoiceAmount)).map((tx) => tx._id);
    const originalAmounts = new Map();
    if (needOriginal.length) {
      const histories = await TransactionHistory.find({ originalTransactionId: { $in: needOriginal }, historyType: "EDIT" })
        .sort({ createdAt: 1 })
        .select("originalTransactionId oldData.amount")
        .lean();
      histories.forEach((h) => {
        const key = String(h.originalTransactionId);
        if (!originalAmounts.has(key) && h.oldData?.amount != null) originalAmounts.set(key, Number(h.oldData.amount) || 0);
      });
    }

    const formatted = edited.map(tx => {
      const cash = Number(tx.cash || 0);
      const rbl = Number(tx.rbl || 0);
      const bank = Number(tx.bank || 0);
      const upi = Number(tx.upi || 0);
      const securityAmount = Number(tx.securityAmount || 0);
      const balance = Number(tx.Balance || 0);
      const isRentOut = tx.type === "RentOut";

      const computedTotal = isRentOut
        ? securityAmount + balance
        : cash + rbl + bank + upi;

      return {
        ...tx._doc,

        invoiceNo: String(tx.invoiceNo || "").trim(),
        customerName: tx.customerName || "",

        cash,
        rbl,
        bank,
        upi,

        securityAmount,
        Balance: balance,

        // ✅ Safe fallback: Only show Balance Payable for RentOut
        subCategory1: isRentOut ? (tx.subCategory1 || "Balance Payable") : "",
        billValue: Number(tx.billValue) || Number(tx.invoiceAmount) || originalAmounts.get(String(tx._id)) || 0,

        amount: typeof tx.amount !== "undefined" ? Number(tx.amount) : computedTotal,
        totalTransaction: typeof tx.totalTransaction !== "undefined" ? Number(tx.totalTransaction) : computedTotal,
      };
    });

    res.status(200).json({ data: formatted });

  } catch (err) {
    console.error("❌ getEditedTransactions error:", err.message);
    res.status(500).json({ message: "Error fetching edited transactions", error: err.message });
  }
};





export const getsaveCashBank = async (req, res) => {
  try {
    const { locCode, date } = req.query;

    if (!locCode) {
      return res.status(200).json({ message: "No locCode provided", data: null });
    }
    if (!date) {
      return res.status(400).json({ message: "date is required" });
    }

    const calc = await calculateTotalCashForDate(locCode, date);
    if (!calc) {
      return res.status(400).json({ message: "Invalid date format." });
    }

    let result = await CloseTransaction.findOne({
      locCode,
      date: { $gte: calc.startOfDay, $lte: calc.endOfDay },
    });

    if (result) {
      // ✅ If stored cash differs from actual total calculated cash (due to edits/external TWS updates), update stored doc!
      if (Number(result.cash) !== calc.totalCalculatedCash) {
        const oldCashVal = Number(result.cash) || 0;
        const diff = calc.totalCalculatedCash - oldCashVal;
        console.log(`🔄 Updating stored CloseTransaction cash for ${locCode} on ${date}: old=${result.cash} ➔ new=${calc.totalCalculatedCash} (diff=${diff})`);
        result.cash = calc.totalCalculatedCash;
        await result.save();

        if (diff !== 0) {
          await propagateCashDiff(locCode, calc.startOfDay, diff, false);
        }
      }
    } else {
      // Fallback object if day was never explicitly closed
      result = {
        _id: `temp-${locCode}-${calc.dateStr}`,
        locCode,
        date: calc.startOfDay,
        cash: calc.totalCalculatedCash,
        Closecash: calc.totalCalculatedCash,
        bank: 0
      };
    }

    res.status(200).json({ data: result });
  } catch (err) {
    console.error("❌ getsaveCashBank Error:", err);
    res.status(500).json({ message: "Internal Server Error", error: err.message });
  }
};


