import mongoose from "mongoose";

const loyaltyRuleSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "default",
      unique: true,
      index: true,
    },
    isEnabled: {
      type: Boolean,
      default: true,
    },
    // Earn rules: earnPointsPerUnit points for every spendAmountPerUnit ₹ spent
    earnPointsPerUnit: {
      type: Number,
      default: 1,
      min: 0,
    },
    spendAmountPerUnit: {
      type: Number,
      default: 100,
      min: 1,
    },
    // Redemption rules: 1 point = pointValue ₹, minimum minRedeemPoints to redeem
    pointValue: {
      type: Number,
      default: 1,
      min: 0.01,
    },
    minRedeemPoints: {
      type: Number,
      default: 50,
      min: 0,
    },
    maxRedeemPercentOfBill: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
    },
    // Points expiry in days (0 = never expires)
    expiryDays: {
      type: Number,
      default: 365,
      min: 0,
    },
    // Whether customer still earns points on the net cash/card payable portion of an invoice where points were redeemed
    allowEarnOnRedeemedBill: {
      type: Boolean,
      default: true,
    },
    // Reverse earned points and restore redeemed points when an invoice is returned
    reverseOnReturn: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

const LoyaltyRule =
  mongoose.models.LoyaltyRule || mongoose.model("LoyaltyRule", loyaltyRuleSchema);

export default LoyaltyRule;
