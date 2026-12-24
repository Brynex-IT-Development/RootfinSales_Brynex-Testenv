import mongoose from "mongoose";

const giftCardTransactionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["issue", "activate", "deactivate", "redeem", "return_restore", "adjust"],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      default: 0,
    },
    balanceAfter: {
      type: Number,
      required: true,
      default: 0,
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
    reason: {
      type: String,
      default: "",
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

const giftCardSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    initialValue: {
      type: Number,
      required: true,
      min: 1,
    },
    balance: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ["active", "partially_used", "redeemed", "expired", "inactive"],
      default: "active",
      index: true,
    },
    customerName: {
      type: String,
      default: "",
      trim: true,
    },
    customerPhone: {
      type: String,
      default: "",
      trim: true,
    },
    paymentMethod: {
      type: String,
      enum: ["cash", "bank", "upi"],
      default: "cash",
    },
    issuedStore: {
      type: String,
      default: "",
    },
    locCode: {
      type: String,
      default: "",
      index: true,
    },
    issuedDate: {
      type: Date,
      default: Date.now,
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: "",
    },
    soldTransactionId: {
      type: String,
      default: "",
    },
    createdBy: {
      type: String,
      default: "",
    },
    transactions: {
      type: [giftCardTransactionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

giftCardSchema.index({ issuedDate: -1 });
giftCardSchema.index({ customerPhone: 1 });

const GiftCard = mongoose.models.GiftCard || mongoose.model("GiftCard", giftCardSchema);

export default GiftCard;
