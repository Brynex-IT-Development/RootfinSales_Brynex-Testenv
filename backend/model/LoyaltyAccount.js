import mongoose from "mongoose";

const loyaltyTransactionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        "earn",
        "redeem",
        "adjust_add",
        "adjust_deduct",
        "expire",
        "return_reverse_earn",
        "return_restore_redeem",
      ],
      required: true,
    },
    points: {
      type: Number,
      required: true,
      min: 0,
    },
    pointsDelta: {
      type: Number,
      required: true,
    },
    amountValue: {
      type: Number,
      default: 0,
    },
    balanceAfter: {
      type: Number,
      required: true,
    },
    reason: {
      type: String,
      default: "",
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesInvoice",
      default: null,
    },
    invoiceNumber: {
      type: String,
      default: "",
    },
    locCode: {
      type: String,
      default: "",
    },
    storeName: {
      type: String,
      default: "",
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    remainingPoints: {
      type: Number,
      default: 0,
    },
    expired: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: String,
      default: "",
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const loyaltyAccountSchema = new mongoose.Schema(
  {
    customerPhone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    customerName: {
      type: String,
      default: "",
      trim: true,
    },
    pointsBalance: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalEarned: {
      type: Number,
      default: 0,
    },
    totalRedeemed: {
      type: Number,
      default: 0,
    },
    totalExpired: {
      type: Number,
      default: 0,
    },
    totalAdjusted: {
      type: Number,
      default: 0,
    },
    locCode: {
      type: String,
      default: "",
    },
    storeName: {
      type: String,
      default: "",
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
    transactions: {
      type: [loyaltyTransactionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

loyaltyAccountSchema.index({ customerName: 1 });
loyaltyAccountSchema.index({ locCode: 1 });

const LoyaltyAccount =
  mongoose.models.LoyaltyAccount || mongoose.model("LoyaltyAccount", loyaltyAccountSchema);

export default LoyaltyAccount;
