import mongoose from "mongoose";

/**
 * A day book edit made by someone other than an Admin / Super Admin. Nothing on the
 * transaction changes until an Admin approves the request.
 */
const amountsSchema = new mongoose.Schema(
  {
    cash: { type: Number, default: 0 },
    rbl: { type: Number, default: 0 },
    bank: { type: Number, default: 0 },
    upi: { type: Number, default: 0 },
    securityAmount: { type: Number, default: 0 },
    Balance: { type: Number, default: 0 },
  },
  { _id: false }
);

const personSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    email: { type: String, default: "" },
    name: { type: String, default: "" },
    role: { type: String, default: "" },
  },
  { _id: false }
);

const transactionEditRequestSchema = new mongoose.Schema(
  {
    transactionId: { type: mongoose.Schema.Types.ObjectId, ref: "Transaction", required: true },
    locCode: { type: String, required: true },
    invoiceNo: { type: String, default: "" },
    type: { type: String, default: "" },
    category: { type: String, default: "" },
    customerName: { type: String, default: "" },
    transactionDate: { type: Date },
    billValue: { type: Number, default: 0 },

    // The entry's payment values when the request was made, and the requested ones.
    oldValues: { type: amountsSchema, required: true },
    newValues: { type: amountsSchema, required: true },

    reason: { type: String, required: true },
    reference: { type: String, default: "" },

    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    requestedBy: { type: personSchema, required: true },
    reviewedBy: { type: personSchema, default: undefined },
    reviewedAt: { type: Date },
    reviewNote: { type: String, default: "" },
  },
  { timestamps: true }
);

transactionEditRequestSchema.index({ status: 1, createdAt: -1 });
transactionEditRequestSchema.index({ locCode: 1, status: 1, createdAt: -1 });
// At most one pending request per entry (also guards against double-submits).
transactionEditRequestSchema.index(
  { transactionId: 1 },
  { unique: true, partialFilterExpression: { status: "pending" }, name: "one_pending_edit_per_transaction" }
);

const TransactionEditRequest = mongoose.model("TransactionEditRequest", transactionEditRequestSchema);
export default TransactionEditRequest;
