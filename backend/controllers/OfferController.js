import mongoose from "mongoose";
import LoyaltyRule from "../model/LoyaltyRule.js";
import LoyaltyAccount from "../model/LoyaltyAccount.js";
import GiftCard from "../model/GiftCard.js";
import Voucher from "../model/Voucher.js";
import {
  round2,
  normalizePhone,
  normalizeCode,
  generateOfferCode,
  getOrCreateLoyaltyRule,
  expireLoyaltyPointsOnAccount,
  consumeEarnLotsFifo,
  computeVoucherDiscount,
  computeGiftCardRedemption,
  previewOffersForInvoice,
  postGiftCardSaleLiabilityTransaction,
  getOffersAnalyticsSummary,
} from "../utils/offerService.js";

// ============================================================
// 1. LOYALTY POINTS
// ============================================================

export const getLoyaltyRules = async (_req, res) => {
  try {
    const rule = await getOrCreateLoyaltyRule();
    res.status(200).json({ success: true, data: rule });
  } catch (error) {
    console.error("getLoyaltyRules error:", error);
    res.status(500).json({ message: "Failed to load loyalty rules", error: error.message });
  }
};

export const updateLoyaltyRules = async (req, res) => {
  try {
    const {
      isEnabled,
      earnPointsPerUnit,
      spendAmountPerUnit,
      pointValue,
      minRedeemPoints,
      maxRedeemPercentOfBill,
      expiryDays,
      allowEarnOnRedeemedBill,
      reverseOnReturn,
      updatedBy,
    } = req.body;

    const rule = await getOrCreateLoyaltyRule();

    if (typeof isEnabled === "boolean") rule.isEnabled = isEnabled;
    if (earnPointsPerUnit !== undefined) rule.earnPointsPerUnit = Math.max(0, Number(earnPointsPerUnit) || 0);
    if (spendAmountPerUnit !== undefined) rule.spendAmountPerUnit = Math.max(1, Number(spendAmountPerUnit) || 100);
    if (pointValue !== undefined) rule.pointValue = Math.max(0.01, Number(pointValue) || 1);
    if (minRedeemPoints !== undefined) rule.minRedeemPoints = Math.max(0, Number(minRedeemPoints) || 0);
    if (maxRedeemPercentOfBill !== undefined) {
      rule.maxRedeemPercentOfBill = Math.min(100, Math.max(0, Number(maxRedeemPercentOfBill) || 0));
    }
    if (expiryDays !== undefined) rule.expiryDays = Math.max(0, Number(expiryDays) || 0);
    if (typeof allowEarnOnRedeemedBill === "boolean") rule.allowEarnOnRedeemedBill = allowEarnOnRedeemedBill;
    if (typeof reverseOnReturn === "boolean") rule.reverseOnReturn = reverseOnReturn;
    if (updatedBy) rule.updatedBy = updatedBy;

    await rule.save();
    res.status(200).json({ success: true, message: "Loyalty rules saved", data: rule });
  } catch (error) {
    console.error("updateLoyaltyRules error:", error);
    res.status(500).json({ message: "Failed to update loyalty rules", error: error.message });
  }
};

