// import mongoose from "mongoose";

// const transactionSchema = new mongoose.Schema(
//   {
//     type: {
//       type: String,
//       required: true,
//     },
//     invoiceNo: {
//       type: String,
//       required: true,
//       unique: true
//     },
//     category: {
//       type: String,
//       required: true,

//     },
//     remark: {
//       type: String,
//       default: "",
//     },
//     billValue: {
//   type: Number,
//   default: 0,
// },
//     amount: {
//       type: String,
//       required: true,
//     },
//     cash: {
//       type: String,
//       required: true,
//     },
//     bank: {
//       type: String,
//       required: true,
//     },
//     upi: {
//       type: String,
//       required: true,
//     },
//     paymentMethod: {
//       type: String,
//       enum: ["cash", "bank", "upi", "split"],
//       required: true,
//     },
//     date: {
//       type: Date,
//       required: true,
//     },
//     locCode: {
//       type: String,
//       required: true,
//     },
//     quantity: {
//       type: String,
//       default: ""
//     },

//     // ✅ NEW FIELD
//     customerName: {
//       type: String,
//       default: "", // optional fallback
//     },
//     securityAmount: 
//     { type: Number,
//        default: 0 },

// Balance:
//  { type: Number, 
//   default: 0 },


//   subCategory1: {
//   type: String,
//   default: "",   // ← helps prevent undefined values
// },

// totalTransaction: {
//   type: Number,
//   default: 0
// },



//   },
//   { timestamps: true }
// );


// const Transaction = mongoose.model("Transaction", transactionSchema);
// export default Transaction;



import mongoose from "mongoose";

const transactionSchema = new mongoose.Schema(
  {
    type:         { type: String, required: true },

    invoiceNo:    { type: String, required: true },

    category:     { type: String, required: true },
    subCategory:  { type: String, default: "" }, // Added missing subCategory field

    expenseType:  { type: String, default: "" },
    entryType:    { type: String, default: "" },

    remark:       { type: String, default: "" },

    billValue:    { type: Number, default: 0 },

    amount:       { type: String,  required: true },

    cash:         { type: String,  required: true },
    rbl:          { type: String,  default: "0" },
    bank:         { type: String,  required: true },
    upi:          { type: String,  required: true },

    paymentMethod:{ type: String,  enum: ["cash","bank","upi","split"], required: true },
    bankAccount:  { type: String, default: "" },

    date:         { type: Date,    required: true },

    locCode:      { type: String,  required: true },
    isAdminLevel: { type: Boolean, default: false },

    quantity:     { type: String,  default: "" },

    /* existing extras */
    customerName:    { type: String, default: "" },
    securityAmount:  { type: Number, default: 0 },
    Balance:         { type: Number, default: 0 },
    subCategory1:    { type: String, default: "" },
    totalTransaction:{ type: Number, default: 0 },
    discountAmount:  { type: Number, default: 0 },
    voucherDiscountAmount: { type: Number, default: 0 },
    loyaltyDiscountAmount: { type: Number, default: 0 },
    giftCardRedeemedAmount:{ type: Number, default: 0 },
    giftCardSaleAmount:    { type: Number, default: 0 },

    /* Edit tracking fields */
    editedBy:     { type: String },
    editedAt:     { type: Date },
    editReason:   { type: String, default: "" },

    /* 🔺 NEW – stores the uploaded file inside MongoDB */
    attachment: {
      filename:    { type: String },
      contentType: { type: String },
      data:        { type: Buffer }   // binary data (base-64 decoded)
    },

    /* Further receipts when more than one is attached (the first stays in `attachment`
       so existing readers keep working). Excluded from queries unless asked for with
       .select("+additionalAttachments"); aggregations must project it out. */
    additionalAttachments: {
      type: [{
        _id:         false,
        filename:    { type: String },
        contentType: { type: String },
        data:        { type: Buffer }
      }],
      select: false,
      default: undefined
    }
  },
  { timestamps: true }
);

// Compound index for GetPayment queries (locCode + date) — biggest perf win
transactionSchema.index({ locCode: 1, date: -1 });
// Date-only index for admin queries across all stores
transactionSchema.index({ date: -1 });
// Index for getEditedTransactions query (locCode + date + editedBy exists)
transactionSchema.index({ locCode: 1, date: -1, editedBy: 1 });
// Compound unique index: one record per invoiceNo+locCode+type (allows Booking and RentOut with same invoiceNo)
transactionSchema.index({ invoiceNo: 1, locCode: 1, type: 1 }, { unique: true, sparse: true });

const Transaction = mongoose.model("Transaction", transactionSchema);
export default Transaction;
