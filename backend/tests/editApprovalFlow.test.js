// End-to-end flow of a day book edit through the controllers, with the database
// replaced by in-memory stand-ins (no MongoDB needed).
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Transaction from "../model/Transaction.js";
import TransactionHistory from "../model/Transactionhistory.js";
import TransactionEditRequest from "../model/TransactionEditRequest.js";
import CloseTransaction from "../model/Closing.js";
import { editTransaction, approveEditRequest, rejectEditRequest } from "../controllers/EditController.js";

const id = () => new mongoose.Types.ObjectId();
const storeUser = { _id: id(), role: "store_admin", locCode: "144", username: "Store 144" };
const otherStoreUser = { _id: id(), role: "store_admin", locCode: "145" };
const admin = { _id: id(), role: "admin", username: "Admin" };

const call = async (handler, { user, params = {}, body = {} }) => {
    let status = 200;
    let json;
    const res = { status(code) { status = code; return this; }, json(v) { json = v; return this; } };
    await handler({ user, params, body, query: {} }, res);
    return { status, json };
};

const setup = () => {
    const txId = id();
    const db = {
        tx: { _id: txId, type: "booking", invoiceNo: "INV-1", locCode: "144", date: new Date("2026-12-20"),
            cash: "5000", rbl: "0", bank: "0", upi: "0", amount: "5000", billValue: 8000, securityAmount: 0, Balance: 0 },
        requests: [],
        history: [],
        cashPropagated: [],
    };
    const txDoc = () => db.tx && ({ ...db.tx, toObject: () => ({ ...db.tx }) });
    const reqDoc = (r) => r && ({ ...r, toObject: () => ({ ...r }) });
    const matches = (r, f) => Object.entries(f).every(([k, v]) => String(r[k]) === String(v));

    const stubs = {
        "Transaction.findById": [Transaction, "findById", async (q) => (String(q) === String(txId) ? txDoc() : null)],
        "Transaction.findByIdAndUpdate": [Transaction, "findByIdAndUpdate", async (_q, u) => { Object.assign(db.tx, u.$set); return txDoc(); }],
        "TransactionHistory.create": [TransactionHistory, "create", async (d) => { db.history.push(d); return d; }],
        "TransactionHistory.findOne": [TransactionHistory, "findOne", () => ({ sort: () => ({ lean: async () => null }) })],
        "TransactionEditRequest.exists": [TransactionEditRequest, "exists", async (f) => db.requests.some((r) => matches(r, f))],
        "TransactionEditRequest.create": [TransactionEditRequest, "create", async (d) => {
            const r = { _id: id(), status: "pending", ...JSON.parse(JSON.stringify(d)), transactionId: d.transactionId };
            db.requests.push(r);
            return r;
        }],
        "TransactionEditRequest.findById": [TransactionEditRequest, "findById", async (q) => reqDoc(db.requests.find((r) => String(r._id) === String(q)))],
        "TransactionEditRequest.findOneAndUpdate": [TransactionEditRequest, "findOneAndUpdate", async (f, u) => {
            const r = db.requests.find((x) => matches(x, f));
            if (!r) return null;
            Object.assign(r, u.$set);
            return reqDoc(r);
        }],
        "TransactionEditRequest.updateOne": [TransactionEditRequest, "updateOne", async () => ({})],
        "CloseTransaction.updateMany": [CloseTransaction, "updateMany", async (_f, u) => { db.cashPropagated.push(u.$inc.cash); return {}; }],
    };
    const originals = Object.values(stubs).map(([model, name, fn]) => { const o = model[name]; model[name] = fn; return [model, name, o]; });
    const restore = () => originals.forEach(([model, name, o]) => { model[name] = o; });
    return { db, txId, restore };
};

const splitToUpi = { cash: 3000, upi: 2000, editReason: "Customer paid 2000 by UPI" };

test("store staff edit waits for approval, then applies exactly once", async () => {
    const { db, txId, restore } = setup();
    try {
        const sent = await call(editTransaction, { user: storeUser, params: { id: String(txId) }, body: splitToUpi });
        assert.equal(sent.status, 202, JSON.stringify(sent.json));
        assert.equal(sent.json.status, "pending");
        assert.equal(db.tx.cash, "5000", "the day book must not change before approval");
        assert.equal(db.history.length, 0);

        const again = await call(editTransaction, { user: storeUser, params: { id: String(txId) }, body: splitToUpi });
        assert.equal(again.status, 409, "only one pending request per entry");

        const requestId = String(db.requests[0]._id);
        const approved = await call(approveEditRequest, { user: admin, params: { id: requestId } });
        assert.equal(approved.status, 200, JSON.stringify(approved.json));
        assert.equal(db.tx.cash, "3000");
        assert.equal(db.tx.upi, "2000");
        assert.equal(db.tx.amount, 5000);
        assert.equal(db.tx.billValue, 8000, "bill value never changes");
        assert.equal(db.requests[0].status, "approved");
        assert.equal(String(db.history[0].changedBy), String(storeUser._id));
        assert.equal(String(db.history[0].approvedBy), String(admin._id));
        assert.deepEqual(db.cashPropagated, [-2000], "closing cash follows the approved change");

        const twice = await call(approveEditRequest, { user: admin, params: { id: requestId } });
        assert.equal(twice.status, 409);
        assert.equal(db.history.length, 1);
    } finally {
        restore();
    }
});

test("store staff can't lower the amount, and can't edit another store", async () => {
    const { db, txId, restore } = setup();
    try {
        const lowered = await call(editTransaction, {
            user: storeUser, params: { id: String(txId) }, body: { cash: 3000, editReason: "typo in amount" },
        });
        assert.equal(lowered.status, 400);
        assert.match(lowered.json.message, /must still add up to ₹5,000/);

        const otherStore = await call(editTransaction, { user: otherStoreUser, params: { id: String(txId) }, body: splitToUpi });
        assert.equal(otherStore.status, 403);

        // Only payment fields can change, whatever else is sent
        const sneaky = await call(editTransaction, {
            user: admin, params: { id: String(txId) },
            body: { cash: 4000, editReason: "admin correction", locCode: "999", type: "income", billValue: 1, date: "2020-01-01" },
        });
        assert.equal(sneaky.status, 200, JSON.stringify(sneaky.json));
        assert.equal(db.tx.locCode, "144");
        assert.equal(db.tx.type, "booking");
        assert.equal(db.tx.billValue, 8000);
        assert.equal(db.requests.length, 0, "admin edits apply directly");
    } finally {
        restore();
    }
});

test("approval is refused when the entry changed, or for your own request; reject changes nothing", async () => {
    const { db, txId, restore } = setup();
    try {
        await call(editTransaction, { user: storeUser, params: { id: String(txId) }, body: splitToUpi });
        const requestId = String(db.requests[0]._id);

        const self = await call(approveEditRequest, { user: { ...admin, _id: storeUser._id }, params: { id: requestId } });
        assert.equal(self.status, 403);

        db.tx.cash = "4500"; db.tx.upi = "500"; // changed by someone else meanwhile
        const stale = await call(approveEditRequest, { user: admin, params: { id: requestId } });
        assert.equal(stale.status, 409);
        assert.equal(db.tx.cash, "4500");

        const rejected = await call(rejectEditRequest, { user: admin, params: { id: requestId }, body: { note: "Send a new one" } });
        assert.equal(rejected.status, 200);
        assert.equal(db.requests[0].status, "rejected");
        assert.equal(db.tx.cash, "4500");
        assert.equal(db.history.length, 0);
    } finally {
        restore();
    }
});