export const getLoyaltyAccounts = async (req, res) => {
  try {
    const { search = "", locCode } = req.query;
    const query = {};
    if (locCode && locCode !== "all") {
      query.locCode = locCode;
    }
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ customerName: rx }, { customerPhone: rx }];
    }

    const [rule, accounts] = await Promise.all([
      getOrCreateLoyaltyRule(),
      LoyaltyAccount.find(query).sort({ lastActivityAt: -1, updatedAt: -1 }),
    ]);

    const now = new Date();
    const pointValue = Number(rule.pointValue) || 1;
    let totalActivePoints = 0;
    let totalEarned = 0;
    let totalRedeemed = 0;
    let totalExpired = 0;

    const results = [];
    for (const acc of accounts) {
      const { changed } = expireLoyaltyPointsOnAccount(acc, now);
      if (changed) await acc.save();

      totalActivePoints += Number(acc.pointsBalance) || 0;
      totalEarned += Number(acc.totalEarned) || 0;
      totalRedeemed += Number(acc.totalRedeemed) || 0;
      totalExpired += Number(acc.totalExpired) || 0;

      results.push({
        _id: acc._id,
        customerPhone: acc.customerPhone,
        customerName: acc.customerName,
        pointsBalance: acc.pointsBalance,
        pointsValue: round2((Number(acc.pointsBalance) || 0) * pointValue),
        totalEarned: acc.totalEarned,
        totalRedeemed: acc.totalRedeemed,
        totalExpired: acc.totalExpired,
        locCode: acc.locCode,
        storeName: acc.storeName,
        lastActivityAt: acc.lastActivityAt,
        transactionCount: acc.transactions?.length || 0,
        transactions: (acc.transactions || []).slice().reverse(),
      });
    }

    res.status(200).json({
      success: true,
      data: results,
      summary: {
        totalCustomers: results.length,
        totalActivePoints: round2(totalActivePoints),
        pointsLiabilityValue: round2(totalActivePoints * pointValue),
        totalEarned: round2(totalEarned),
        totalRedeemed: round2(totalRedeemed),
        totalExpired: round2(totalExpired),
        pointValue,
      },
      rule,
    });
  } catch (error) {
    console.error("getLoyaltyAccounts error:", error);
    res.status(500).json({ message: "Failed to load loyalty accounts", error: error.message });
  }
};

export const getLoyaltyBalance = async (req, res) => {
  try {
    const cleanPhone = normalizePhone(req.query.phone);
    if (!cleanPhone) {
      return res.status(400).json({ message: "Valid customer phone number is required" });
    }

    const [rule, account] = await Promise.all([
      getOrCreateLoyaltyRule(),
      LoyaltyAccount.findOne({ customerPhone: cleanPhone }),
    ]);

    if (!account) {
      return res.status(200).json({
        success: true,
        found: false,
        data: {
          customerPhone: cleanPhone,
          customerName: "",
          pointsBalance: 0,
          pointsValue: 0,
          totalEarned: 0,
          totalRedeemed: 0,
          transactions: [],
        },
        rule,
      });
    }

    const { changed } = expireLoyaltyPointsOnAccount(account, new Date());
    if (changed) await account.save();

    const pointValue = Number(rule.pointValue) || 1;
    res.status(200).json({
      success: true,
      found: true,
      data: {
        _id: account._id,
        customerPhone: account.customerPhone,
        customerName: account.customerName,
        pointsBalance: account.pointsBalance,
        pointsValue: round2(account.pointsBalance * pointValue),
        totalEarned: account.totalEarned,
        totalRedeemed: account.totalRedeemed,
        totalExpired: account.totalExpired,
        transactions: (account.transactions || []).slice().reverse(),
      },
      rule,
    });
  } catch (error) {
    console.error("getLoyaltyBalance error:", error);
    res.status(500).json({ message: "Failed to lookup loyalty balance", error: error.message });
  }
};

