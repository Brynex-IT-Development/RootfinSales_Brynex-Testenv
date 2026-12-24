import crypto from "crypto";
import LoyaltyRule from "../model/LoyaltyRule.js";
import LoyaltyAccount from "../model/LoyaltyAccount.js";
import GiftCard from "../model/GiftCard.js";
import Voucher from "../model/Voucher.js";
import SalesInvoice from "../model/SalesInvoice.js";
import Transaction from "../model/Transaction.js";

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const normalizePhone = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  // Keep last 10 digits for standard mobile numbers if prefixed with country code (e.g. 91)
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(-10);
  }
  return digits;
};

export const normalizeCode = (code) =>
  String(code || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");

export const generateOfferCode = (prefix = "GC", segments = 2, segmentLen = 4) => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // omit ambiguous 0/O/1/I
  const parts = [];
  for (let s = 0; s < segments; s++) {
    let seg = "";
    const bytes = crypto.randomBytes(segmentLen);
    for (let i = 0; i < segmentLen; i++) {
      seg += alphabet[bytes[i] % alphabet.length];
    }
    parts.push(seg);
  }
  const cleanPrefix = normalizeCode(prefix).replace(/[^A-Z0-9-]/g, "");
  return cleanPrefix ? `${cleanPrefix}-${parts.join("-")}` : parts.join("-");
};

export const DEFAULT_LOYALTY_RULE = {
  key: "default",
  isEnabled: true,
  earnPointsPerUnit: 1,
  spendAmountPerUnit: 100,
  pointValue: 1,
  minRedeemPoints: 50,
  maxRedeemPercentOfBill: 50,
  expiryDays: 365,
  allowEarnOnRedeemedBill: true,
  reverseOnReturn: true,
};

export async function getOrCreateLoyaltyRule() {
  let rule = await LoyaltyRule.findOne({ key: "default" });
  if (!rule) {
    rule = await LoyaltyRule.create(DEFAULT_LOYALTY_RULE);
  }
  return rule;
}

/**
 * Pure FIFO expiry helper for an in-memory or Mongoose LoyaltyAccount document.
 * Mutates `account` if any earn lots expired and returns `{ expiredPoints, changed }`.
 */
export function expireLoyaltyPointsOnAccount(account, now = new Date()) {
  if (!account || !Array.isArray(account.transactions)) {
    return { expiredPoints: 0, changed: false };
  }
  const nowTime = now instanceof Date ? now.getTime() : new Date(now).getTime();
  let expiredPoints = 0;

  for (const tx of account.transactions) {
    if (
      (tx.type === "earn" || tx.type === "adjust_add") &&
      !tx.expired &&
      tx.expiresAt &&
      new Date(tx.expiresAt).getTime() < nowTime &&
      (Number(tx.remainingPoints) || 0) > 0
    ) {
      expiredPoints += Number(tx.remainingPoints) || 0;
      tx.remainingPoints = 0;
      tx.expired = true;
    }
  }

  if (expiredPoints <= 0) {
    return { expiredPoints: 0, changed: false };
  }

  const actualDeduct = Math.min(Number(account.pointsBalance) || 0, expiredPoints);
  if (actualDeduct <= 0) {
    return { expiredPoints: 0, changed: true };
  }

  account.pointsBalance = Math.max(0, round2((Number(account.pointsBalance) || 0) - actualDeduct));
  account.totalExpired = round2((Number(account.totalExpired) || 0) + actualDeduct);
  account.lastActivityAt = now;
  account.transactions.push({
    type: "expire",
    points: actualDeduct,
    pointsDelta: -actualDeduct,
    amountValue: 0,
    balanceAfter: account.pointsBalance,
    reason: "Points expired automatically per loyalty expiry policy",
    locCode: account.locCode || "",
    storeName: account.storeName || "",
    createdBy: "system",
    createdAt: now,
  });

  return { expiredPoints: actualDeduct, changed: true };
}

/**
 * Consume points FIFO from unexpired earn lots when points are redeemed/deducted.
 */
export function consumeEarnLotsFifo(account, pointsToConsume) {
  let remaining = Number(pointsToConsume) || 0;
  if (!account || !Array.isArray(account.transactions) || remaining <= 0) return;

  for (const tx of account.transactions) {
    if (remaining <= 0) break;
    if ((tx.type === "earn" || tx.type === "adjust_add") && !tx.expired && (Number(tx.remainingPoints) || 0) > 0) {
      const take = Math.min(Number(tx.remainingPoints), remaining);
      tx.remainingPoints = round2(Number(tx.remainingPoints) - take);
      remaining = round2(remaining - take);
    }
  }
}

/**
 * Pure validation & discount computation for a Voucher.
 */
