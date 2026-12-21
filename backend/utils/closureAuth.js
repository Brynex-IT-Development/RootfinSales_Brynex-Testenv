import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import mongoose from "mongoose";
import User from "../model/UserModel.js";
import { isEditApprover } from "./paymentEdit.js";

// AUTH_SECRET should be set in deployments. Keep a local key stable across restarts.
const localSecretFile = new URL("../.closure-auth-secret", import.meta.url);
const localSecret = () => {
    try {
        const saved = readFileSync(localSecretFile, "utf8").trim();
        if (saved) return saved;
    } catch (_error) { /* Generate a key below. */ }
    const generated = randomBytes(32).toString("hex");
    try {
        writeFileSync(localSecretFile, generated, { flag: "wx", mode: 0o600 });
        return generated;
    } catch (_error) {
        try { return readFileSync(localSecretFile, "utf8").trim() || generated; }
        catch (_readError) { return generated; }
    }
};
const secret = process.env.AUTH_SECRET || localSecret();
const sign = (payload) => createHmac("sha256", secret).update(payload).digest("base64url");

export const createClosureAuthToken = (user) => {
    const payload = Buffer.from(JSON.stringify({
        id: String(user._id),
        expires: Date.now() + 12 * 60 * 60 * 1000
    })).toString("base64url");
    return `${payload}.${sign(payload)}`;
};

/**
 * Verifies the signed session token and loads the signed-in user from the database.
 * On failure it sends the response itself and returns null.
 */
const authenticate = async (req, res) => {
    let session;
    try {
        const token = req.get("Authorization")?.replace(/^Bearer\s+/i, "") || "";
        const [payload, signature] = token.split(".");
        if (!payload || !signature) {
            res.status(401).json({ message: "Please sign in again." });
            return null;
        }

        const expected = Buffer.from(sign(payload));
        const received = Buffer.from(signature);
        if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
            res.status(401).json({ message: "Invalid session." });
            return null;
        }

        session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch (_error) {
        res.status(401).json({ message: "Invalid session." });
        return null;
    }
    if (!session?.expires || session.expires < Date.now()) {
        res.status(401).json({ message: "Session expired. Please sign in again." });
        return null;
    }

    if (mongoose.connection.readyState !== 1) {
        res.status(503).json({ message: "Database unavailable. Please try again when MongoDB reconnects." });
        return null;
    }
    let user;
    try {
        user = await User.findById(session.id).select("power role email username locCode allowedLocCodes");
    } catch (error) {
        console.error("Session user lookup failed:", error);
        res.status(503).json({ message: "Database unavailable. Please try again shortly." });
        return null;
    }
    if (!user) {
        res.status(401).json({ message: "Please sign in again." });
        return null;
    }
    return user;
};

/** Any signed-in user. Sets req.user. */
export const requireUser = async (req, res, next) => {
    const user = await authenticate(req, res);
    if (!user) return;
    req.user = user;
    next();
};

/** Admin or Super Admin only (they approve day book edit requests). Sets req.user. */
export const requireEditApprover = async (req, res, next) => {
    const user = await authenticate(req, res);
    if (!user) return;
    if (!isEditApprover(user)) {
        return res.status(403).json({ message: "Only an Admin or Super Admin can review edit requests." });
    }
    req.user = user;
    next();
};

export const requireClosureApprover = async (req, res, next) => {
    const user = await authenticate(req, res);
    if (!user) return;
    const userRole = (user.role || "").toLowerCase().trim();
    const permitted =
        ["admin", "super_admin", "superadmin", "financial_head"].includes(userRole) ||
        ["admin", "super_admin"].includes(user.power);
    if (!permitted) {
        return res.status(403).json({ message: "Accountant or admin access required." });
    }
    req.user = user;
    next();
};