export const adjustLoyaltyPoints = async (req, res) => {
  try {
    const {
      customerPhone,
      customerName = "",
      adjustmentType = "add", // "add" | "deduct"
      points,
      reason = "",
      locCode = "",
      storeName = "",
      createdBy = "",
    } = req.body;

    const cleanPhone = normalizePhone(customerPhone);
    const pts = Math.floor(Number(points) || 0);
    if (!cleanPhone) {
      return res.status(400).json({ message: "Valid customer phone number is required" });
    }
    if (pts <= 0) {
      return res.status(400).json({ message: "Points must be greater than 0" });
    }
    if (!reason.trim()) {
      return res.status(400).json({ message: "A reason is required for manual point adjustments" });
    }

    const now = new Date();
    const rule = await getOrCreateLoyaltyRule();
    let account = await LoyaltyAccount.findOne({ customerPhone: cleanPhone });

    if (!account) {
      if (adjustmentType === "deduct") {
        return res.status(400).json({ message: "Customer has 0 points; cannot deduct" });
      }
      account = new LoyaltyAccount({
        customerPhone: cleanPhone,
        customerName: customerName.trim(),
        pointsBalance: 0,
        locCode,
        storeName,
      });
    } else {
      expireLoyaltyPointsOnAccount(account, now);
      if (customerName.trim() && !account.customerName) {
        account.customerName = customerName.trim();
      }
    }

    const pointValue = Number(rule.pointValue) || 1;
    if (adjustmentType === "deduct") {
      if (pts > account.pointsBalance) {
        return res.status(400).json({
          message: `Cannot deduct ${pts} points; customer only has ${account.pointsBalance} points`,
        });
      }
      consumeEarnLotsFifo(account, pts);
      account.pointsBalance = round2(account.pointsBalance - pts);
      account.totalAdjusted = round2((account.totalAdjusted || 0) - pts);
      account.transactions.push({
        type: "adjust_deduct",
        points: pts,
        pointsDelta: -pts,
        amountValue: round2(pts * pointValue),
        balanceAfter: account.pointsBalance,
        reason: reason.trim(),
        locCode,
        storeName,
        createdBy,
        createdAt: now,
      });
    } else {
      const expiryDays = Number(rule.expiryDays) || 0;
      const expiresAt = expiryDays > 0 ? new Date(now.getTime() + expiryDays * 86400000) : null;
      account.pointsBalance = round2(account.pointsBalance + pts);
      account.totalEarned = round2((account.totalEarned || 0) + pts);
      account.totalAdjusted = round2((account.totalAdjusted || 0) + pts);
      account.transactions.push({
        type: "adjust_add",
        points: pts,
        pointsDelta: pts,
        amountValue: round2(pts * pointValue),
        balanceAfter: account.pointsBalance,
        reason: reason.trim(),
        locCode,
        storeName,
        expiresAt,
        remainingPoints: pts,
        expired: false,
        createdBy,
        createdAt: now,
      });
    }

    account.lastActivityAt = now;
    await account.save();

    res.status(200).json({
      success: true,
      message: `Successfully ${adjustmentType === "deduct" ? "deducted" : "added"} ${pts} points`,
      data: account,
    });
  } catch (error) {
    console.error("adjustLoyaltyPoints error:", error);
    res.status(500).json({ message: "Failed to adjust loyalty points", error: error.message });
  }
};

export const runLoyaltyExpirySweep = async (_req, res) => {
  try {
    const accounts = await LoyaltyAccount.find({ pointsBalance: { $gt: 0 } });
    const now = new Date();
    let totalExpiredPoints = 0;
    let affectedCustomers = 0;

    for (const acc of accounts) {
      const { expiredPoints, changed } = expireLoyaltyPointsOnAccount(acc, now);
      if (changed) {
        await acc.save();
        if (expiredPoints > 0) {
          totalExpiredPoints += expiredPoints;
          affectedCustomers += 1;
        }
      }
    }

    res.status(200).json({
      success: true,
      message:
        affectedCustomers > 0
          ? `Expired ${totalExpiredPoints} points across ${affectedCustomers} customer(s)`
          : "No expired points found",
      totalExpiredPoints,
      affectedCustomers,
    });
  } catch (error) {
    console.error("runLoyaltyExpirySweep error:", error);
    res.status(500).json({ message: "Failed to run expiry sweep", error: error.message });
  }
};

// ============================================================
// 2. GIFT CARDS
// ============================================================