export function computeVoucherDiscount({
  voucher,
  subTotal = 0,
  locCode = "",
  branch = "",
  lineItems = [],
  now = new Date(),
}) {
  if (!voucher) {
    return { valid: false, reason: "Voucher code not found", discountAmount: 0 };
  }

  const nowDate = now instanceof Date ? now : new Date(now);
  const billAmount = Math.max(0, Number(subTotal) || 0);

  if (voucher.status === "inactive") {
    return { valid: false, reason: "Voucher is inactive", discountAmount: 0 };
  }
  if (voucher.status === "used") {
    return { valid: false, reason: "Voucher has already reached its usage limit", discountAmount: 0 };
  }
  if (voucher.status === "expired") {
    return { valid: false, reason: "Voucher has expired", discountAmount: 0 };
  }
  if (voucher.validFrom && new Date(voucher.validFrom).getTime() > nowDate.getTime()) {
    return {
      valid: false,
      reason: `Voucher is not valid until ${new Date(voucher.validFrom).toLocaleDateString("en-IN")}`,
      discountAmount: 0,
    };
  }
  if (voucher.validUntil) {
    const endOfExpiry = new Date(voucher.validUntil);
    endOfExpiry.setHours(23, 59, 59, 999);
    if (endOfExpiry.getTime() < nowDate.getTime()) {
      return { valid: false, reason: "Voucher has expired", discountAmount: 0 };
    }
  }
  const usageLimit = Number(voucher.usageLimit) || 0;
  const usedCount = Number(voucher.usedCount) || 0;
  if (usageLimit > 0 && usedCount >= usageLimit) {
    return { valid: false, reason: "Voucher usage limit reached", discountAmount: 0 };
  }

  const minBill = Number(voucher.minBillAmount) || 0;
  if (minBill > 0 && billAmount < minBill) {
    return {
      valid: false,
      reason: `Minimum bill amount of ₹${minBill.toLocaleString("en-IN")} required`,
      discountAmount: 0,
    };
  }

  // Store applicability check
  const applicableStores = Array.isArray(voucher.applicableStores)
    ? voucher.applicableStores.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean)
    : [];
  if (applicableStores.length > 0 && !applicableStores.includes("all")) {
    const storeCandidates = [locCode, branch]
      .map((s) => String(s || "").trim().toLowerCase())
      .filter(Boolean);
    const storeMatched = storeCandidates.some((c) => applicableStores.includes(c));
    if (!storeMatched) {
      return {
        valid: false,
        reason: "Voucher is not applicable at this store",
        discountAmount: 0,
      };
    }
  }

  // Category & Item applicability check
  const applicableCategories = Array.isArray(voucher.applicableCategories)
    ? voucher.applicableCategories.map((c) => String(c || "").trim().toLowerCase()).filter(Boolean)
    : [];
  const applicableItems = Array.isArray(voucher.applicableItems)
    ? voucher.applicableItems.map((i) => String(i || "").trim().toLowerCase()).filter(Boolean)
    : [];

  let eligibleBase = billAmount;
  if ((applicableCategories.length > 0 || applicableItems.length > 0) && Array.isArray(lineItems) && lineItems.length > 0) {
    const matchingItems = lineItems.filter((li) => {
      const cat = String(li.category || li.itemData?.category || li.itemData?.itemCategory || "").trim().toLowerCase();
      const sku = String(li.sku || li.itemSku || li.itemData?.sku || "").trim().toLowerCase();
      const name = String(li.item || li.itemData?.itemName || "").trim().toLowerCase();
      const id = String(li.itemData?._id || li._id || "").trim().toLowerCase();

      const catOk =
        applicableCategories.length === 0 ||
        applicableCategories.some((ac) => cat && (cat === ac || cat.includes(ac)));
      const itemOk =
        applicableItems.length === 0 ||
        applicableItems.some((ai) => ai === sku || ai === id || (name && name.includes(ai)));
      return catOk && itemOk;
    });

    if (matchingItems.length === 0) {
      return {
        valid: false,
        reason: "Voucher is not applicable to the items in this invoice",
        discountAmount: 0,
      };
    }

    eligibleBase = matchingItems.reduce((sum, li) => sum + (Number(li.amount) || 0), 0);
  }

  let discountAmount = 0;
  if (voucher.discountType === "percentage") {
    discountAmount = round2((eligibleBase * (Number(voucher.discountValue) || 0)) / 100);
    const cap = Number(voucher.maxDiscountAmount) || 0;
    if (cap > 0 && discountAmount > cap) {
      discountAmount = round2(cap);
    }
  } else {
    discountAmount = round2(Number(voucher.discountValue) || 0);
  }

  discountAmount = Math.min(round2(discountAmount), round2(billAmount));

  return {
    valid: true,
    reason: "",
    discountAmount,
    eligibleBase: round2(eligibleBase),
  };
}

/**
 * Pure validation & redemption calculation for a Gift Card.
 */
export function computeGiftCardRedemption({
  giftCard,
  requestedAmount = 0,
  payableAfterDiscounts = 0,
  now = new Date(),
}) {
  if (!giftCard) {
    return { valid: false, reason: "Gift card code not found", redeemedAmount: 0 };
  }

  const nowDate = now instanceof Date ? now : new Date(now);
  if (giftCard.status === "inactive") {
    return { valid: false, reason: "Gift card is not active", redeemedAmount: 0 };
  }
  if (giftCard.status === "redeemed" || (Number(giftCard.balance) || 0) <= 0) {
    return { valid: false, reason: "Gift card has zero remaining balance", redeemedAmount: 0 };
  }
  if (giftCard.status === "expired") {
    return { valid: false, reason: "Gift card has expired", redeemedAmount: 0 };
  }
  if (giftCard.expiryDate) {
    const endOfExpiry = new Date(giftCard.expiryDate);
    endOfExpiry.setHours(23, 59, 59, 999);
    if (endOfExpiry.getTime() < nowDate.getTime()) {
      return { valid: false, reason: "Gift card has expired", redeemedAmount: 0 };
    }
  }

  const available = round2(Number(giftCard.balance) || 0);
  const maxPayable = Math.max(0, round2(Number(payableAfterDiscounts) || 0));
  const desired = requestedAmount > 0 ? round2(Number(requestedAmount)) : Math.min(available, maxPayable);

  if (desired > available + 0.001) {
    return {
      valid: false,
      reason: `Requested ₹${desired.toFixed(2)} exceeds gift card balance ₹${available.toFixed(2)}`,
      redeemedAmount: 0,
    };
  }

  const redeemedAmount = Math.min(desired, available, maxPayable);
  return {
    valid: true,
    reason: "",
    redeemedAmount: round2(redeemedAmount),
    remainingBalanceAfter: round2(available - redeemedAmount),
  };
}

/**
 * Pure loyalty points redemption & earning calculator.
 */
