// backend/cont/TransactionController.js
import Transaction from "../model/Transaction.js";
import CloseTransaction from "../model/Closing.js";
import { propagateCashDiff } from "../utils/cashPropagation.js";
import {
  clearCachePattern,
  generateCacheKey,
  getCachedData,
  setCachedData,
} from "../utils/cacheManager.js";

// Optimized function to get transactions with caching and better queries
export const getOptimizedTransactions = async (req, res) => {
  const { DateFrom, DateTo, category, type } = req.query;
  const locCode = req.query.locCode ?? req.query.LocCode;
  
  try {
    // Generate cache key
    const cacheKey = generateCacheKey('transactions', { locCode, DateFrom, DateTo, category, type });
    
    // Check cache first
    const cached = getCachedData(cacheKey);
    if (cached) {
      return res.json({ ...cached, cached: true });
    }

    // Build optimized query with indexes
    if (!DateFrom || !DateTo) {
      return res.status(400).json({ message: "Both 'DateFrom' and 'DateTo' are required" });
    }

    const fromDate = new Date(DateFrom);
    const toDate = new Date(DateTo);
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
      return res.status(400).json({ message: "Invalid date range" });
    }
    fromDate.setUTCHours(0, 0, 0, 0);
    toDate.setUTCHours(23, 59, 59, 999);

    const query = { date: { $gte: fromDate, $lte: toDate } };
    if (locCode && locCode !== "all") query.locCode = String(locCode);

    // Add optional filters
    if (category && category !== 'all') {
      query.category = category;
    }
    if (type && type !== 'all') {
      query.type = { $regex: `^${String(type).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" };
    }

    // Use aggregation pipeline for better performance
    const pipeline = [
      { $match: query },
      {
        $addFields: {
          // Ensure numeric fields for calculations
          cashNum: { $convert: { input: "$cash", to: "double", onError: 0, onNull: 0 } },
          rblNum: { $convert: { input: "$rbl", to: "double", onError: 0, onNull: 0 } },
          bankNum: { $convert: { input: "$bank", to: "double", onError: 0, onNull: 0 } },
          upiNum: { $convert: { input: "$upi", to: "double", onError: 0, onNull: 0 } }
        }
      },
      {
        $addFields: {
          totalTransaction: { $add: ["$cashNum", "$rblNum", "$bankNum", "$upiNum"] }
        }
      },
      { $sort: { date: -1, createdAt: -1 } },
      {
        $addFields: {
          hasAttachment: {
            $gt: [{ $ifNull: ["$attachment.data", null] }, null]
          },
          attachmentFilename: "$attachment.filename"
        }
      },
      { $project: { attachment: 0, additionalAttachments: 0 } }
    ];

    const transactions = await Transaction.aggregate(pipeline);

    // Calculate totals efficiently
    const totals = transactions.reduce((acc, tx) => ({
      cash: acc.cash + (tx.cashNum || 0),
      rbl: acc.rbl + (tx.rblNum || 0),
      bank: acc.bank + (tx.bankNum || 0),
      upi: acc.upi + (tx.upiNum || 0),
      total: acc.total + (tx.totalTransaction || 0)
    }), { cash: 0, rbl: 0, bank: 0, upi: 0, total: 0 });

    const result = {
      success: true,
      data: transactions,
      totals,
      count: transactions.length,
      filters: { locCode, DateFrom, DateTo, category, type }
    };

    // Cache for 5 minutes
    setCachedData(cacheKey, result, 300);

    res.json(result);

  } catch (error) {
    console.error('Error in getOptimizedTransactions:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
};
import { nextInvoice } from "../utlis/nextInvoice.js";
import parseBase64  from "../utlis/parseBase64.js";  

// Receipts per income/expense entry. Photos are compressed in the browser (~1.5 MB each);
// the total cap keeps the transaction document well under MongoDB's 16 MB limit.
const MAX_ATTACHMENTS = 5;
const MAX_TOTAL_ATTACHMENT_BYTES = 12 * 1024 * 1024;
// CommonJS style



export const CreatePayment = async (req, res) => {
  try {
    const {
      type,
      category,
      subCategory,
      expenseType,
      entryType,
      remark,
      amount,
      cash,
      rbl,
      bank,
      upi,
      paymentMethod,
      bankAccount,
      locCode,
      isAdminLevel,
      quantity,
      date,
      invoiceNo,        // may be omitted
      isSecurityReturn,
      attachment,       // 🔺 ADDED  (base-64 string from React)
      attachments       // several receipts: array of base-64 data URLs (first one = `attachment`)
    } = req.body;

    const attachmentList = (Array.isArray(attachments) && attachments.length > 0
      ? attachments
      : (attachment ? [attachment] : [])
    ).filter((value) => typeof value === "string" && value.trim() !== "");

    /* ───────── basic validation ───────── */
    const normalizedType = String(type || "").trim();
    const normalizedPaymentMethod = String(paymentMethod || "").toLowerCase().trim();
    const numericAmount = Number(amount);
    const isExpense = normalizedType.toLowerCase() === "expense";

    if (
      !normalizedType || !String(category || "").trim() || !Number.isFinite(numericAmount) || numericAmount === 0 ||
      cash === undefined || bank === undefined || upi === undefined ||
      !["cash", "bank", "upi", "split"].includes(normalizedPaymentMethod) || !date || !String(locCode || "").trim()
    ) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    if (Number.isNaN(new Date(date).getTime())) {
      return res.status(400).json({ message: "Invalid transaction date" });
    }

    if (isExpense && attachmentList.length === 0) {
      return res.status(400).json({ message: "Receipt attachment is required for an expense" });
    }

    const paymentParts = [cash, bank, upi].map((value) => Number(value || 0));
    if (paymentParts.some((value) => !Number.isFinite(value))) {
      return res.status(400).json({ message: "Payment amounts must be valid numbers" });
    }
    if (
      normalizedPaymentMethod === "split" &&
      Math.abs(paymentParts.reduce((sum, value) => sum + Math.abs(value), 0) - Math.abs(numericAmount)) > 0.01
    ) {
      return res.status(400).json({ message: "Cash, bank, and UPI split must equal the total amount" });
    }

    /* ───────── decide if we need an invoice ───────── */
    const isMoneyTransfer =
      normalizedType.toLowerCase() === "money transfer" &&
      ["cash to bank", "bank to cash", "bulk amount transfer"].includes(String(category).toLowerCase().trim());

    let finalInvoice = invoiceNo; // keep client’s invoice if sent

    if (!finalInvoice) {
      if (isSecurityReturn) {
        finalInvoice = `SECURITY-${locCode}-${Date.now()}`;
      } else if (isMoneyTransfer) {
        finalInvoice = `TRANSFER-${locCode}-${Date.now()}`;
      } else {
        finalInvoice = await nextInvoice(locCode);
      }
    }

    /* ───────── decode the attachments (if any) ───────── */
    if (attachmentList.length > MAX_ATTACHMENTS) {
      return res.status(400).json({ message: `You can attach up to ${MAX_ATTACHMENTS} files` });
    }
    let decodedAttachments = [];
    try {
      decodedAttachments = attachmentList.map((value, index) => {
        const parsed = parseBase64(value);        // { filename, contentType, data }
        if (attachmentList.length > 1) {
          parsed.filename = parsed.filename.replace(/^receipt-(\d+)/, `receipt-$1-${index + 1}`);
        }
        return parsed;
      });
    } catch (err) {
      return res.status(400).json({ message: "Invalid attachment data" });
    }
    const totalAttachmentBytes = decodedAttachments.reduce((sum, a) => sum + (a.data?.length || 0), 0);
    if (totalAttachmentBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      return res.status(413).json({ message: `Attachments are too large (max ${MAX_TOTAL_ATTACHMENT_BYTES / (1024 * 1024)} MB in total)` });
    }
    const attachmentObj = decodedAttachments[0];  // 🔺 ADDED
    const additionalAttachments = decodedAttachments.length > 1 ? decodedAttachments.slice(1) : undefined;

    /* ───────── create & save ───────── */
    const expenseValue = (value) => {
      const numericValue = Number(value || 0);
      if (!isExpense) return String(value ?? "0");
      return numericValue === 0 ? "0" : String(-Math.abs(numericValue));
    };

    const newTx = await Transaction.create({
      type: isExpense ? "expense" : normalizedType,
      category: String(category).trim(),
      subCategory: String(subCategory || "").trim(),
      expenseType: String(expenseType || "").trim(),
      entryType: String(entryType || "").trim(),
      remark,
      amount: expenseValue(amount),
      // The bill value of an income/expense entry is its amount; it is stored so that
      // editing the entry later never changes it
      billValue: Number(expenseValue(amount)) || 0,
      quantity,
      cash: expenseValue(cash),
      rbl: expenseValue(rbl || 0),
      bank: expenseValue(bank),
      upi: expenseValue(upi),
      locCode: String(locCode).trim(),
      paymentMethod: normalizedPaymentMethod,
      bankAccount: String(bankAccount || "").trim(),
      isAdminLevel: isAdminLevel === true || isAdminLevel === "true",
      date,
      invoiceNo: finalInvoice,
      attachment: attachmentObj,                    // 🔺 ADDED
      additionalAttachments
    });

    // A newly recorded payment must be visible immediately to optimized reports.
    clearCachePattern("transactions:");

    // ✅ Propagate cash to CloseTransaction for date >= txDate
    const cashAmount = Number(newTx.cash) || 0;
    if (cashAmount !== 0 && locCode && date) {
      await propagateCashDiff(locCode, date, cashAmount, true);
    }

    const created = newTx.toObject();
    delete created.attachment;
    delete created.additionalAttachments;
    created.attachmentCount = decodedAttachments.length;
    res.status(201).json(created);

  } catch (err) {
    console.error("CreatePayment error:", err);
    if (err.code === 11000 && err.keyPattern?.invoiceNo) {
      return res.status(409).json({ message: "Duplicate invoice number" });
    }
    res.status(500).json({ message: "Server error", error: err.message });
  }
};


/* ========= download route handler (keep in same file or split) ========= */
// GET /transaction/:id/attachment            -> the receipt (or a page showing all receipts when there are several)
// GET /transaction/:id/attachment?index=N    -> receipt N (0-based), shown inline
// GET /transaction/:id/attachment?index=N&download=1 -> receipt N as a download
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));

export const DownloadAttachment = async (req, res) => {
  try {
    const tx = await Transaction
      .findById(req.params.id)
      .select("attachment +additionalAttachments invoiceNo");

    const files = [
      ...(tx?.attachment?.data ? [tx.attachment] : []),
      ...((tx?.additionalAttachments || []).filter((a) => a?.data)),
    ];
    if (files.length === 0) {
      return res.status(404).json({ message: "Attachment not found" });
    }

    const sendFile = (file, disposition) => res
      .set({
        "Content-Type":        file.contentType,
        "Content-Disposition": `${disposition}; filename="${String(file.filename || "receipt").replace(/["\r\n]/g, "")}"`
      })
      .send(file.data);

    if (req.query.index !== undefined) {
      const index = Number.parseInt(req.query.index, 10);
      if (!Number.isInteger(index) || index < 0 || index >= files.length) {
        return res.status(404).json({ message: "Attachment not found" });
      }
      return sendFile(files[index], req.query.download ? "attachment" : "inline");
    }

    // A single receipt keeps the original behaviour (direct download).
    if (files.length === 1) return sendFile(files[0], "attachment");

    // Several receipts: a small page showing each one, so every existing "View" link works.
    const base = `${req.baseUrl}${req.path}`;
    const cards = files.map((file, i) => {
      const src = `${base}?index=${i}`;
      const isImage = String(file.contentType || "").startsWith("image/");
      return `<figure>
        ${isImage ? `<a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="Receipt ${i + 1}"></a>` : `<div class="file">${escapeHtml(file.contentType)}</div>`}
        <figcaption>Receipt ${i + 1} of ${files.length} · <a href="${src}" target="_blank" rel="noopener">Open</a> · <a href="${src}&download=1">Download</a></figcaption>
      </figure>`;
    }).join("");
    res.set("Content-Type", "text/html; charset=utf-8").send(`<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Receipts ${escapeHtml(tx.invoiceNo || "")}</title>
<style>
  body{margin:0;padding:24px 16px;font-family:system-ui,-apple-system,sans-serif;background:#f7f7f7;color:#212121}
  h1{font-size:18px;margin:0 0 16px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
  figure{margin:0;background:#fff;border:1px solid #e9e9e9;border-radius:12px;padding:10px}
  img{width:100%;height:auto;max-height:70vh;object-fit:contain;border-radius:8px;background:#fafafa;display:block}
  .file{padding:40px;text-align:center;color:#6a6a6a}
  figcaption{font-size:13px;margin-top:8px;color:#6a6a6a}
  a{color:#F2572B}
</style></head>
<body><h1>Receipts${tx.invoiceNo ? ` · ${escapeHtml(tx.invoiceNo)}` : ""} (${files.length})</h1><div class="grid">${cards}</div></body></html>`);
  } catch (err) {
    res.status(500).json({ message: "Download failed", error: err.message });
  }
};