export const getGiftCards = async (req, res) => {
  try {
    const { search = "", status = "all", locCode } = req.query;
    const query = {};
    if (locCode && locCode !== "all") {
      query.locCode = locCode;
    }
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ code: rx }, { customerName: rx }, { customerPhone: rx }];
    }

    const cards = await GiftCard.find(query).sort({ createdAt: -1 });
    const now = new Date();

    // Auto-mark expired cards
    let totalSoldValue = 0;
    let totalActiveLiability = 0;
    let totalRedeemedValue = 0;
    let activeCount = 0;

    const processed = [];
    for (const card of cards) {
      if (
        card.expiryDate &&
        card.status !== "expired" &&
        card.status !== "redeemed" &&
        new Date(card.expiryDate).getTime() < now.getTime()
      ) {
        card.status = "expired";
        await card.save();
      }

      totalSoldValue += Number(card.initialValue) || 0;
      totalRedeemedValue += Math.max(0, (Number(card.initialValue) || 0) - (Number(card.balance) || 0));
      if (card.status === "active" || card.status === "partially_used") {
        totalActiveLiability += Number(card.balance) || 0;
        activeCount += 1;
      }

      if (status === "all" || card.status === status) {
        processed.push({
          ...card.toObject(),
          transactions: (card.transactions || []).slice().reverse(),
        });
      }
    }

    res.status(200).json({
      success: true,
      data: processed,
      summary: {
        totalCards: cards.length,
        activeCards: activeCount,
        totalSoldValue: round2(totalSoldValue),
        totalActiveLiability: round2(totalActiveLiability),
        totalRedeemedValue: round2(totalRedeemedValue),
      },
    });
  } catch (error) {
    console.error("getGiftCards error:", error);
    res.status(500).json({ message: "Failed to load gift cards", error: error.message });
  }
};

export const createGiftCard = async (req, res) => {
  try {
    const {
      code,
      initialValue,
      customerName = "",
      customerPhone = "",
      paymentMethod = "cash",
      issuedStore = "",
      locCode = "",
      expiryDate = null,
      notes = "",
      activateImmediately = true,
      createdBy = "",
    } = req.body;

    const value = round2(Number(initialValue) || 0);
    if (value <= 0) {
      return res.status(400).json({ message: "Gift card value must be greater than ₹0" });
    }

    let finalCode = normalizeCode(code);
    if (!finalCode) {
      // Generate guaranteed unique code
      for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = generateOfferCode("GC", 2, 4);
        const exists = await GiftCard.exists({ code: candidate });
        if (!exists) {
          finalCode = candidate;
          break;
        }
      }
    } else {
      const exists = await GiftCard.exists({ code: finalCode });
      if (exists) {
        return res.status(409).json({ message: `Gift card code "${finalCode}" already exists` });
      }
    }

    const now = new Date();
    const normalizedMethod = ["cash", "bank", "upi"].includes(String(paymentMethod).toLowerCase())
      ? String(paymentMethod).toLowerCase()
      : "cash";

    const card = await GiftCard.create({
      code: finalCode,
      initialValue: value,
      balance: value,
      status: activateImmediately ? "active" : "inactive",
      customerName: customerName.trim(),
      customerPhone: normalizePhone(customerPhone),
      paymentMethod: normalizedMethod,
      issuedStore,
      locCode: locCode || "001",
      issuedDate: now,
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      notes: notes.trim(),
      createdBy,
      transactions: [
        {
          type: "issue",
          amount: value,
          balanceAfter: value,
          locCode: locCode || "001",
          storeName: issuedStore,
          reason: `Gift card sold via ${normalizedMethod.toUpperCase()}`,
          createdBy,
          createdAt: now,
        },
      ],
    });

    // Record Gift Card sale as a Liability in Daybook / Ledger
    try {
      const liabilityTx = await postGiftCardSaleLiabilityTransaction(card);
      if (liabilityTx) {
        card.soldTransactionId = String(liabilityTx._id);
        await card.save();
      }
    } catch (txErr) {
      console.error("Gift card liability ledger posting failed:", txErr.message);
    }

    res.status(201).json({
      success: true,
      message: `Gift card ${card.code} created for ₹${value.toFixed(2)}`,
      data: card,
    });
  } catch (error) {
    console.error("createGiftCard error:", error);
    res.status(500).json({ message: "Failed to create gift card", error: error.message });
  }
};

export const lookupGiftCard = async (req, res) => {
  try {
    const cleanCode = normalizeCode(req.query.code);
    if (!cleanCode) {
      return res.status(400).json({ message: "Gift card code is required" });
    }

    const card = await GiftCard.findOne({ code: cleanCode });
    if (!card) {
      return res.status(404).json({ success: false, message: "Gift card not found" });
    }

    if (
      card.expiryDate &&
      card.status !== "expired" &&
      card.status !== "redeemed" &&
      new Date(card.expiryDate).getTime() < Date.now()
    ) {
      card.status = "expired";
      await card.save();
    }

    res.status(200).json({
      success: true,
      data: {
        ...card.toObject(),
        transactions: (card.transactions || []).slice().reverse(),
      },
    });
  } catch (error) {
    console.error("lookupGiftCard error:", error);
    res.status(500).json({ message: "Failed to lookup gift card", error: error.message });
  }
};