export function computeLoyaltyCalculation({
  rule = DEFAULT_LOYALTY_RULE,
  accountBalance = 0,
  requestedRedeemPoints = 0,
  payableBeforeLoyalty = 0,
  giftCardRedeemedAmount = 0,
}) {
  const enabled = rule?.isEnabled !== false;
  if (!enabled) {
    return {
      valid: true,
      pointsRedeemed: 0,
      loyaltyDiscountAmount: 0,
      pointsEarned: 0,
      reason: "",
    };
  }

  const pointValue = Math.max(0.01, Number(rule.pointValue) || 1);
  const minRedeemPoints = Math.max(0, Number(rule.minRedeemPoints) || 0);
  const maxRedeemPct = Number(rule.maxRedeemPercentOfBill) ?? 100;
  const earnPointsPerUnit = Math.max(0, Number(rule.earnPointsPerUnit) || 0);
  const spendAmountPerUnit = Math.max(1, Number(rule.spendAmountPerUnit) || 100);
  const balance = Math.max(0, Number(accountBalance) || 0);
  const reqPts = Math.max(0, Math.floor(Number(requestedRedeemPoints) || 0));
  const billPayable = Math.max(0, round2(payableBeforeLoyalty));

  let pointsRedeemed = 0;
  let loyaltyDiscountAmount = 0;

  if (reqPts > 0) {
    if (reqPts < minRedeemPoints) {
      return {
        valid: false,
        reason: `Minimum ${minRedeemPoints} points required to redeem`,
        pointsRedeemed: 0,
        loyaltyDiscountAmount: 0,
        pointsEarned: 0,
      };
    }
    if (reqPts > balance) {
      return {
        valid: false,
        reason: `Insufficient loyalty points (available: ${balance})`,
        pointsRedeemed: 0,
        loyaltyDiscountAmount: 0,
        pointsEarned: 0,
      };
    }

    const maxDiscountByPct =
      maxRedeemPct > 0 && maxRedeemPct < 100
        ? round2((billPayable * maxRedeemPct) / 100)
        : billPayable;
    const maxPointsAllowed = Math.floor(maxDiscountByPct / pointValue);
    if (reqPts > maxPointsAllowed && maxPointsAllowed >= 0) {
      return {
        valid: false,
        reason: `Maximum ${maxPointsAllowed} points (₹${round2(maxPointsAllowed * pointValue).toFixed(2)}) can be redeemed on this bill`,
        pointsRedeemed: 0,
        loyaltyDiscountAmount: 0,
        pointsEarned: 0,
      };
    }

    pointsRedeemed = reqPts;
    loyaltyDiscountAmount = Math.min(billPayable, round2(pointsRedeemed * pointValue));
  }

  // Calculate points earned on net payable (after discounts & gift card redemption)
  const netSpendForEarning = Math.max(
    0,
    round2(billPayable - loyaltyDiscountAmount - (Number(giftCardRedeemedAmount) || 0))
  );

  let pointsEarned = 0;
  if (
    earnPointsPerUnit > 0 &&
    netSpendForEarning > 0 &&
    (pointsRedeemed === 0 || rule.allowEarnOnRedeemedBill !== false)
  ) {
    pointsEarned = Math.floor(netSpendForEarning / spendAmountPerUnit) * earnPointsPerUnit;
  }

  return {
    valid: true,
    reason: "",
    pointsRedeemed,
    loyaltyDiscountAmount,
    pointsEarned,
  };
}

/**
 * Dry-run preview for invoice creation UI (live calculation of voucher + loyalty + gift card).
 */
