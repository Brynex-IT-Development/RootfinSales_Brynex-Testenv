import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizePhone,
  normalizeCode,
  generateOfferCode,
  computeVoucherDiscount,
  computeGiftCardRedemption,
  computeLoyaltyCalculation,
  expireLoyaltyPointsOnAccount,
  consumeEarnLotsFifo,
  DEFAULT_LOYALTY_RULE,
} from "../utils/offerService.js";

test("normalizePhone normalizes Indian mobile numbers cleanly", () => {
  assert.equal(normalizePhone("+91 98765-43210"), "9876543210");
  assert.equal(normalizePhone("9876543210"), "9876543210");
  assert.equal(normalizePhone(""), "");
});

test("normalizeCode and generateOfferCode produce clean uppercase codes", () => {
  assert.equal(normalizeCode("  gc-ab12  "), "GC-AB12");
  const code = generateOfferCode("GC", 2, 4);
  assert.match(code, /^GC-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
});

test("Voucher: fixed discount & minBillAmount validation", () => {
  const voucher = {
    code: "FLAT500",
    discountType: "fixed",
    discountValue: 500,
    minBillAmount: 2000,
    usageLimit: 5,
    usedCount: 1,
    status: "active",
    validFrom: new Date("2025-01-01"),
    validUntil: new Date("2028-12-31"),
    applicableStores: [],
    applicableCategories: [],
    applicableItems: [],
  };

  const failMin = computeVoucherDiscount({ voucher, subTotal: 1500, now: new Date("2026-06-01") });
  assert.equal(failMin.valid, false);
  assert.match(failMin.reason, /Minimum bill/);

  const ok = computeVoucherDiscount({ voucher, subTotal: 2500, now: new Date("2026-06-01") });
  assert.equal(ok.valid, true);
  assert.equal(ok.discountAmount, 500);
});

test("Voucher: percentage discount with maxDiscountAmount cap, store & category rules", () => {
  const voucher = {
    code: "GOLD15",
    discountType: "percentage",
    discountValue: 15,
    maxDiscountAmount: 1000,
    minBillAmount: 1000,
    usageLimit: 1,
    usedCount: 0,
    status: "active",
    validFrom: new Date("2025-01-01"),
    validUntil: new Date("2028-12-31"),
    applicableStores: ["702"],
    applicableCategories: ["Rings"],
    applicableItems: [],
  };

  // Wrong store rejected
  const wrongStore = computeVoucherDiscount({
    voucher,
    subTotal: 10000,
    locCode: "705",
    branch: "Other Store",
    lineItems: [{ item: "Gold Ring", amount: 10000, itemData: { category: "Rings" } }],
    now: new Date("2026-06-01"),
  });
  assert.equal(wrongStore.valid, false);

  // Wrong category rejected
  const wrongCat = computeVoucherDiscount({
    voucher,
    subTotal: 10000,
    locCode: "702",
    lineItems: [{ item: "Silver Chain", amount: 10000, itemData: { category: "Chains" } }],
    now: new Date("2026-06-01"),
  });
  assert.equal(wrongCat.valid, false);

  // Matching store + category caps at maxDiscountAmount = 1000 (15% of 10000 = 1500 -> capped at 1000)
  const valid = computeVoucherDiscount({
    voucher,
    subTotal: 10000,
    locCode: "702",
    lineItems: [{ item: "Gold Ring", amount: 10000, itemData: { category: "Rings" } }],
    now: new Date("2026-06-01"),
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.discountAmount, 1000);
});

test("Voucher: rejects expired and exhausted usage limit", () => {
  const expired = computeVoucherDiscount({
    voucher: {
      code: "OLD",
      discountType: "fixed",
      discountValue: 100,
      status: "active",
      validUntil: new Date("2025-01-01"),
    },
    subTotal: 1000,
    now: new Date("2026-06-01"),
  });
  assert.equal(expired.valid, false);

  const usedUp = computeVoucherDiscount({
    voucher: {
      code: "ONCE",
      discountType: "fixed",
      discountValue: 100,
      status: "active",
      usageLimit: 1,
      usedCount: 1,
    },
    subTotal: 1000,
    now: new Date("2026-06-01"),
  });
  assert.equal(usedUp.valid, false);
});

test("Gift Card: supports partial and full redemption, rejects expired or over-balance", () => {
  const card = {
    code: "GC-1111-2222",
    initialValue: 2000,
    balance: 1500,
    status: "partially_used",
    expiryDate: new Date("2028-12-31"),
  };

  // Partial redemption
  const partial = computeGiftCardRedemption({
    giftCard: card,
    requestedAmount: 500,
    payableAfterDiscounts: 1200,
    now: new Date("2026-06-01"),
  });
  assert.equal(partial.valid, true);
  assert.equal(partial.redeemedAmount, 500);
  assert.equal(partial.remainingBalanceAfter, 1000);

  // Full bill covered (bill = 1000 < balance 1500)
  const fullBill = computeGiftCardRedemption({
    giftCard: card,
    requestedAmount: 0,
    payableAfterDiscounts: 1000,
    now: new Date("2026-06-01"),
  });
  assert.equal(fullBill.valid, true);
  assert.equal(fullBill.redeemedAmount, 1000);
  assert.equal(fullBill.remainingBalanceAfter, 500);

  // Requested exceeds balance
  const over = computeGiftCardRedemption({
    giftCard: card,
    requestedAmount: 1800,
    payableAfterDiscounts: 2000,
    now: new Date("2026-06-01"),
  });
  assert.equal(over.valid, false);

  // Expired card
  const expired = computeGiftCardRedemption({
    giftCard: { ...card, expiryDate: new Date("2025-01-01") },
    requestedAmount: 200,
    payableAfterDiscounts: 1000,
    now: new Date("2026-06-01"),
  });
  assert.equal(expired.valid, false);
});

test("Loyalty Points: earn rules, redemption min/max caps, and net earning", () => {
  const rule = {
    ...DEFAULT_LOYALTY_RULE,
    earnPointsPerUnit: 2,
    spendAmountPerUnit: 100,
    pointValue: 1,
    minRedeemPoints: 50,
    maxRedeemPercentOfBill: 50,
    allowEarnOnRedeemedBill: true,
  };

  // Below minRedeemPoints fails
  const tooLow = computeLoyaltyCalculation({
    rule,
    accountBalance: 200,
    requestedRedeemPoints: 20,
    payableBeforeLoyalty: 1000,
  });
  assert.equal(tooLow.valid, false);

  // Above maxRedeemPercentOfBill (50% of 1000 = 500 pts) fails
  const tooHigh = computeLoyaltyCalculation({
    rule,
    accountBalance: 800,
    requestedRedeemPoints: 600,
    payableBeforeLoyalty: 1000,
  });
  assert.equal(tooHigh.valid, false);

  // Valid redemption of 200 pts on ₹1000 bill -> ₹200 off, ₹800 payable -> earns 16 pts (2 per ₹100)
  const valid = computeLoyaltyCalculation({
    rule,
    accountBalance: 300,
    requestedRedeemPoints: 200,
    payableBeforeLoyalty: 1000,
    giftCardRedeemedAmount: 0,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.pointsRedeemed, 200);
  assert.equal(valid.loyaltyDiscountAmount, 200);
  assert.equal(valid.pointsEarned, 16);
});

test("Loyalty Points: FIFO consumption and automatic expiry sweep", () => {
  const account = {
    customerPhone: "9876543210",
    pointsBalance: 150,
    totalExpired: 0,
    transactions: [
      {
        type: "earn",
        points: 100,
        pointsDelta: 100,
        remainingPoints: 100,
        expired: false,
        expiresAt: new Date("2026-01-01"),
      },
      {
        type: "earn",
        points: 50,
        pointsDelta: 50,
        remainingPoints: 50,
        expired: false,
        expiresAt: new Date("2027-01-01"),
      },
    ],
  };

  // Consume 40 pts FIFO from the oldest lot (leaves 60 remaining in lot 1)
  consumeEarnLotsFifo(account, 40);
  account.pointsBalance -= 40;
  assert.equal(account.transactions[0].remainingPoints, 60);
  assert.equal(account.transactions[1].remainingPoints, 50);

  // Run expiry on 2026-06-01 -> lot 1's remaining 60 pts expire, lot 2's 50 pts stay active
  const { expiredPoints, changed } = expireLoyaltyPointsOnAccount(account, new Date("2026-06-01"));
  assert.equal(changed, true);
  assert.equal(expiredPoints, 60);
  assert.equal(account.pointsBalance, 50);
  assert.equal(account.totalExpired, 60);
  assert.equal(account.transactions[account.transactions.length - 1].type, "expire");
});