export const updateGiftCardStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, reason = "", createdBy = "" } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid gift card ID" });
    }
    if (!["active", "inactive"].includes(status)) {
      return res.status(400).json({ message: "Status must be 'active' or 'inactive'" });
    }

    const card = await GiftCard.findById(id);
    if (!card) return res.status(404).json({ message: "Gift card not found" });
    if (card.status === "redeemed") {
      return res.status(400).json({ message: "Fully redeemed gift cards cannot be modified" });
    }
    if (card.status === "expired") {
      return res.status(400).json({ message: "Expired gift cards cannot be activated" });
    }

    const nextStatus =
      status === "active"
        ? card.balance < card.initialValue
          ? "partially_used"
          : "active"
        : "inactive";

    card.status = nextStatus;
    card.transactions.push({
      type: status === "active" ? "activate" : "deactivate",
      amount: 0,
      balanceAfter: card.balance,
      locCode: card.locCode,
      storeName: card.issuedStore,
      reason: reason.trim() || (status === "active" ? "Card activated" : "Card deactivated"),
      createdBy,
      createdAt: new Date(),
    });
    await card.save();

    res.status(200).json({ success: true, message: "Gift card status updated", data: card });
  } catch (error) {
    console.error("updateGiftCardStatus error:", error);
    res.status(500).json({ message: "Failed to update gift card status", error: error.message });
  }
};

// ============================================================
// 3. VOUCHERS
// ============================================================

export const getVouchers = async (req, res) => {
  try {
    const { search = "", status = "all", discountType = "all" } = req.query;
    const query = {};
    if (discountType !== "all") {
      query.discountType = discountType;
    }
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ code: rx }, { name: rx }, { batchName: rx }];
    }

    const vouchers = await Voucher.find(query).sort({ createdAt: -1 });
    const now = new Date();

    let activeCount = 0;
    let usedCount = 0;
    let expiredCount = 0;
    let totalRedemptions = 0;
    let totalDiscountGiven = 0;

    const processed = [];
    for (const v of vouchers) {
      if (v.validUntil && v.status === "active") {
        const end = new Date(v.validUntil);
        end.setHours(23, 59, 59, 999);
        if (end.getTime() < now.getTime()) {
          v.status = "expired";
          await v.save();
        }
      }

      if (v.status === "active") activeCount++;
      else if (v.status === "used") usedCount++;
      else if (v.status === "expired") expiredCount++;

      totalRedemptions += Number(v.usedCount) || 0;
      totalDiscountGiven += (v.redemptions || [])
        .filter((r) => r.status === "applied")
        .reduce((s, r) => s + (Number(r.discountApplied) || 0), 0);

      if (status === "all" || v.status === status) {
        processed.push({
          ...v.toObject(),
          redemptions: (v.redemptions || []).slice().reverse(),
        });
      }
    }

    res.status(200).json({
      success: true,
      data: processed,
      summary: {
        totalVouchers: vouchers.length,
        activeVouchers: activeCount,
        usedVouchers: usedCount,
        expiredVouchers: expiredCount,
        totalRedemptions,
        totalDiscountGiven: round2(totalDiscountGiven),
      },
    });
  } catch (error) {
    console.error("getVouchers error:", error);
    res.status(500).json({ message: "Failed to load vouchers", error: error.message });
  }
};