export async function previewOffersForInvoice({
  customerPhone = "",
  subTotal = 0,
  manualDiscountAmount = 0,
  tdsTcsAmount = 0,
  adjustmentAmount = 0,
  locCode = "",
  branch = "",
  lineItems = [],
  voucherCode = "",
  giftCardCode = "",
  giftCardAmount = 0,
  loyaltyPointsToRedeem = 0,
}) {
  const now = new Date();
  const rule = await getOrCreateLoyaltyRule();
  const basePayable = Math.max(
    0,
    round2(
      (Number(subTotal) || 0) -
        (Number(manualDiscountAmount) || 0) -
        (Number(tdsTcsAmount) || 0) +
        (Number(adjustmentAmount) || 0)
    )
  );

  // 1. Voucher
  let voucherResult = { valid: true, applied: false, code: "", discountAmount: 0, reason: "" };
  const cleanVoucherCode = normalizeCode(voucherCode);
  if (cleanVoucherCode) {
    const voucher = await Voucher.findOne({ code: cleanVoucherCode }).lean();
    const calc = computeVoucherDiscount({
      voucher,
      subTotal: Number(subTotal) || 0,
      locCode,
      branch,
      lineItems,
      now,
    });
    voucherResult = {
      valid: calc.valid,
      applied: calc.valid,
      code: cleanVoucherCode,
      voucherId: voucher?._id || null,
      voucherName: voucher?.name || "",
      discountType: voucher?.discountType || "",
      discountValue: voucher?.discountValue || 0,
      discountAmount: calc.valid ? Math.min(calc.discountAmount, basePayable) : 0,
      reason: calc.reason || "",
    };
  }

  const afterVoucher = Math.max(0, round2(basePayable - voucherResult.discountAmount));

  // 2. Loyalty Points
  const cleanPhone = normalizePhone(customerPhone);
  let accountBalance = 0;
  if (cleanPhone) {
    const account = await LoyaltyAccount.findOne({ customerPhone: cleanPhone });
    if (account) {
      const { changed } = expireLoyaltyPointsOnAccount(account, now);
      if (changed) await account.save();
      accountBalance = Number(account.pointsBalance) || 0;
    }
  }

  // Preview gift card first (without loyalty) or after loyalty — we apply Loyalty discount before Gift Card payment
  const preLoyaltyCalc = computeLoyaltyCalculation({
    rule,
    accountBalance,
    requestedRedeemPoints: loyaltyPointsToRedeem,
    payableBeforeLoyalty: afterVoucher,
    giftCardRedeemedAmount: 0,
  });

  const loyaltyDiscountAmount = preLoyaltyCalc.valid ? preLoyaltyCalc.loyaltyDiscountAmount : 0;
  const afterLoyalty = Math.max(0, round2(afterVoucher - loyaltyDiscountAmount));

  // 3. Gift Card (payment tender)
  let giftCardResult = {
    valid: true,
    applied: false,
    code: "",
    availableBalance: 0,
    redeemedAmount: 0,
    remainingBalanceAfter: 0,
    reason: "",
  };
  const cleanGiftCardCode = normalizeCode(giftCardCode);
  if (cleanGiftCardCode) {
    const card = await GiftCard.findOne({ code: cleanGiftCardCode }).lean();
    const calc = computeGiftCardRedemption({
      giftCard: card,
      requestedAmount: Number(giftCardAmount) || 0,
      payableAfterDiscounts: afterLoyalty,
      now,
    });
    giftCardResult = {
      valid: calc.valid,
      applied: calc.valid,
      code: cleanGiftCardCode,
      giftCardId: card?._id || null,
      availableBalance: Number(card?.balance) || 0,
      redeemedAmount: calc.valid ? calc.redeemedAmount : 0,
      remainingBalanceAfter: calc.valid ? calc.remainingBalanceAfter : Number(card?.balance) || 0,
      reason: calc.reason || "",
    };
  }

  // Recompute points earned accounting for gift card redemption
  const finalLoyaltyCalc = computeLoyaltyCalculation({
    rule,
    accountBalance,
    requestedRedeemPoints: loyaltyPointsToRedeem,
    payableBeforeLoyalty: afterVoucher,
    giftCardRedeemedAmount: giftCardResult.redeemedAmount,
  });

  const netPayableAfterOffers = Math.max(0, round2(afterLoyalty - giftCardResult.redeemedAmount));

  return {
    rule: {
      isEnabled: rule.isEnabled,
      earnPointsPerUnit: rule.earnPointsPerUnit,
      spendAmountPerUnit: rule.spendAmountPerUnit,
      pointValue: rule.pointValue,
      minRedeemPoints: rule.minRedeemPoints,
      maxRedeemPercentOfBill: rule.maxRedeemPercentOfBill,
      expiryDays: rule.expiryDays,
    },
    voucher: voucherResult,
    giftCard: giftCardResult,
    loyalty: {
      valid: finalLoyaltyCalc.valid,
      reason: finalLoyaltyCalc.reason || "",
      customerPhone: cleanPhone,
      availablePoints: accountBalance,
      availableValue: round2(accountBalance * (Number(rule.pointValue) || 1)),
      pointsRedeemed: finalLoyaltyCalc.valid ? finalLoyaltyCalc.pointsRedeemed : 0,
      loyaltyDiscountAmount: finalLoyaltyCalc.valid ? finalLoyaltyCalc.loyaltyDiscountAmount : 0,
      pointsEarned: cleanPhone ? finalLoyaltyCalc.pointsEarned : 0,
    },
    netPayableAfterOffers,
  };
}

/**
 * Post Gift Card Sale as a Liability entry in Daybook / Ledger (Transaction collection).
 */
export async function postGiftCardSaleLiabilityTransaction(giftCard) {
  const amount = round2(Number(giftCard.initialValue) || 0);
  if (amount <= 0) return null;

  const method = ["cash", "bank", "upi"].includes(giftCard.paymentMethod)
    ? giftCard.paymentMethod
    : "cash";

  const txData = {
    type: "Liability",
    invoiceNo: `GC-${giftCard.code}`,
    category: "Gift Card Sale",
    subCategory: "Gift Card Liability",
    remark: `Gift Card ${giftCard.code} sold${giftCard.customerName ? ` to ${giftCard.customerName}` : ""}`,
    billValue: amount,
    discountAmount: 0,
    amount: amount.toString(),
    cash: method === "cash" ? amount.toString() : "0",
    bank: method === "bank" ? amount.toString() : "0",
    upi: method === "upi" ? amount.toString() : "0",
    rbl: "0",
    paymentMethod: method,
    date: giftCard.issuedDate || new Date(),
    locCode: giftCard.locCode || "001",
    quantity: "1",
    customerName: giftCard.customerName || "Walk-in Customer",
    totalTransaction: amount,
    giftCardSaleAmount: amount,
  };

  const tx = await Transaction.create(txData);
  return tx;
}

/**
 * Post Gift Card Redemption accounting entry (non-cash liability settlement in Ledger/Daybook).
 */
export async function postGiftCardRedemptionLedgerEntry(invoice) {
  const redeemed = round2(Number(invoice.giftCardRedeemedAmount) || 0);
  if (redeemed <= 0) return null;

  try {
    return await Transaction.create({
      type: "Gift Card Redemption",
      invoiceNo: `${invoice.invoiceNumber}-GC`,
      category: "Gift Card Redemption",
      subCategory: "Gift Card Liability Settlement",
      remark: `Gift Card ${invoice.giftCardCode || ""} redeemed on ${invoice.invoiceNumber}`,
      billValue: redeemed,
      discountAmount: 0,
      amount: redeemed.toString(),
      cash: "0",
      bank: "0",
      upi: "0",
      rbl: "0",
      paymentMethod: "split",
      date: invoice.invoiceDate || new Date(),
      locCode: invoice.locCode || "001",
      quantity: "1",
      customerName: invoice.customer || "Walk-in Customer",
      totalTransaction: redeemed,
      giftCardRedeemedAmount: redeemed,
    });
  } catch (err) {
    // Ignore duplicate key error if already posted
    if (err.code === 11000) return null;
    throw err;
  }
}

/**
 * Validate and commit offers (Voucher, Gift Card, Loyalty Points) when a SalesInvoice is created.
 * Mutates `invoiceData` with authoritative calculated offer fields so client tampering is prevented.
 * Returns `{ ok, error, applied }` where `applied` can be passed to `rollbackAppliedOffers` if save fails.
 */
