// models/TransactionHistory.js

import mongoose from "mongoose";

const transactionHistorySchema = new mongoose.Schema({
  invoiceNo: { type: String, required: true },
  originalTransactionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction',
    required: true,
  },
  historyType: {
    type: String,
    enum: ['EDIT', 'DELETE'],
    required: true,
  },
  changedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  changedAt: {
    type: Date,
    default: Date.now,
  },
  reason: {
    type: String,
    default: ''
  },
  
  oldData: {
    type: Object,
    required: true,
  },
  newData: {
    type: Object, // Optional for DELETE
    default: null,
  },
  // Set when the edit was made by a non-admin and applied after an Admin approved it
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  editRequestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TransactionEditRequest',
    default: null,
  }
}, { timestamps: true });

transactionHistorySchema.index({ invoiceNo: 1 });
transactionHistorySchema.index({ originalTransactionId: 1 });
transactionHistorySchema.index({ changedAt: -1 });

const TransactionHistory = mongoose.model('TransactionHistory', transactionHistorySchema);
export default TransactionHistory;
