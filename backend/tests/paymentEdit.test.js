import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../model/UserModel.js";
import { createClosureAuthToken, requireUser, requireEditApprover } from "../utils/closureAuth.js";
import {
    isEditApprover,
    canAccessLocCode,
    readPaymentEdit,
    validatePaymentEdit,
    isStaleRequest,
} from "../utils/paymentEdit.js";

const booking = { type: "booking", cash: "5000", rbl: "0", bank: "0", upi: "0", billValue: 8000, securityAmount: 0, Balance: 0 };
const reason = "Customer paid by UPI, entered as cash by mistake";

const check = (tx, body, isApprover, extra = {}) =>
    validatePaymentEdit({ tx, next: readPaymentEdit(tx, body), isApprover, reason, ...extra });

test("only admin and super admin are edit approvers", () => {
    assert.equal(isEditApprover({ role: "admin" }), true);
    assert.equal(isEditApprover({ role: "super_admin" }), true);
    assert.equal(isEditApprover({ role: "Super Admin" }), true);
    assert.equal(isEditApprover({ role: "store_admin", power: "admin" }), true); // legacy power field
    for (const role of ["store_admin", "store_manager", "normal_user", "cluster_admin", "warehouse_admin", "financial_head"]) {
        assert.equal(isEditApprover({ role }), false, role);
    }
    assert.equal(isEditApprover(null), false);
});

test("non-admins can only reach their own store's entries", () => {
    assert.equal(canAccessLocCode({ locCode: "144" }, "144"), true);
    assert.equal(canAccessLocCode({ locCode: "144" }, "145"), false);
    assert.equal(canAccessLocCode({ locCode: "", allowedLocCodes: ["145"] }, "145"), true);
    assert.equal(canAccessLocCode({ locCode: "144" }, ""), false);
});

test("store staff can move money between payment modes", () => {
    assert.deepEqual(check(booking, { cash: 3000, upi: 2000 }, false), []);
    assert.deepEqual(check(booking, { cash: 0, upi: 5000 }, false), []);
});

test("store staff can't lower or raise the amount received", () => {
    const lowered = check(booking, { cash: 3000 }, false);
    assert.ok(lowered.some((e) => e.includes("must still add up to ₹5,000")), lowered.join("\n"));

    const raised = check(booking, { cash: 5000, upi: 1000 }, false);
    assert.ok(raised.some((e) => e.includes("must still add up")), raised.join("\n"));
});

test("no payment reference is needed when cash moves to UPI, bank or RBL", () => {
    for (const mode of ["upi", "bank", "rbl"]) {
        assert.deepEqual(check(booking, { cash: 0, [mode]: 5000 }, false), [], mode);
    }
    const upiBooking = { ...booking, cash: "0", upi: "5000" };
    assert.deepEqual(check(upiBooking, { cash: 5000, upi: 0 }, false), []);
});

test("a cash-to-bank shuffle that keeps the net the same is still blocked", () => {
    const transfer = { type: "money transfer", cash: "-5000", rbl: "0", bank: "5000", upi: "0" };
    const errors = check(transfer, { cash: -3000, bank: 3000 }, false);
    assert.ok(errors.some((e) => e.includes("must still add up")), errors.join("\n"));
});

test("everyone needs a reason and a real change", () => {
    assert.ok(validatePaymentEdit({ tx: booking, next: readPaymentEdit(booking, { cash: 3000 }), isApprover: true, reason: "" })
        .some((e) => e.includes("reason")));
    assert.ok(check(booking, {}, true).includes("Nothing was changed."));
});

test("admins can change the amount but never above the bill value", () => {
    assert.deepEqual(check(booking, { cash: 3000 }, true), []);
    assert.deepEqual(check(booking, { cash: 8000 }, true), []);
    const over = check(booking, { cash: 8500 }, true);
    assert.ok(over.some((e) => e.includes("more than the bill value ₹8,000")), over.join("\n"));
});

test("old entries already above their bill value can still be re-split", () => {
    const legacy = { type: "return", cash: "-6000", rbl: "0", bank: "0", upi: "0", billValue: 2000 };
    assert.deepEqual(check(legacy, { cash: 0, upi: 6000 }, false), []);
});

test("refund rows are stored negative whatever sign is typed", () => {
    const refund = { type: "return", cash: "-1000", rbl: "0", bank: "0", upi: "0" };
    const next = readPaymentEdit(refund, { cash: 0, upi: 1000 });
    assert.equal(next.upi, -1000);
    assert.equal(next.cash, 0);
});

test("money-in rows reject negative amounts and non-numbers", () => {
    assert.ok(check(booking, { cash: 7000, upi: -2000 }, true).includes("Payment amounts can't be negative."));
    assert.throws(() => readPaymentEdit(booking, { cash: "12abc" }), /Cash must be a number/);
});

test("rent out: payments must equal security + balance, and staff can't change either", () => {
    const rentOut = { type: "RentOut", cash: "3000", rbl: "0", bank: "0", upi: "0", securityAmount: 2000, Balance: 1000, billValue: 1500 };
    assert.deepEqual(check(rentOut, { cash: 1000, upi: 2000 }, false), []);

    const changedSecurity = check(rentOut, { securityAmount: 1000, Balance: 2000 }, false);
    assert.ok(changedSecurity.some((e) => e.includes("only be changed by an Admin")), changedSecurity.join("\n"));

    const unbalanced = check(rentOut, { securityAmount: 1500 }, true);
    assert.ok(unbalanced.some((e) => e.includes("must equal security + balance")), unbalanced.join("\n"));
});

test("a request goes stale when the entry changes after it was made", () => {
    const request = { oldValues: { cash: 5000, rbl: 0, bank: 0, upi: 0, securityAmount: 0, Balance: 0 } };
    assert.equal(isStaleRequest(request, booking), false);
    assert.equal(isStaleRequest(request, { ...booking, cash: "4000", upi: "1000" }), true);
});

const run = async (middleware, token) => {
    let status = 200;
    let admitted = false;
    const req = { get: () => (token ? `Bearer ${token}` : undefined) };
    const res = { status(code) { status = code; return this; }, json() { return this; } };
    await middleware(req, res, () => { admitted = true; });
    return { status, admitted, user: req.user };
};

test("edit endpoints need a signed-in user; reviewing needs Admin", async () => {
    const originalFindById = User.findById;
    const originalReadyState = mongoose.connection._readyState;
    let user = { _id: "507f1f77bcf86cd799439011", role: "store_admin", locCode: "144" };
    User.findById = () => ({ select: async () => user });
    mongoose.connection._readyState = 1;
    try {
        const token = createClosureAuthToken({ _id: user._id });

        assert.equal((await run(requireUser, "")).status, 401);
        assert.equal((await run(requireUser, `${token}x`)).status, 401);

        const storeAdmin = await run(requireUser, token);
        assert.equal(storeAdmin.admitted, true);
        assert.equal(storeAdmin.user.locCode, "144");

        const denied = await run(requireEditApprover, token);
        assert.equal(denied.status, 403);
        assert.equal(denied.admitted, false);

        user = { _id: user._id, role: "admin" };
        assert.equal((await run(requireEditApprover, token)).admitted, true);

        user = null; // account deleted
        assert.equal((await run(requireUser, token)).status, 401);
    } finally {
        User.findById = originalFindById;
        mongoose.connection._readyState = originalReadyState;
    }
});