export async function applyOffersOnInvoiceCreate(invoiceData, createdBy = "") {
  const now = new Date();
  const rule = await getOrCreateLoyaltyRule();
  const applied = {
    voucherId: null,
    voucherCode: "",
    giftCardId: null,
    giftCardCode: "",
    giftCardRedeemedAmount: 0,
    loyaltyPhone: "",
    loyaltyPointsRedeemed: 0,
    loyaltyPointsEarned: 0,
  };

  const subTotal = Number(invoiceData.subTotal) || 0;
  const manualDiscount = Number(invoiceData.discountAmount) || 0;
  const tdsTcs = Number(invoiceData.tdsTcsAmount) || 0;
  const adjustment = Number(invoiceData.adjustmentAmount) || 0;
  const basePayable = Math.max(0, round2(subTotal - manualDiscount - tdsTcs + adjustment));

  // 1. Validate & commit Voucher
  const reqVoucherCode = normalizeCode(invoiceData.voucherCode);
  let voucherDoc = null;
  let voucherDiscountAmount = 0;

  if (reqVoucherCode) {
    voucherDoc = await Voucher.findOne({ code: reqVoucherCode });
    const vCalc = computeVoucherDiscount({
      voucher: voucherDoc,
      subTotal,
      locCode: invoiceData.locCode,
      branch: invoiceData.branch || invoiceData.warehouse,
      lineItems: invoiceData.lineItems || [],
      now,
    });
    if (!vCalc.valid) {
      return { ok: false, error: `Voucher error: ${vCalc.reason}` };
    }
    voucherDiscountAmount = Math.min(vCalc.discountAmount, basePayable);
  }

  const afterVoucher = Math.max(0, round2(basePayable - voucherDiscountAmount));

  // 2. Validate Loyalty Points redemption
  const cleanPhone = normalizePhone(invoiceData.customerPhone);
  const reqRedeemPoints = Math.max(0, Math.floor(Number(invoiceData.loyaltyPointsRedeemed) || 0));
  let loyaltyAccount = null;

  if (cleanPhone) {
    loyaltyAccount = await LoyaltyAccount.findOne({ customerPhone: cleanPhone });
    if (loyaltyAccount) {
      const { changed } = expireLoyaltyPointsOnAccount(loyaltyAccount, now);
      if (changed) await loyaltyAccount.save();
    }
  }

  const preLoyalty = computeLoyaltyCalculation({
    rule,
    accountBalance: loyaltyAccount?.pointsBalance || 0,
    requestedRedeemPoints: reqRedeemPoints,
    payableBeforeLoyalty: afterVoucher,
    giftCardRedeemedAmount: 0,
  });

  if (reqRedeemPoints > 0 && !cleanPhone) {
    return { ok: false, error: "Customer phone number is required to redeem loyalty points" };
  }
  if (!preLoyalty.valid) {
    return { ok: false, error: `Loyalty points error: ${preLoyalty.reason}` };
  }

  const loyaltyDiscountAmount = preLoyalty.loyaltyDiscountAmount;
  const afterLoyalty = Math.max(0, round2(afterVoucher - loyaltyDiscountAmount));

  // 3. Validate Gift Card redemption
  const reqGiftCardCode = normalizeCode(invoiceData.giftCardCode);
  const reqGiftCardAmount = Math.max(0, Number(invoiceData.giftCardRedeemedAmount) || 0);
  let giftCardDoc = null;
  let giftCardRedeemedAmount = 0;

  if (reqGiftCardCode) {
    giftCardDoc = await GiftCard.findOne({ code: reqGiftCardCode });
    const gcCalc = computeGiftCardRedemption({
      giftCard: giftCardDoc,
      requestedAmount: reqGiftCardAmount,
      payableAfterDiscounts: afterLoyalty,
      now,
    });
    if (!gcCalc.valid) {
      return { ok: false, error: `Gift card error: ${gcCalc.reason}` };
    }
    giftCardRedeemedAmount = gcCalc.redeemedAmount;
  }

  // Final loyalty earn calculation (excludes gift card tender amount)
  const finalLoyalty = computeLoyaltyCalculation({
    rule,
    accountBalance: loyaltyAccount?.pointsBalance || 0,
    requestedRedeemPoints: reqRedeemPoints,
    payableBeforeLoyalty: afterVoucher,
    giftCardRedeemedAmount,
  });

  // Persist changes (voucher -> gift card -> loyalty account)
  try {
    if (voucherDoc && voucherDiscountAmount >= 0) {
      voucherDoc.usedCount = (Number(voucherDoc.usedCount) || 0) + 1;
      if (voucherDoc.usageLimit > 0 && voucherDoc.usedCount >= voucherDoc.usageLimit) {
        voucherDoc.status = "used";
      }
      voucherDoc.redemptions.push({
        invoiceNumber: invoiceData.invoiceNumber || "",
        customerName: invoiceData.customer || "",
        customerPhone: cleanPhone,
        discountApplied: voucherDiscountAmount,
        locCode: invoiceData.locCode || "",
        storeName: invoiceData.branch || invoiceData.warehouse || "",
        status: "applied",
        redeemedAt: now,
      });
      await voucherDoc.save();
      applied.voucherId = voucherDoc._id;
      applied.voucherCode = voucherDoc.code;
    }

    if (giftCardDoc && giftCardRedeemedAmount > 0) {
      giftCardDoc.balance = round2(Math.max(0, (Number(giftCardDoc.balance) || 0) - giftCardRedeemedAmount));
      giftCardDoc.status = giftCardDoc.balance <= 0 ? "redeemed" : "partially_used";
      giftCardDoc.transactions.push({
        type: "redeem",
        amount: giftCardRedeemedAmount,
        balanceAfter: giftCardDoc.balance,
        invoiceNumber: invoiceData.invoiceNumber || "",
        locCode: invoiceData.locCode || "",
        storeName: invoiceData.branch || invoiceData.warehouse || "",
        reason: `Redeemed on invoice ${invoiceData.invoiceNumber || ""}`,
        createdBy,
        createdAt: now,
      });
      await giftCardDoc.save();
      applied.giftCardId = giftCardDoc._id;
      applied.giftCardCode = giftCardDoc.code;
      applied.giftCardRedeemedAmount = giftCardRedeemedAmount;
    }

    const pointsEarned = cleanPhone ? finalLoyalty.pointsEarned : 0;
    const pointsRedeemed = finalLoyalty.pointsRedeemed;

    if (cleanPhone && (pointsRedeemed > 0 || pointsEarned > 0)) {
      if (!loyaltyAccount) {
        loyaltyAccount = await LoyaltyAccount.create({
          customerPhone: cleanPhone,
          customerName: invoiceData.customer || "",
          pointsBalance: 0,
          locCode: invoiceData.locCode || "",
          storeName: invoiceData.branch || invoiceData.warehouse || "",
        });
      } else if (invoiceData.customer && !loyaltyAccount.customerName) {
        loyaltyAccount.customerName = invoiceData.customer;
      }

      if (pointsRedeemed > 0) {
        consumeEarnLotsFifo(loyaltyAccount, pointsRedeemed);
        loyaltyAccount.pointsBalance = round2(Math.max(0, loyaltyAccount.pointsBalance - pointsRedeemed));
        loyaltyAccount.totalRedeemed = round2((loyaltyAccount.totalRedeemed || 0) + pointsRedeemed);
        loyaltyAccount.transactions.push({
          type: "redeem",
          points: pointsRedeemed,
          pointsDelta: -pointsRedeemed,
          amountValue: loyaltyDiscountAmount,
          balanceAfter: loyaltyAccount.pointsBalance,
          reason: `Redeemed on invoice ${invoiceData.invoiceNumber || ""}`,
          invoiceNumber: invoiceData.invoiceNumber || "",
          locCode: invoiceData.locCode || "",
          storeName: invoiceData.branch || invoiceData.warehouse || "",
          createdBy,
          createdAt: now,
        });
      }

      if (pointsEarned > 0) {
        const expiryDays = Number(rule.expiryDays) || 0;
        const expiresAt =
          expiryDays > 0 ? new Date(now.getTime() + expiryDays * 86400000) : null;
        loyaltyAccount.pointsBalance = round2(loyaltyAccount.pointsBalance + pointsEarned);
        loyaltyAccount.totalEarned = round2((loyaltyAccount.totalEarned || 0) + pointsEarned);
        loyaltyAccount.transactions.push({
          type: "earn",
          points: pointsEarned,
          pointsDelta: pointsEarned,
          amountValue: round2(pointsEarned * (Number(rule.pointValue) || 1)),
          balanceAfter: loyaltyAccount.pointsBalance,
          reason: `Earned from invoice ${invoiceData.invoiceNumber || ""}`,
          invoiceNumber: invoiceData.invoiceNumber || "",
          locCode: invoiceData.locCode || "",
          storeName: invoiceData.branch || invoiceData.warehouse || "",
          expiresAt,
          remainingPoints: pointsEarned,
          expired: false,
          createdBy,
          createdAt: now,
        });
      }

      loyaltyAccount.lastActivityAt = now;
      await loyaltyAccount.save();
      applied.loyaltyPhone = cleanPhone;
      applied.loyaltyPointsRedeemed = pointsRedeemed;
      applied.loyaltyPointsEarned = pointsEarned;
    }

    // Stamp authoritative offer values onto invoiceData
    invoiceData.voucherId = voucherDoc?._id || null;
    invoiceData.voucherCode = voucherDoc?.code || "";
    invoiceData.voucherDiscountAmount = voucherDiscountAmount;

    invoiceData.giftCardId = giftCardDoc?._id || null;
    invoiceData.giftCardCode = giftCardDoc?.code || "";
    invoiceData.giftCardRedeemedAmount = giftCardRedeemedAmount;

    invoiceData.loyaltyPointsRedeemed = pointsRedeemed;
    invoiceData.loyaltyDiscountAmount = loyaltyDiscountAmount;
    invoiceData.loyaltyPointsEarned = pointsEarned;

    // Ensure finalTotal reflects net payable after voucher, loyalty, and gift card
    invoiceData.finalTotal = Math.max(0, round2(afterLoyalty - giftCardRedeemedAmount));

    return { ok: true, applied };
  } catch (err) {
    await rollbackAppliedOffers(applied, invoiceData.invoiceNumber || "").catch((rbErr) =>
      console.error("Failed to rollback offers:", rbErr)
    );
    throw err;
  }
}

