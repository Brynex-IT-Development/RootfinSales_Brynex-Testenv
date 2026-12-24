import mongoose from "mongoose";

const voucherRedemptionSchema = new mongoose.Schema(
  {
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesInvoice",
      default: null,
    },
    invoiceNumber: {
      type: String,
      default: "",
    },
    customerName: {
      type: String,
      default: "",
    },
    customerPhone: {
      type: String,
      default: "",
    },
    discountApplied: {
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
    status: {
      type: String,
      enum: ["applied", "restored"],
      default: "applied",
    },
    redeemedAt: {
      type: Date,
      default: Date.now,
    },
    restoredAt: {
      type: Date,
      default: null,
    },
  },
  { _id: true }
);

const voucherSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    batchId: {
      type: String,
      default: "",
      index: true,
    },
    batchName: {
      type: String,
      default: "",
    },
    discountType: {
      type: String,
      enum: ["fixed", "percentage"],
      required: true,
      default: "fixed",
    },
    discountValue: {
      type: Number,
      required: true,
      min: 0,
    },
    maxDiscountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    minBillAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    validFrom: {
      type: Date,
      default: Date.now,
    },
    validUntil: {
      type: Date,
      default: null,
    },
    // 0 means unlimited uses
    usageLimit: {
      type: Number,
      default: 1,
      min: 0,
    },
    usedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Empty array = applicable to all stores
    applicableStores: {
      type: [String],
      default: [],
    },
    // Empty array = applicable to all categories
    applicableCategories: {
      type: [String],
      default: [],
    },
    // Empty array = applicable to all items (matches SKU or item name)
    applicableItems: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["active", "used", "expired", "inactive"],
      default: "active",
      index: true,
    },
    notes: {
      type: String,
      default: "",
    },
    locCode: {
      type: String,
      default: "",
    },
    createdBy: {
      type: String,
      default: "",
    },
    redemptions: {
      type: [voucherRedemptionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

voucherSchema.index({ validUntil: 1 });
voucherSchema.index({ createdAt: -1 });

const Voucher = mongoose.models.Voucher || mongoose.model("Voucher", voucherSchema);

export default Voucher;
