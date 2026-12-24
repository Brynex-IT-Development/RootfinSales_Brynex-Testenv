import CloseTransaction from "../model/Closing.js";
import Transaction from "../model/Transaction.js";
import SalesInvoice from "../model/SalesInvoice.js";
import GiftCard from "../model/GiftCard.js";
import { propagateCashDiff } from "../utils/cashPropagation.js";
import mongoose from "mongoose";
import { businessDate, closureStatusFor } from "../utils/daybookDates.js";
import { hasDaybookActivity } from "../utils/daybookActivity.js";

export const CloseController = async (req, res) => {
    try {
        // ✅ CORRECT FIELD MAPPING:
        // The frontend sends:
        // - totalCash = calculated closing cash (RootFin total, shown as "Closing Cash" in UI) = 20602
        // - totalAmount = physical cash from denominations (shown as "Physical Cash" in UI) = 20600
        // 
        // We need to save:
        // - cash field = calculated closing cash (totalCash) = 20602 - used as next day's opening balance
        // - Closecash field = physical cash count (totalAmount) = 20600
        //
        // The mapping is correct - totalCash → cash, totalAmount → Closecash
        const { totalBankAmount: bank, totalAmount: Closecash, locCode, date, totalCash: cash, email } = req.body;
        const denominations = Array.isArray(req.body.denominations)
            ? req.body.denominations.slice(0, 20).map((q) => Math.max(0, parseInt(q, 10) || 0))
            : undefined;
        
        console.log("💰 Saving close data:", {
            receivedTotalCash: req.body.totalCash,
            receivedTotalAmount: req.body.totalAmount,
            savingAsCash: cash,
            savingAsClosecash: Closecash,
            note: "cash = calculated closing (next day opening), Closecash = physical count"
        });

        console.log(bank, cash, Closecash, email, locCode, date);

        if (bank === undefined || Closecash === undefined || cash === undefined || !locCode || !date) {
            return res.status(400).json({
                message: "All fields are required",
            });
        }
        

        console.log("Provided Date:", date);

        // Convert date from "DD-MM-YYYY" to valid Date object
        let formattedDate;
        if (date.includes("-") && date.split("-")[0].length === 2) {
            const [day, month, year] = date.split("-");
            formattedDate = new Date(`${year}-${month}-${day}`);
        } else {
            formattedDate = new Date(date);
        }

        if (isNaN(formattedDate.getTime())) {
            return res.status(400).json({
                message: "Invalid date format. Use DD-MM-YYYY or a valid date string.",
            });
        }

        const closingDate = formattedDate.toISOString().slice(0, 10);
        const today = businessDate();
        if (closingDate > today) {
            return res.status(400).json({ message: "Future daybooks cannot be closed." });
        }

        // Check if an entry already exists for the given date and locCode
        const existingClose = await CloseTransaction.findOne({
            locCode: String(locCode),
            date: { $gte: formattedDate, $lt: new Date(formattedDate.getTime() + 86400000) }
        });

        if (existingClose) {
            const oldCash = Number(existingClose.cash) || 0;
            const newCash = Number(cash) || 0;
            const cashDiff = newCash - oldCash;

            // Update existing document
            existingClose.bank = bank;
            existingClose.cash = cash;
            existingClose.Closecash = Closecash;
            existingClose.email = email;
            if (denominations) existingClose.denominations = denominations;
            // Status is derived on the server only; any client-sent status is ignored.
            existingClose.status = closureStatusFor(closingDate, today);

            await existingClose.save();

            // Propagate difference to next day and beyond
            if (cashDiff !== 0) {
                await propagateCashDiff(locCode, formattedDate, cashDiff, false);
            }

            return res.status(200).json({
                message: "Cash and bank details updated successfully",
                data: existingClose,
            });
        } else {
            // Create new document
            const CloseCashBank = new CloseTransaction({
                bank,
                Closecash,
                cash,
                locCode,
                date: formattedDate,
                email,
                denominations,
                status: closureStatusFor(closingDate, today)
            });

            await CloseCashBank.save();

            // Propagate calculated cash to next day and beyond
            await propagateCashDiff(locCode, formattedDate, cash, false);

            return res.status(201).json({
                message: "Cash and bank details saved successfully",
                data: CloseCashBank,
            });
        }
    } catch (error) {
        console.error("Error:", error);
        return res.status(500).json({
            message: "An error occurred while saving the data.",
            error: error.message,
        });
    }
};