export const createVoucher = async (req, res) => {
  try {
    const {
      code,
      name,
      discountType = "fixed",
      discountValue,
      maxDiscountAmount = 0,
      minBillAmount = 0,
      validFrom,
      validUntil,
      usageLimit = 1,
      applicableStores = [],
      applicableCategories = [],
      applicableItems = [],
      notes = "",
      locCode = "",
      createdBy = "",
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Voucher name is required" });
    }
    const val = Number(discountValue) || 0;
    if (val <= 0) {
      return res.status(400).json({ message: "Discount value must be greater than 0" });
    }
    if (discountType === "percentage" && val > 100) {
      return res.status(400).json({ message: "Percentage discount cannot exceed 100%" });
    }

    let finalCode = normalizeCode(code);
    if (!finalCode) {
      for (let i = 0; i < 10; i++) {
        const candidate = generateOfferCode("VCH", 2, 4);
        if (!(await Voucher.exists({ code: candidate }))) {
          finalCode = candidate;
          break;
        }
      }
    } else if (await Voucher.exists({ code: finalCode })) {
      return res.status(409).json({ message: `Voucher code "${finalCode}" already exists` });
    }

    const voucher = await Voucher.create({
      code: finalCode,
      name: name.trim(),
      discountType,
      discountValue: round2(val),
      maxDiscountAmount: round2(Math.max(0, Number(maxDiscountAmount) || 0)),
      minBillAmount: round2(Math.max(0, Number(minBillAmount) || 0)),
      validFrom: validFrom ? new Date(validFrom) : new Date(),
      validUntil: validUntil ? new Date(validUntil) : null,
      usageLimit: Math.max(0, Math.floor(Number(usageLimit) || 0)),
      applicableStores: Array.isArray(applicableStores) ? applicableStores.filter(Boolean) : [],
      applicableCategories: Array.isArray(applicableCategories)
        ? applicableCategories.filter(Boolean)
        : [],
      applicableItems: Array.isArray(applicableItems) ? applicableItems.filter(Boolean) : [],
      status: "active",
      notes: notes.trim(),
      locCode,
      createdBy,
    });

    res.status(201).json({
      success: true,
      message: `Voucher ${voucher.code} created`,
      data: voucher,
    });
  } catch (error) {
    console.error("createVoucher error:", error);
    res.status(500).json({ message: "Failed to create voucher", error: error.message });
  }
};

export const createBulkVouchers = async (req, res) => {
  try {
    const {
      prefix = "PROMO",
      count = 10,
      name,
      batchName = "",
      discountType = "fixed",
      discountValue,
      maxDiscountAmount = 0,
      minBillAmount = 0,
      validFrom,
      validUntil,
      usageLimit = 1,
      applicableStores = [],
      applicableCategories = [],
      applicableItems = [],
      notes = "",
      locCode = "",
      createdBy = "",
    } = req.body;

    const totalCount = Math.min(500, Math.max(1, Math.floor(Number(count) || 0)));
    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Voucher campaign name is required" });
    }
    const val = Number(discountValue) || 0;
    if (val <= 0) {
      return res.status(400).json({ message: "Discount value must be greater than 0" });
    }
    if (discountType === "percentage" && val > 100) {
      return res.status(400).json({ message: "Percentage discount cannot exceed 100%" });
    }

    const batchId = `BATCH-${Date.now()}`;
    const codesSet = new Set();
    const docs = [];

    let attempts = 0;
    while (codesSet.size < totalCount && attempts < totalCount * 5) {
      attempts++;
      const candidate = generateOfferCode(prefix || "VCH", 2, 4);
      if (!codesSet.has(candidate)) {
        codesSet.add(candidate);
      }
    }

    // Ensure none exist in DB
    const existing = await Voucher.find({ code: { $in: [...codesSet] } }).select("code").lean();
    const existingSet = new Set(existing.map((e) => e.code));

    for (const code of codesSet) {
      if (existingSet.has(code)) continue;
      docs.push({
        code,
        name: name.trim(),
        batchId,
        batchName: batchName.trim() || name.trim(),
        discountType,
        discountValue: round2(val),
        maxDiscountAmount: round2(Math.max(0, Number(maxDiscountAmount) || 0)),
        minBillAmount: round2(Math.max(0, Number(minBillAmount) || 0)),
        validFrom: validFrom ? new Date(validFrom) : new Date(),
        validUntil: validUntil ? new Date(validUntil) : null,
        usageLimit: Math.max(0, Math.floor(Number(usageLimit) || 0)),
        applicableStores: Array.isArray(applicableStores) ? applicableStores.filter(Boolean) : [],
        applicableCategories: Array.isArray(applicableCategories)
          ? applicableCategories.filter(Boolean)
          : [],
        applicableItems: Array.isArray(applicableItems) ? applicableItems.filter(Boolean) : [],
        status: "active",
        notes: notes.trim(),
        locCode,
        createdBy,
      });
    }

    const created = await Voucher.insertMany(docs);
    res.status(201).json({
      success: true,
      message: `Generated ${created.length} bulk voucher codes`,
      batchId,
      count: created.length,
      data: created,
    });
  } catch (error) {
    console.error("createBulkVouchers error:", error);
    res.status(500).json({ message: "Failed to generate bulk vouchers", error: error.message });
  }
};

