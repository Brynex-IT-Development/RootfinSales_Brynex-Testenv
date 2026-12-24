import express from "express";
import {
  getLoyaltyRules,
  updateLoyaltyRules,
  getLoyaltyAccounts,
  getLoyaltyBalance,
  adjustLoyaltyPoints,
  runLoyaltyExpirySweep,
  getGiftCards,
  createGiftCard,
  lookupGiftCard,
  updateGiftCardStatus,
  getVouchers,
  createVoucher,
  createBulkVouchers,
  validateVoucherEndpoint,
  updateVoucherStatus,
  deleteVoucher,
  previewInvoiceOffers,
  getOffersSummary,
} from "../controllers/OfferController.js";

const router = express.Router();

// Loyalty Points
router.get("/loyalty/rules", getLoyaltyRules);
router.put("/loyalty/rules", updateLoyaltyRules);
router.get("/loyalty/accounts", getLoyaltyAccounts);
router.get("/loyalty/balance", getLoyaltyBalance);
router.post("/loyalty/adjust", adjustLoyaltyPoints);
router.post("/loyalty/expire-sweep", runLoyaltyExpirySweep);

// Gift Cards
router.get("/gift-cards", getGiftCards);
router.post("/gift-cards", createGiftCard);
router.get("/gift-cards/lookup", lookupGiftCard);
router.patch("/gift-cards/:id/status", updateGiftCardStatus);

// Vouchers
router.get("/vouchers", getVouchers);
router.post("/vouchers", createVoucher);
router.post("/vouchers/bulk", createBulkVouchers);
router.post("/vouchers/validate", validateVoucherEndpoint);
router.patch("/vouchers/:id/status", updateVoucherStatus);
router.delete("/vouchers/:id", deleteVoucher);

// Invoice Preview & Reports Analytics Summary
router.post("/preview", previewInvoiceOffers);
router.get("/summary", getOffersSummary);

export default router;