export async function rollbackAppliedOffers(applied, invoiceNumber = "") {
  if (!applied) return;
  if (applied.voucherId) {
    const v = await Voucher.findById(applied.voucherId);
    if (v) {
      v.usedCount = Math.max(0, (Number(v.usedCount) || 0) - 1);
      if (v.status === "used") v.status = "active";
      v.redemptions = v.redemptions.filter((r) => r.invoiceNumber !== invoiceNumber);
      await v.save();
    }
  }
  if (applied.giftCardId && applied.giftCardRedeemedAmount > 0) {
    const gc = await GiftCard.findById(applied.giftCardId);
    if (gc) {
      gc.balance = round2((Number(gc.balance) || 0) + applied.giftCardRedeemedAmount);
      gc.status = gc.balance >= gc.initialValue ? "active" : "partially_used";
      gc.transactions = gc.transactions.filter((t) => t.invoiceNumber !== invoiceNumber);
      await gc.save();
    }
  }
  if (applied.loyaltyPhone && (applied.loyaltyPointsRedeemed > 0 || applied.loyaltyPointsEarned > 0)) {
    const acc = await LoyaltyAccount.findOne({ customerPhone: applied.loyaltyPhone });
    if (acc) {
      acc.pointsBalance = round2(
        Math.max(0, acc.pointsBalance - applied.loyaltyPointsEarned + applied.loyaltyPointsRedeemed)
      );
      acc.totalEarned = round2(Math.max(0, acc.totalEarned - applied.loyaltyPointsEarned));
      acc.totalRedeemed = round2(Math.max(0, acc.totalRedeemed - applied.loyaltyPointsRedeemed));
      acc.transactions = acc.transactions.filter((t) => t.invoiceNumber !== invoiceNumber);
      await acc.save();
    }
  }
}