export const GetCloseController = async (req, res) => {
    try {
        const { date, locCode } = req.query;
        if (!locCode) {
            return res.status(200).json({
                message: "No locCode provided",
                data: null
            });
        }
        if (!date) {
            return res.status(400).json({
                message: "date is required"
            });
        }

        const targetDate = new Date(date);
        if (Number.isNaN(targetDate.getTime())) {
            return res.status(400).json({ message: "Invalid date" });
        }
        const startOfDay = new Date(targetDate.toISOString().slice(0, 10));
        const endOfDay = new Date(startOfDay.getTime() + 86400000);

        const data = await CloseTransaction.findOne({
            locCode,
            date: {
                $gte: startOfDay,
                $lt: endOfDay
            }
        });

        if (!data) {
            // Lets the DaybookGuard tell a missed closing apart from a store that
            // had no day book yet (e.g. one just created via Add New Store).
            const closingRequired = await hasDaybookActivity(locCode, startOfDay.toISOString());
            return res.status(200).json({
                message: "No Data Found",
                data: null,
                closingRequired
            });
        }

        // Convert to plain object to ensure all fields are accessible
        const dataObj = data.toObject ? data.toObject() : (data._doc || data);
        
        // ✅ Return cash field (calculated closing) as the opening balance for next day
        // This is the value that should be used as next day's opening
        console.log(`📊 GetCloseController for ${locCode} on ${date}:`, {
            cash: dataObj.cash,
            Closecash: dataObj.Closecash,
            note: "cash field (calculated closing) will be used as next day's opening balance"
        });

        res.status(200).json({
            message: "data Found",
            data: dataObj
        });
    } catch (error) {
        console.error("GetCloseController error:", error);
        res.status(500).json({
            message: "Internal server Error"
        });
    }
}

export const GetPendingClosures = async (_req, res) => {
    try {
        // All stores' late closures must be listed here; a store's frozen day
        // can only be unlocked once its closure appears for approval.
        const data = await CloseTransaction.find({
            status: "pending_approval"
        }).sort({ date: -1 }).lean();
        return res.status(200).json({ data });
    } catch (error) {
        return res.status(500).json({ message: "Error fetching pending closures", error: error.message });
    }
};

export const ApproveClosure = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: "Invalid closure ID" });
        }
        const data = await CloseTransaction.findOneAndUpdate(
            { _id: req.params.id, status: "pending_approval" },
            { $set: { status: "closed" } },
            { new: true }
        );
        if (!data) return res.status(404).json({ message: "Pending closure not found" });
        return res.status(200).json({ message: "Closure approved successfully", data });
    } catch (error) {
        return res.status(500).json({ message: "Error approving closure", error: error.message });
    }
};


export const GetAllCloseData = async (req, res) => {
    try {
        const { date, role } = req.query;

        if (role !== 'admin') {
            return res.status(401).json({ message: "You are not a Admin" });
        }

        const targetDate = new Date(date);
        const startOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
        const endOfDay   = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate() + 1);

        const manualCloseData = await CloseTransaction.find({
            date: { $gte: startOfDay, $lt: endOfDay }
        }).lean();

        // Aggregate Offer redemptions & gift card sales per store for the close date
        const [dayInvoices, dayGiftCards] = await Promise.all([
            SalesInvoice.find({
                invoiceDate: { $gte: startOfDay, $lt: endOfDay },
                category: { $not: /^return$/i },
                invoiceNumber: { $not: /^(RTN|RET)-/i },
                returnStatus: { $nin: ["full", "Full"] },
            })
                .select("locCode voucherDiscountAmount loyaltyDiscountAmount giftCardRedeemedAmount")
                .lean(),
            GiftCard.find({
                issuedDate: { $gte: startOfDay, $lt: endOfDay },
            })
                .select("locCode initialValue")
                .lean(),
        ]);

        const offersByLoc = {};
        const ensureLoc = (code) => {
            const k = String(code || "001");
            if (!offersByLoc[k]) {
                offersByLoc[k] = {
                    giftCardSales: 0,
                    giftCardRedemptions: 0,
                    voucherDiscounts: 0,
                    loyaltyRedemptions: 0,
                };
            }
            return offersByLoc[k];
        };

        let totalGiftCardSales = 0;
        let totalGiftCardRedemptions = 0;
        let totalVoucherDiscounts = 0;
        let totalLoyaltyRedemptions = 0;

        for (const inv of dayInvoices) {
            const bucket = ensureLoc(inv.locCode);
            const gc = Number(inv.giftCardRedeemedAmount) || 0;
            const v = Number(inv.voucherDiscountAmount) || 0;
            const l = Number(inv.loyaltyDiscountAmount) || 0;
            bucket.giftCardRedemptions += gc;
            bucket.voucherDiscounts += v;
            bucket.loyaltyRedemptions += l;
            totalGiftCardRedemptions += gc;
            totalVoucherDiscounts += v;
            totalLoyaltyRedemptions += l;
        }

        for (const gc of dayGiftCards) {
            const bucket = ensureLoc(gc.locCode);
            const val = Number(gc.initialValue) || 0;
            bucket.giftCardSales += val;
            totalGiftCardSales += val;
        }

        const enrichedCloseData = manualCloseData.map((row) => {
            const o = offersByLoc[String(row.locCode)] || {
                giftCardSales: 0,
                giftCardRedemptions: 0,
                voucherDiscounts: 0,
                loyaltyRedemptions: 0,
            };
            return {
                ...row,
                giftCardSales: Math.round(o.giftCardSales * 100) / 100,
                giftCardRedemptions: Math.round(o.giftCardRedemptions * 100) / 100,
                voucherDiscounts: Math.round(o.voucherDiscounts * 100) / 100,
                loyaltyRedemptions: Math.round(o.loyaltyRedemptions * 100) / 100,
            };
        });

        res.status(200).json({
            data: enrichedCloseData,
            offersSummary: {
                giftCardSales: Math.round(totalGiftCardSales * 100) / 100,
                giftCardRedemptions: Math.round(totalGiftCardRedemptions * 100) / 100,
                voucherDiscounts: Math.round(totalVoucherDiscounts * 100) / 100,
                loyaltyRedemptions: Math.round(totalLoyaltyRedemptions * 100) / 100,
            },
            offersByLoc,
        });

    } catch (error) {
        console.error("GetAllCloseData error:", error);
        res.status(500).json({ message: "Internal server Error" });
    }
}