export const GetPayment = async (req, res) => {
    try {
        const { LocCode, DateFrom, DateTo } = req.query;

        console.log(`\n📊 GetPayment Request:`);
        console.log(`   LocCode: "${LocCode}"`);
        console.log(`   DateFrom: "${DateFrom}"`);
        console.log(`   DateTo: "${DateTo}"`);

        if (!DateFrom || !DateTo) {
            return res.status(400).json({ message: "Both 'DateFrom' and 'DateTo' are required" });
        }

        // Convert to Date objects and normalize to start and end of the day
        const fromDate = new Date(DateFrom);
        const toDate = new Date(DateTo);

        fromDate.setUTCHours(0, 0, 0, 0); // Start of the day
        toDate.setUTCHours(23, 59, 59, 999); // End of the day

        console.log(`   Parsed fromDate: ${fromDate.toISOString()}`);
        console.log(`   Parsed toDate: ${toDate.toISOString()}`);

        // Build query — if LocCode is "all" or omitted, fetch all stores
        const query = { date: { $gte: fromDate, $lte: toDate } };
        if (LocCode && LocCode !== "all") {
            query.locCode = String(LocCode);
        }

        // Query transactions based on LocCode and Date Range — exclude binary attachment but include hasAttachment flag
        const transactions = await Transaction.aggregate([
          { $match: query },
          {
            $addFields: {
              hasAttachment: { $cond: [{ $gt: [{ $ifNull: ["$attachment.data", null] }, null] }, true, false] },
              attachmentFilename: "$attachment.filename"
            }
          },
          { $project: { attachment: 0, additionalAttachments: 0 } },
          { $sort: { date: -1 } }
        ]).option({ allowDiskUse: true });

        console.log(`   Found ${transactions.length} transactions`);
        
        // ✅ Lightweight logging - only log summary info, not full objects
        if (transactions.length === 0) {
            console.log(`   ⚠️ No transactions found for this query`);
        }

        res.status(200).json({
            data: transactions
        });
    } catch (error) {
        console.error("GetPayment error:", error);
        res.status(500).json({ message: "Server error", error: error.message });
        
    }
};