/**
 * Reverse offers when a Return invoice is created against an original invoice:
 * - Reverses loyalty points earned (proportionally on partial returns, fully on full returns)
 * - Restores loyalty points redeemed
 * - Restores gift card balance
 * - Restores voucher usage (on full return or if voucher was applied)
 */
export async function reverseOffersOnInvoiceReturn(returnInvoice, originalInvoice, createdBy = "") {
  if (!originalInvoice) return { reversed: false };

  const now = new Date();
  const rule = await getOrCreateLoyaltyRule();
  const origSubTotal = Math.abs(Number(originalInvoice.subTotal) || 0);
  const returnSubTotal = Math.abs(Number(returnInvoice.subTotal || returnInvoice.finalTotal) || 0);
  const ratio = origSubTotal > 0 ? Math.min(1, returnSubTotal / origSubTotal) : 1;
  const isFullReturn = ratio >= 0.99;

  const summary = {
    reversed: true,
    loyaltyPointsReversed: 0,
    loyaltyPointsRestored: 0,
    giftCardRestoredAmount: 0,
    voucherRestored: false,
  };

  // 1. Loyalty points reversal / restoration
  const cleanPhone = normalizePhone(originalInvoice.customerPhone || returnInvoice.customerPhone);
  if (cleanPhone && rule.reverseOnReturn !== false) {
    const origEarned = Number(originalInvoice.loyaltyPointsEarned) || 0;
    const origRedeemed = Number(originalInvoice.loyaltyPointsRedeemed) || 0;

    if (origEarned > 0 || origRedeemed > 0) {
      let acc = await LoyaltyAccount.findOne({ customerPhone: cleanPhone });
      if (!acc) {
        acc = await LoyaltyAccount.create({
          customerPhone: cleanPhone,
          customerName: originalInvoice.customer || "",
          pointsBalance: 0,
          locCode: originalInvoice.locCode || "",
          storeName: originalInvoice.branch || originalInvoice.warehouse || "",
        });
      }

      const reverseEarn = Math.round(origEarned * ratio);
      if (reverseEarn > 0) {
        const deduct = Math.min(acc.pointsBalance, reverseEarn);
        consumeEarnLotsFifo(acc, deduct);
        acc.pointsBalance = round2(Math.max(0, acc.pointsBalance - deduct));
        acc.transactions.push({
          type: "return_reverse_earn",
          points: deduct,
          pointsDelta: -deduct,
          amountValue: round2(deduct * (Number(rule.pointValue) || 1)),
          balanceAfter: acc.pointsBalance,
          reason: `Reversed points earned on ${originalInvoice.invoiceNumber} (Return ${returnInvoice.invoiceNumber})`,
          invoiceId: returnInvoice._id,
          invoiceNumber: returnInvoice.invoiceNumber,
          locCode: returnInvoice.locCode || originalInvoice.locCode || "",
          storeName: returnInvoice.branch || originalInvoice.branch || "",
          createdBy,
          createdAt: now,
        });
        summary.loyaltyPointsReversed = deduct;
      }

      const restoreRedeem = Math.round(origRedeemed * ratio);
      if (restoreRedeem > 0) {
        const expiryDays = Number(rule.expiryDays) || 0;
        const expiresAt = expiryDays > 0 ? new Date(now.getTime() + expiryDays * 86400000) : null;
        acc.pointsBalance = round2(acc.pointsBalance + restoreRedeem);
        acc.transactions.push({
          type: "return_restore_redeem",
          points: restoreRedeem,
          pointsDelta: restoreRedeem,
          amountValue: round2(restoreRedeem * (Number(rule.pointValue) || 1)),
          balanceAfter: acc.pointsBalance,
          reason: `Restored redeemed points from ${originalInvoice.invoiceNumber} (Return ${returnInvoice.invoiceNumber})`,
          invoiceId: returnInvoice._id,
          invoiceNumber: returnInvoice.invoiceNumber,
          locCode: returnInvoice.locCode || originalInvoice.locCode || "",
          storeName: returnInvoice.branch || originalInvoice.branch || "",
          expiresAt,
          remainingPoints: restoreRedeem,
          expired: false,
          createdBy,
          createdAt: now,
        });
        summary.loyaltyPointsRestored = restoreRedeem;
      }

      acc.lastActivityAt = now;
      await acc.save();
    }
  }

  // 2. Gift Card restoration
  const origGcRedeemed = Number(originalInvoice.giftCardRedeemedAmount) || 0;
  if (origGcRedeemed > 0 && (originalInvoice.giftCardId || originalInvoice.giftCardCode)) {
    const gc = originalInvoice.giftCardId
      ? await GiftCard.findById(originalInvoice.giftCardId)
      : await GiftCard.findOne({ code: normalizeCode(originalInvoice.giftCardCode) });

    if (gc) {
      const restoreAmt = round2(Math.min(origGcRedeemed * ratio, gc.initialValue - gc.balance));
      if (restoreAmt > 0) {
        gc.balance = round2(gc.balance + restoreAmt);
        const isExpired = gc.expiryDate && new Date(gc.expiryDate).getTime() < now.getTime();
        if (!isExpired) {
          gc.status = gc.balance >= gc.initialValue ? "active" : "partially_used";
        }
        gc.transactions.push({
          type: "return_restore",
          amount: restoreAmt,
          balanceAfter: gc.balance,
          invoiceId: returnInvoice._id,
          invoiceNumber: returnInvoice.invoiceNumber,
          locCode: returnInvoice.locCode || originalInvoice.locCode || "",
          storeName: returnInvoice.branch || originalInvoice.branch || "",
          reason: `Restored from return ${returnInvoice.invoiceNumber} (orig ${originalInvoice.invoiceNumber})`,
          createdBy,
          createdAt: now,
        });
        await gc.save();
        summary.giftCardRestoredAmount = restoreAmt;
      }
    }
  }

  // 3. Voucher restoration (on full return)
  if (isFullReturn && (originalInvoice.voucherId || originalInvoice.voucherCode)) {
    const voucher = originalInvoice.voucherId
      ? await Voucher.findById(originalInvoice.voucherId)
      : await Voucher.findOne({ code: normalizeCode(originalInvoice.voucherCode) });

    if (voucher) {
      voucher.usedCount = Math.max(0, (Number(voucher.usedCount) || 0) - 1);
      const isExpired = voucher.validUntil && new Date(voucher.validUntil).getTime() < now.getTime();
      if (voucher.status === "used" && !isExpired) {
        voucher.status = "active";
      }
      const redemptionEntry = voucher.redemptions.find(
        (r) => r.invoiceNumber === originalInvoice.invoiceNumber && r.status === "applied"
      );
      if (redemptionEntry) {
        redemptionEntry.status = "restored";
        redemptionEntry.restoredAt = now;
      }
      await voucher.save();
      summary.voucherRestored = true;
    }
  }

  return summary;
}