// Get Financial Summary with Edit Support
export const getFinancialSummaryWithEdit = async (req, res) => {
    try {
        const { date, locCode, role } = req.query;

        if (!date || !locCode) {
            return res.status(400).json({
                message: "Date and locCode are required"
            });
        }

        // Parse the date to match the format
        const targetDate = new Date(date);
        const startOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
        const endOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate() + 1);

        // Get MongoDB transactions for this location and date
        const mongoTransactions = await Transaction.find({
            locCode: locCode,
            date: {
                $gte: startOfDay,
                $lt: endOfDay
            }
        }).sort({ createdAt: -1 });

        const dateStr = date;
        // External rental (TWS) integration removed — all totals come from store transactions
        const externalBank = 0;
        const externalUPI = 0;
        const externalCash = 0;
        const externalRbl = 0;

        // Calculate Bank + UPI total from MongoDB transactions
        let mongoBank = 0;
        let mongoUPI = 0;
        let mongoCash = 0;

        console.log(`Processing ${mongoTransactions.length} MongoDB transactions for locCode: ${locCode}`);
        
        mongoTransactions.forEach((transaction, index) => {
            const bankAmount = parseInt(transaction.bank) || 0;
            const cashAmount = parseInt(transaction.cash) || 0;
            const upiAmount = parseInt(transaction.upi) || 0;

            console.log(`MongoDB Transaction ${index + 1}: Bank=${bankAmount}, UPI=${upiAmount}, Cash=${cashAmount}`);

            mongoBank += bankAmount;
            mongoUPI += upiAmount;
            mongoCash += cashAmount;
        });

        // Combine MongoDB + External API data (like Financial Summary)
        const totalBank = mongoBank + externalBank;
        const totalUPI = mongoUPI + externalUPI;
        const totalCash = mongoCash + externalCash;
        const calculatedBankUPI = totalBank + totalUPI;
        
        console.log(`External API for ${locCode}: Bank=${externalBank}, UPI=${externalUPI}, RBL=${externalRbl}, Cash=${externalCash}`);
        console.log(`MongoDB Total for ${locCode}: Bank=${mongoBank}, UPI=${mongoUPI}, Cash=${mongoCash}`);
        console.log(`Combined Total for ${locCode}: Bank=${totalBank}, UPI=${totalUPI}, RBL=${externalRbl}, Bank+UPI=${calculatedBankUPI}, Cash=${totalCash}`);

        // Get closing data if exists
        const closingData = await CloseTransaction.findOne({
            locCode,
            date: {
                $gte: startOfDay,
                $lt: endOfDay
            }
        });

        res.status(200).json({
            success: true,
            data: {
                locCode,
                date: dateStr,
                transactions: mongoTransactions, // Include individual transactions for editing
                summary: {
                    mongoBank,
                    mongoUPI,
                    mongoCash,
                    externalBank,
                    externalUPI,
                    externalCash,
                    externalRbl,
                    totalBank,
                    totalUPI,
                    totalCash,
                    calculatedBankUPI,
                    totalTransactions: mongoTransactions.length
                },
                closingData: closingData || null,
                canEdit: role === 'admin' || role === 'super_admin' // Add edit permission flag
            }
        });

    } catch (error) {
        console.error("getFinancialSummaryWithEdit error:", error);
        res.status(500).json({
            message: "Internal server Error",
            error: error.message
        });
    }
};