export const validateVoucherEndpoint = async (req, res) => {
  try {
    const { code, subTotal = 0, locCode = "", branch = "", lineItems = [] } = req.body;
    const cleanCode = normalizeCode(code);
    if (!cleanCode) {
      return res.status(400).json({ valid: false, message: "Voucher code is required" });
    }

    const voucher = await Voucher.findOne({ code: cleanCode }).lean();
    const result = computeVoucherDiscount({
      voucher,
      subTotal,
      locCode,
      branch,
      lineItems,
      now: new Date(),
    });

    res.status(200).json({
      success: result.valid,
      valid: result.valid,
      message: result.reason || "Voucher is valid",
      discountAmount: result.discountAmount,
      voucher: voucher
        ? {
            _id: voucher._id,
            code: voucher.code,
            name: voucher.name,
            discountType: voucher.discountType,
            discountValue: voucher.discountValue,
            maxDiscountAmount: voucher.maxDiscountAmount,
            minBillAmount: voucher.minBillAmount,
          }
        : null,
    });
  } catch (error) {
    console.error("validateVoucherEndpoint error:", error);
    res.status(500).json({ valid: false, message: "Failed to validate voucher", error: error.message });
  }
};

export const updateVoucherStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid voucher ID" });
    }
    if (!["active", "inactive"].includes(status)) {
      return res.status(400).json({ message: "Status must be 'active' or 'inactive'" });
    }

    const voucher = await Voucher.findById(id);
    if (!voucher) return res.status(404).json({ message: "Voucher not found" });
    if (voucher.status === "used") {
      return res.status(400).json({ message: "Fully used voucher cannot be reactivated" });
    }

    voucher.status = status;
    await voucher.save();
    res.status(200).json({ success: true, message: "Voucher status updated", data: voucher });
  } catch (error) {
    console.error("updateVoucherStatus error:", error);
    res.status(500).json({ message: "Failed to update voucher status", error: error.message });
  }
};

export const deleteVoucher = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid voucher ID" });
    }
    const voucher = await Voucher.findById(id);
    if (!voucher) return res.status(404).json({ message: "Voucher not found" });
    if ((voucher.usedCount || 0) > 0) {
      return res.status(400).json({ message: "Cannot delete a voucher that has already been redeemed; deactivate it instead" });
    }
    await voucher.deleteOne();
    res.status(200).json({ success: true, message: "Voucher deleted" });
  } catch (error) {
    console.error("deleteVoucher error:", error);
    res.status(500).json({ message: "Failed to delete voucher", error: error.message });
  }
};

// ============================================================
// 4. INVOICE PREVIEW & ANALYTICS SUMMARY
// ============================================================

export const previewInvoiceOffers = async (req, res) => {
  try {
    const result = await previewOffersForInvoice(req.body || {});
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    console.error("previewInvoiceOffers error:", error);
    res.status(500).json({ message: "Failed to preview offers", error: error.message });
  }
};

export const getOffersSummary = async (req, res) => {
  try {
    const { dateFrom, dateTo, locCode, branch } = req.query;
    const summary = await getOffersAnalyticsSummary({ dateFrom, dateTo, locCode, branch });
    res.status(200).json({ success: true, data: summary });
  } catch (error) {
    console.error("getOffersSummary error:", error);
    res.status(500).json({ message: "Failed to load offers summary", error: error.message });
  }
};