/**
 * Aggregate offer usage & outstanding liability for Reports and Close Report.
 */
export async function getOffersAnalyticsSummary({ dateFrom, dateTo, locCode, branch } = {}) {
  const rule = await getOrCreateLoyaltyRule();
  const pointValue = Number(rule.pointValue) || 1;

  const dateFilter = {};
  if (dateFrom) {
    const from = new Date(dateFrom);
    from.setUTCHours(0, 0, 0, 0);
    dateFilter.$gte = from;
  }
  if (dateTo) {
    const to = new Date(dateTo);
    to.setUTCHours(23, 59, 59, 999);
    dateFilter.$lte = to;
  }

  const invQuery = {
    category: { $not: /^return$/i },
    invoiceNumber: { $not: /^(RTN|RET)-/i },
    returnStatus: { $nin: ["full", "Full"] },
  };
  if (Object.keys(dateFilter).length > 0) invQuery.invoiceDate = dateFilter;

  const gcQuery = {};
  if (Object.keys(dateFilter).length > 0) gcQuery.issuedDate = dateFilter;

  if (locCode && locCode !== "all") {
    invQuery.$or = [{ locCode }, { branch: locCode }, { warehouse: locCode }];
    gcQuery.$or = [{ locCode }, { issuedStore: locCode }];
  } else if (branch && branch !== "All Stores") {
    invQuery.$or = [{ branch }, { warehouse: branch }, { locCode: branch }];
    gcQuery.$or = [{ issuedStore: branch }, { locCode: branch }];
  }

  const [invoices, soldGiftCards, allActiveGiftCards, allLoyaltyAccounts] = await Promise.all([
    SalesInvoice.find(invQuery)
      .select(
        "voucherDiscountAmount loyaltyDiscountAmount loyaltyPointsRedeemed loyaltyPointsEarned giftCardRedeemedAmount locCode branch"
      )
      .lean(),
    GiftCard.find(gcQuery).select("initialValue locCode issuedStore paymentMethod").lean(),
    GiftCard.find({ status: { $in: ["active", "partially_used"] } })
      .select("balance locCode")
      .lean(),
    LoyaltyAccount.find({}).select("pointsBalance totalEarned totalRedeemed locCode").lean(),
  ]);

  let voucherDiscounts = 0;
  let voucherRedemptionCount = 0;
  let loyaltyRedemptions = 0;
  let loyaltyPointsRedeemed = 0;
  let loyaltyPointsEarned = 0;
  let giftCardRedemptions = 0;
  let giftCardRedemptionCount = 0;

  for (const inv of invoices) {
    const vDisc = Number(inv.voucherDiscountAmount) || 0;
    const lDisc = Number(inv.loyaltyDiscountAmount) || 0;
    const lPtsRed = Number(inv.loyaltyPointsRedeemed) || 0;
    const lPtsEarn = Number(inv.loyaltyPointsEarned) || 0;
    const gcRed = Number(inv.giftCardRedeemedAmount) || 0;

    if (vDisc > 0) {
      voucherDiscounts += vDisc;
      voucherRedemptionCount += 1;
    }
    loyaltyRedemptions += lDisc;
    loyaltyPointsRedeemed += lPtsRed;
    loyaltyPointsEarned += lPtsEarn;
    if (gcRed > 0) {
      giftCardRedemptions += gcRed;
      giftCardRedemptionCount += 1;
    }
  }

  const giftCardSales = soldGiftCards.reduce((s, c) => s + (Number(c.initialValue) || 0), 0);
  const giftCardSalesCount = soldGiftCards.length;

  const outstandingGiftCardLiability = allActiveGiftCards.reduce(
    (s, c) => s + (Number(c.balance) || 0),
    0
  );

  const outstandingLoyaltyPoints = allLoyaltyAccounts.reduce(
    (s, a) => s + (Number(a.pointsBalance) || 0),
    0
  );
  const outstandingPointsLiability = round2(outstandingLoyaltyPoints * pointValue);

  return {
    voucherDiscounts: round2(voucherDiscounts),
    voucherRedemptionCount,
    loyaltyRedemptions: round2(loyaltyRedemptions),
    loyaltyPointsRedeemed,
    loyaltyPointsEarned,
    giftCardSales: round2(giftCardSales),
    giftCardSalesCount,
    giftCardRedemptions: round2(giftCardRedemptions),
    giftCardRedemptionCount,
    totalOfferDiscounts: round2(voucherDiscounts + loyaltyRedemptions),
    outstandingLoyaltyPoints,
    outstandingPointsLiability,
    outstandingGiftCardLiability: round2(outstandingGiftCardLiability),
    pointValue,
  };
}
