import Headers from '../components/Header.jsx';
import React, { useEffect, useRef, useState } from "react";
import { useKeyboardFormNav } from "../hooks/useKeyboardFormNav";
import Select, { components as selectComponents } from "react-select";
import baseUrl from '../api/api.js';
import { CSVLink } from 'react-csv';
import { Helmet } from "react-helmet";
import { FiDownload, FiEdit2 } from "react-icons/fi";
import useSidebar from "../hooks/useSidebar";
import { excludeAdminOnlyTransactions } from "../utils/adminTransactionVisibility.js";
import { getTxTime } from "../utils/txTime.js";

const categories = [
  { value: "all", label: "All" },
  { value: "booking", label: "Booking" },
  { value: "RentOut", label: "Rent Out" },
  { value: "Refund", label: "Refund" },
  { value: "Return", label: "Return" },
  { value: "Cancel", label: "Cancel" },
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
  { value: "money transfer", label: "Cash to Bank" },
];

const headers = [
  { label: "Date", key: "date" },
  { label: "Time", key: "time" },
  { label: "Invoice No", key: "invoiceNo" },
  { label: "Customer Name", key: "customerName" },
  { label: "Quantity", key: "quantity" },
  { label: "Category", key: "Category" },
  { label: "Sub Category", key: "SubCategory" },
  { label: "Balance Payable", key: "SubCategory1" },
  { label: "Amount", key: "amount" },
  { label: "Total Transaction", key: "totalTransaction" },
  { label: "security", key: "securityAmount" },
  { label: "Balance Payable", key: "Balance" },
  { label: "Remark", key: "remark" },
  { label: "Discount", key: "discountAmount" },
  { label: "Bill Value", key: "billValue" },
  { label: "Cash", key: "cash" },
  { label: "Razorpay", key: "rbl" }, // ✅ Added RBL to headers
  { label: "Card/Bank", key: "bank" },
  { label: "UPI", key: "upi" },
  { label: "Attachment", key: "attachment" },
];

const subCategories = [
  { value: "all", label: "All" },
  { value: "advance", label: "Advance" },
  { value: "Balance Payable", label: "Balance Payable" },
  { value: "security", label: "Security" },
  { value: "cancellation Refund", label: "Cancellation Refund" },
  { value: "security Refund", label: "Security Refund" },
  { value: "compensation", label: "Compensation" },
  { value: "petty expenses", label: "Office Expense" },
  { value: "shoe sales", label: "Shoe Sales" },
  { value: "shirt sales", label: "Shirt Sales" },
  { value: "mixed sales", label: "Mixed Sales (Shoes & Shirts)" },
  { value: "bulk amount transfer", label: "Cash to Bank" },
  // Expense sub-categories
  { value: "dry cleaning", label: "Dry Cleaning" },
  { value: "altration", label: "Altration" },
  { value: "material", label: "Material" },
  { value: "courier charges", label: "Courier Charges" },
  { value: "maintenance expenses", label: "Repairs & Maintenance" },
  { value: "travel exp", label: "Travel Exp" },
  { value: "fuel exp", label: "Fuel Exp" },
  { value: "telephone internet", label: "Internet Expense" },
  { value: "utility bill", label: "Electricity Charges" },
  { value: "waste management", label: "Waste Management" },
  { value: "water charges", label: "Water Charges" },
  { value: "salary", label: "Salary / Salary Advance" },
  { value: "printing stationary", label: "Printing & Stationary" },
  { value: "staff welfare", label: "Staff Welfare" },
  { value: "staff reimbursement", label: "Staff Accommodation" },
  { value: "rent", label: "Rent" },
  { value: "asset purchase", label: "Asset Purchase" },
  { value: "incentive", label: "Incentive" },
  { value: "spot incentive", label: "Incentive (Spot)" },
  { value: "other expenses", label: "Refund" },
  { value: "write off", label: "Write Off" },
  { value: "promotion_services", label: "Promotion / Services" },
  { value: "shoe sales return", label: "Shoe Sales Return" },
  { value: "shirt sales return", label: "Shirt Sales Return" },
  // Income sub-categories
  { value: "compensation from cancellation", label: "Compensation from Cancellation" },
  { value: "compensation from product damage", label: "Compensation from Product Damage" },
  { value: "bank to cash", label: "Bank to Cash" },
];

// Maps raw DB category/subCategory values → human-readable labels
const CATEGORY_LABEL_MAP = {
  "dry cleaning":         "Dry Cleaning",
  "altration":            "Altration",
  "material":             "Material",
  "courier charges":      "Courier Charges",
  "maintenance expenses": "Repairs & Maintenance",
  "travel exp":           "Travel Exp",
  "fuel exp":             "Fuel Exp",
  "petty expenses":       "Office Expense",
  "telephone internet":   "Internet Expense",
  "utility bill":         "Electricity Charges",
  "waste management":     "Waste Management",
  "water charges":        "Water Charges",
  "salary":               "Salary / Salary Advance",
  "printing stationary":  "Printing & Stationary",
  "staff welfare":        "Staff Welfare",
  "staff reimbursement":  "Staff Accommodation",
  "rent":                 "Rent",
  "asset purchase":       "Asset Purchase",
  "incentive":            "Incentive",
  "spot incentive":       "Incentive",
  "other expenses":       "Refund",
  "bulk amount transfer": "Cash to Bank",
  "write off":            "Write Off",
  "promotion_services":   "Promotion / Services",
  "shoe sales return":    "Shoe Sales Return",
  "shirt sales return":   "Shirt Sales Return",
};
const getCatLabel = (val) => CATEGORY_LABEL_MAP[(val || "").toLowerCase().trim()] || val;

const toTitle = (s) => String(s || "").replace(/\b\w/g, (c) => c.toUpperCase());

// Multi-select helpers: checkbox options + compact "N selected" display
const CheckboxOption = (props) => (
  <selectComponents.Option {...props}>
    <div className="flex items-center gap-2">
      <input type="checkbox" checked={props.isSelected} readOnly className="accent-[#F2572B] shrink-0" />
      <span className="truncate">{props.label}</span>
    </div>
  </selectComponents.Option>
);

const CompactValueContainer = ({ children, ...props }) => {
  const selected = props.getValue();
  const [values, input] = Array.isArray(children) ? children : [children, null];
  return (
    <selectComponents.ValueContainer {...props}>
      {selected.length > 1 ? (
        <span className="truncate text-[13px] text-[#212121]">
          {selected.some((o) => o.value === "all") ? "All" : `${selected.length} selected`}
        </span>
      ) : values}
      {input}
    </selectComponents.ValueContainer>
  );
};

const ALL_OPTION = { value: "all", label: "All" };

// Normalises react-select multi onChange so "All" is exclusive:
// picking "All" clears the rest, picking anything else drops "All".
const handleMultiChange = (setter) => (opts, meta) => {
  const list = opts || [];
  if (meta?.option?.value === "all") return setter([]);
  setter(list.filter((o) => o.value !== "all"));
};

import { fetchActiveStores, getActiveStores } from "../utils/storeService.js";

import { appSelectStyles } from "../components/AppSelect.jsx";
const allStoresCsvHeaders = [
  { label: "Store", key: "store" },
  { label: "LocCode", key: "locCode" },
  { label: "Cash", key: "cash" },
  { label: "Razorpay", key: "rbl" }, // ✅ Added RBL to all stores CSV headers
  { label: "Card/Bank", key: "bank" },
  { label: "UPI", key: "upi" },
  { label: "Total Amount", key: "amount" },
];

const multiBranchCsvHeaders = [
  { label: "Date", key: "date" },
  { label: "Time", key: "time" },
  { label: "Invoice No", key: "invoiceNo" },
  { label: "Customer Name", key: "customerName" },
  { label: "Quantity", key: "quantity" },
  { label: "Category", key: "Category" },
  { label: "Sub Category", key: "SubCategory" },
  { label: "Balance Payable", key: "SubCategory1" },
  { label: "Amount", key: "amount" },
  { label: "Total Transaction", key: "totalTransaction" },
  { label: "security", key: "securityAmount" },
  { label: "Balance Payable", key: "Balance" },
  { label: "Remark", key: "remark" },
  { label: "Discount", key: "discountAmount" },
  { label: "Bill Value", key: "billValue" },
  { label: "Cash", key: "cash" },
  { label: "Razorpay", key: "rbl" },
  { label: "Card/Bank", key: "bank" },
  { label: "UPI", key: "upi" },
  { label: "Attachment", key: "attachment" },
  { label: "Branch", key: "branch" },
];

const Datewisedaybook = () => {
  const todayStr = new Date().toISOString().split('T')[0];
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [apiUrl5, setApiUrl5] = useState("");
  const [preOpen, setPreOpen] = useState([])

  const currentusers = JSON.parse(localStorage.getItem("rootfinuser")) || {};
  const [allLocations, setAllLocations] = useState(() => getActiveStores());

  useEffect(() => {
    fetchActiveStores().then(stores => {
      if (stores && stores.length > 0) setAllLocations(stores);
    });

    const handleStoresUpdated = (e) => {
      if (e.detail && Array.isArray(e.detail)) {
        setAllLocations(e.detail);
      }
    };
    window.addEventListener("rootfin-stores-updated", handleStoresUpdated);
    return () => window.removeEventListener("rootfin-stores-updated", handleStoresUpdated);
  }, []);

  const userRole = (currentusers.role || "").toLowerCase();
  const showAction = userRole === "super_admin" || userRole === "admin" || (currentusers.power || "").toLowerCase() === "admin";
  const isClusterManager = userRole === "cluster_manager" || userRole === "cluster_admin";
  const clusterAllowedLocCodes = currentusers.allowedLocCodes || [];

  // For cluster managers, filter allLocations to only their allowed stores
  const visibleLocations = isClusterManager
    ? allLocations.filter(s => clusterAllowedLocCodes.includes(s.locCode))
    : allLocations;

  const [selectedStore, setSelectedStore] = useState("current");
  const [selectedStores, setSelectedStores] = useState([]); // stores selected for multi-branch view
  // "store:<locCode>" picks a specific store; otherwise the logged-in user's store
  const activeLocCode = selectedStore.startsWith("store:") ? selectedStore.slice(6) : currentusers.locCode;
  const canPickStores = (currentusers.power || "").toLowerCase() === "admin" || isClusterManager;
  const storeNameFor = (code) => allLocations.find((l) => String(l.locCode) === String(code))?.locName || "";
  const currentStoreLabel = `Current Store (${storeNameFor(currentusers.locCode) ? `${storeNameFor(currentusers.locCode)} - ` : ""}${currentusers.locCode})`;
  const storeOptions = [
    { value: "current", label: currentStoreLabel },
    ...(canPickStores ? [{ value: "all", label: "All Stores (Totals)" }] : []),
    ...((currentusers.power || "").toLowerCase() === "admin" ? [{ value: "multi", label: "Multiple Branches" }] : []),
    ...(canPickStores
      ? visibleLocations
          .filter((l) => String(l.locCode) !== String(currentusers.locCode))
          .map((l) => ({ value: `store:${l.locCode}`, label: `${l.locName} (${l.locCode})` }))
      : []),
  ];
  const selectedStoreLabel =
    selectedStore === "current" ? currentStoreLabel
      : selectedStore === "all" ? "All Stores"
      : selectedStore === "multi" ? `Multiple Branches (${selectedStores.length})`
      : `${storeNameFor(activeLocCode)} (${activeLocCode})`;
  const [allStoresSummary, setAllStoresSummary] = useState([]);
  const [allStoresTotals, setAllStoresTotals] = useState({ cash: 0, rbl: 0, bank: 0, upi: 0, amount: 0 }); // ✅ Added rbl
  const [showStoreSelector, setShowStoreSelector] = useState(false);
  const [multiBranchData, setMultiBranchData] = useState([]); // merged transactions from all selected stores
  const [multiBranchFetching, setMultiBranchFetching] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  useEffect(() => {
    const handleSidebarChange = (e) => {
      if (e.detail && typeof e.detail.isOpen === "boolean") {
        setIsSidebarOpen(e.detail.isOpen);
      }
    };
    window.addEventListener("sidebar-changed", handleSidebarChange);
    return () => window.removeEventListener("sidebar-changed", handleSidebarChange);
  }, []);

  const handleFetch = async () => {
    setIsFetching(true);
    setPreOpen([]);

    const prev = new Date(new Date(fromDate));
    prev.setDate(prev.getDate() - 1);

    const prevDayStr = new Date(fromDate) < new Date("2025-01-01")
      ? "2025-01-01"
      : new Date(new Date(fromDate).setDate(new Date(fromDate).getDate() - 1)).toISOString().split("T")[0];

    const mongoU = `${baseUrl.baseUrl}user/Getpayment?LocCode=${activeLocCode}&DateFrom=${fromDate}&DateTo=${toDate}`;
    const openingU = `${baseUrl.baseUrl}user/getsaveCashBank?locCode=${activeLocCode}&date=${prevDayStr}`;

    setApiUrl5(openingU);
    GetCreateCashBank(openingU);

    // Helper to get store footer totals with RBL support and refund bank/UPI prevention
    async function getStoreFooterTotals(locCode, fromDate, toDate) {
      const prev = new Date(new Date(fromDate));
      prev.setDate(prev.getDate() - 1);
      const prevDayStr = new Date(fromDate) < new Date("2025-01-01")
        ? "2025-01-01"
        : new Date(new Date(fromDate).setDate(new Date(fromDate).getDate() - 1)).toISOString().split("T")[0];

      let openingCash = 0, openingRbl = 0; // ✅ Added openingRbl
      try {
        const openRes = await fetch(`${baseUrl.baseUrl}user/getsaveCashBank?locCode=${locCode}&date=${prevDayStr}`);
        const openData = await openRes.json();
        // ✅ CRITICAL FIX: Use 'cash' field (calculated closing cash) for opening balance, not 'Closecash' (physical cash)
        // The 'cash' field contains the previous day's total closing cash, which should be today's opening
        openingCash = Number(openData?.data?.cash ?? openData?.data?.Closecash ?? 0);
        openingRbl = Number(openData?.data?.rbl ?? 0); // ✅ Added RBL opening
      } catch {}

      const mongoU = `${baseUrl.baseUrl}user/Getpayment?LocCode=${locCode}&DateFrom=${fromDate}&DateTo=${toDate}`;

      let mongoData = {};
      try {
        const mongoRes = await fetch(mongoU);
        mongoData = await mongoRes.json();
      } catch {}

      const mongoList = excludeAdminOnlyTransactions(mongoData?.data || []).map(tx => {
        const cash = Number(tx.cash || 0);
        const rbl = Number(tx.rbl || tx.rblRazorPay || 0); // ✅ Added RBL mapping
        const bank = Number(tx.bank || 0);
        const upi = Number(tx.upi || 0);
        const isReturn = (tx.type || "").toLowerCase() === "return";
        const rawSubCat = tx.subCategory || tx.category || "";
        const subCatLabel = isReturn && rawSubCat && !rawSubCat.toLowerCase().endsWith("return")
          ? `${rawSubCat} Return`
          : rawSubCat;
        return {
          ...tx,
          date: tx.date?.split("T")[0] || "",
          time: getTxTime(tx),
          Category: tx.type,
          SubCategory: subCatLabel,
          SubCategory1: tx.subCategory1 || tx.SubCategory1 || "",
          customerName: tx.customerName || "",
          remark: (() => { const r = tx.remark || tx.remarks || ""; return (r === "Thanks for your business." || r === "Thanks for your business") ? "" : r; })(),
          billValue: Number(tx.billValue || tx.subTotal || tx.invoiceAmount || Math.abs(Number(tx.amount) || 0)),
          cash: Number(tx.cash),
          rbl: rbl, // ✅ Added RBL
          bank: Number(tx.bank),
          upi: Number(tx.upi),
          amount: Number(tx.totalTransaction ?? tx.amount ?? (Number(tx.cash) + rbl + Number(tx.bank) + Number(tx.upi))),
          totalTransaction: Number(tx.totalTransaction ?? tx.amount ?? (Number(tx.cash) + rbl + Number(tx.bank) + Number(tx.upi))),
          source: "mongo"
        };
      });

      const allTransactions = [...mongoList];
      const deduped = Array.from(
        new Map(
          allTransactions.map((tx) => {
            const dateKey = new Date(tx.date).toISOString().split("T")[0];
            // Use _id as primary key if available (for mongo transactions), otherwise use invoiceNo + category + date + source
            const key = tx._id 
              ? tx._id 
              : `${tx.invoiceNo || tx.locCode}-${dateKey}-${tx.Category || tx.type || ""}-${tx.source || ""}`;
            return [key, tx];
          })
        ).values()
      );

      let cash = openingCash, rbl = openingRbl, bank = 0, upi = 0; // ✅ Added rbl
      deduped.forEach(r => {
        cash += isNaN(+r.cash) ? 0 : +r.cash;
        rbl += isNaN(+r.rbl) ? 0 : +r.rbl; // ✅ Added RBL calculation
        bank += isNaN(+r.bank) ? 0 : +r.bank;
        upi += isNaN(+r.upi) ? 0 : +r.upi;
      });
      return { cash, rbl, bank, upi, amount: cash + rbl + bank + upi }; // ✅ Added rbl
    }

    if (selectedStore === "all") {
      const results = await Promise.all(
        visibleLocations.map(async ({ locCode, locName }) => {
          const summary = await getStoreFooterTotals(locCode, fromDate, toDate);
          return { store: locName, locCode, ...summary };
        })
      );
      const totals = results.reduce(
        (acc, s) => ({
          cash: acc.cash + s.cash,
          rbl: acc.rbl + s.rbl,
          bank: acc.bank + s.bank,
          upi: acc.upi + s.upi,
          amount: acc.amount + s.amount,
        }),
        { cash: 0, rbl: 0, bank: 0, upi: 0, amount: 0 }
      );
      setAllStoresSummary(results);
      setAllStoresTotals(totals);
      setIsFetching(false);
      return;
    }

    if (selectedStore === "multi") {
      setMultiBranchFetching(true);
      const storesToFetch = visibleLocations.filter(loc => selectedStores.includes(loc.locCode));
      const allResults = await Promise.all(
        storesToFetch.map(async ({ locCode, locName }) => {
          const mU = `${baseUrl.baseUrl}user/Getpayment?LocCode=${locCode}&DateFrom=${fromDate}&DateTo=${toDate}`;

          let mongoData = {};
          try {
            const mRes = await fetch(mU);
            mongoData = await mRes.json();
          } catch {}

          const mList = excludeAdminOnlyTransactions(mongoData?.data || []).map(tx => {
            const cash = Number(tx.cash || 0);
            const rbl = Number(tx.rbl || tx.rblRazorPay || 0);
            const bank = Number(tx.bank || 0);
            const upi = Number(tx.upi || 0);
            const total = cash + rbl + bank + upi;
            const isReturn = (tx.type || "").toLowerCase() === "return";
            const rawSubCat = tx.subCategory || tx.category || "";
            const subCatLabel = isReturn && rawSubCat && !rawSubCat.toLowerCase().endsWith("return")
              ? `${rawSubCat} Return`
              : rawSubCat;
            return {
              ...tx,
              date: tx.date?.split("T")[0] || "",
              time: getTxTime(tx),
              Category: tx.type,
              SubCategory: subCatLabel,
              SubCategory1: tx.subCategory1 || tx.SubCategory1 || "",
              customerName: tx.customerName || "",
              remark: (() => { const r = tx.remark || tx.remarks || ""; return (r === "Thanks for your business." || r === "Thanks for your business") ? "" : r; })(),
              discountAmount: Number(tx.discountAmount || 0),
              billValue: Number(tx.billValue || tx.subTotal || tx.invoiceAmount || Math.abs(Number(tx.amount) || 0)),
              cash, rbl, bank, upi,
              amount: total,
              totalTransaction: total,
              source: "mongo",
              branch: locName,
            };
          });

          const allTransactionsMulti = [...mList];
          const dedupedMulti = Array.from(
            new Map(
              allTransactionsMulti.map((tx) => {
                const dateKey = new Date(tx.date).toISOString().split("T")[0];
                const key = tx._id
                  ? `${tx._id}-${locCode}`
                  : `${tx.invoiceNo || tx.locCode}-${dateKey}-${tx.Category || tx.type || ""}-${tx.source || ""}-${locCode}`;
                return [key, tx];
              })
            ).values()
          );

          return dedupedMulti;
        })
      );

      const merged = allResults.flat();
      setMultiBranchData(merged);
      setMultiBranchFetching(false);
      setIsFetching(false);
      return;
    }

    try {
      const mongoRes = await fetch(mongoU);
      if (!mongoRes.ok) {
        const errorText = await mongoRes.text();
        throw new Error(`mongoRes failed: ${mongoRes.status} ${errorText}`);
      }
      const mongoData = await mongoRes.json();

      const mongoList = excludeAdminOnlyTransactions(mongoData?.data || []).map(tx => {
        const cash = Number(tx.cash || 0);
        const rbl = Number(tx.rbl || tx.rblRazorPay || 0); // ✅ Added RBL mapping
        const bank = Number(tx.bank || 0);
        const upi = Number(tx.upi || 0);
        const total = cash + rbl + bank + upi; // ✅ Added rbl
        const isReturn = (tx.type || "").toLowerCase() === "return";
        const rawSubCat = tx.subCategory || tx.category || "";
        const subCatLabel = isReturn && rawSubCat && !rawSubCat.toLowerCase().endsWith("return")
          ? `${rawSubCat} Return`
          : rawSubCat;
        return {
          ...tx,
          date: tx.date?.split("T")[0] || "",
          time: getTxTime(tx),
          Category: tx.type,
          SubCategory: subCatLabel,
          SubCategory1: tx.subCategory1 || tx.SubCategory1 || "",
          customerName: tx.customerName || "",
          remark: (() => { const r = tx.remark || tx.remarks || ""; return (r === "Thanks for your business." || r === "Thanks for your business") ? "" : r; })(),
          discountAmount: Number(tx.discountAmount || 0),
          billValue: Number(tx.billValue || tx.subTotal || tx.invoiceAmount || Math.abs(Number(tx.amount) || 0)),
          cash: Number(tx.cash),
          rbl: rbl, // ✅ Added RBL
          bank: Number(tx.bank),
          upi: Number(tx.upi),
          amount: total, // ✅ Added rbl
          totalTransaction: total, // ✅ Added rbl
          source: "mongo"
        };
      });

      const allTransactions = [...mongoList];
      
      const deduped = Array.from(
        new Map(
          allTransactions.map((tx) => {
            const dateKey = new Date(tx.date).toISOString().split("T")[0];
            const key = tx._id 
              ? tx._id 
              : `${tx.invoiceNo || tx.locCode}-${dateKey}-${tx.Category || tx.type || ""}-${tx.source || ""}`;
            return [key, tx];
          })
        ).values()
      );

      setMergedTransactions(deduped);
      setMongoTransactions(mongoList);
    } catch (err) {
      console.error("❌ Error fetching transactions", err);
      console.error('[handleFetch] Error details:', err && err.stack ? err.stack : err);
    } finally {
      setIsFetching(false);
    }
  };

  const GetCreateCashBank = async (api) => {
    try {
      const response = await fetch(api, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        if (response.status === 404) {
          setPreOpen({});
          return;
        }
        throw new Error(`HTTP error ${response.status}`);
      }

      const data = await response.json();
      setPreOpen(data?.data || {});
    } catch (error) {
      console.error("Error fetching cash/bank opening data:", error);
    }
  };

  useEffect(() => {
  }, [])
  const printRef = useRef(null);
  const formContainerRef = useRef(null);

  useEffect(() => {
    const skipBack = () => setTimeout(() => window.history.forward(), 0);
    window.addEventListener("afterprint", skipBack);
    return () => window.removeEventListener("afterprint", skipBack);
  }, []);

  const handlePrint = () => {
    if (!printRef.current) return;

    // Work on a clone so the live page is untouched
    const clone = printRef.current.cloneNode(true);

    // Drop UI-only parts: Action column, loading skeleton, form inputs
    clone.querySelectorAll(".print-hide, .shimmer, button").forEach((el) => el.remove());
    clone.querySelectorAll("input").forEach((el) => {
      el.replaceWith(document.createTextNode(el.value ?? ""));
    });
    // Attachment links -> plain text (icons/links are meaningless on paper)
    clone.querySelectorAll("a").forEach((a) => a.replaceWith(document.createTextNode("Yes")));
    // Remove scroll containers / sticky headers / fixed widths so every row prints
    clone.querySelectorAll("[style]").forEach((el) => {
      el.style.maxHeight = "";
      el.style.overflow = "";
      el.style.overflowX = "";
      el.style.overflowY = "";
      el.style.position = "";
      el.style.minWidth = "";
      el.style.top = "";
      el.style.bottom = "";
    });

    const escapeHtml = (v) =>
      String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const fmtDate = (d) => (d ? d.split("-").reverse().join("-") : "");
    const dateRange = fromDate === toDate ? fmtDate(fromDate) : `${fmtDate(fromDate)} to ${fmtDate(toDate)}`;
    const printedAt = new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

    const w = window.open("", "_blank", "width=1100,height=700");
    if (!w) {
      alert("Please allow pop-ups to print the report.");
      return;
    }

    w.document.write(`<!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Financial Summary - ${escapeHtml(dateRange)}</title>
        <style>
          @page { size: A4 landscape; margin: 8mm; }
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; font-size: 9px;
                 -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .report-head { display: flex; justify-content: space-between; align-items: flex-end;
                         border-bottom: 2px solid #111; padding-bottom: 6px; margin-bottom: 8px; }
          .report-head h1 { font-size: 15px; margin: 0 0 4px; }
          .meta { font-size: 9.5px; line-height: 1.5; }
          .meta b { display: inline-block; min-width: 78px; }
          .right { text-align: right; }
          table { width: 100%; border-collapse: collapse; table-layout: auto; }
          thead { display: table-header-group; }
          tfoot { display: table-row-group; }
          tr { page-break-inside: avoid; break-inside: avoid; }
          th, td { border: 1px solid #555; padding: 3px 4px; vertical-align: top;
                   white-space: normal; word-break: break-word; text-align: left; }
          th { background: #1e1e1e; color: #fff; font-size: 8.5px; text-transform: uppercase; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .whitespace-nowrap { white-space: nowrap; }
          .tx-time { font-size: 8px; color: #555; }
          .print-opening td, tfoot td { background: #e5e5e5; font-weight: bold; }
          .uppercase { text-transform: uppercase; }
          .font-bold, .font-semibold { font-weight: bold; }
          svg { display: none; }
        </style>
      </head>
      <body>
        <div class="report-head">
          <div>
            <h1>Financial Summary Report</h1>
            <div class="meta">
              <div><b>Store:</b> ${escapeHtml(selectedStoreLabel)}</div>
              <div><b>Date:</b> ${escapeHtml(dateRange)}</div>
            </div>
          </div>
          <div class="meta right">
            <div><b>Category:</b> ${escapeHtml(categoryFilterLabel)}</div>
            <div><b>Sub Category:</b> ${escapeHtml(subCategoryFilterLabel)}</div>
            <div><b>Printed:</b> ${escapeHtml(printedAt)}</div>
          </div>
        </div>
        ${clone.innerHTML}
      </body>
    </html>`);
    w.document.close();
    w.focus();
    // Give the new window a moment to lay out before opening the print dialog
    setTimeout(() => {
      w.print();
      w.onafterprint = () => w.close();
    }, 300);
  };

  const [mongoTransactions, setMongoTransactions] = useState([]);
  const [mergedTransactions, setMergedTransactions] = useState([]);

  // Multi-select filters — an empty array means "All"
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedSubCategories, setSelectedSubCategories] = useState([]);

  const lc = (v) => String(v ?? "").toLowerCase().trim();
  const categorySet = new Set(selectedCategories.map((o) => lc(o.value)));
  const subCategorySet = new Set(selectedSubCategories.map((o) => lc(o.value)));

  const matchesFilters = (t) => {
    const cats = [t.Category, t.type, t.category].map(lc).filter(Boolean);
    const subs = [t.SubCategory, t.subCategory, t.SubCategory1, t.subCategory1, t.category, t.type]
      .map(lc)
      .filter(Boolean);
    const catOk = categorySet.size === 0 || cats.some((c) => categorySet.has(c));
    const subOk = subCategorySet.size === 0 || subs.some((c) => subCategorySet.has(c));
    return catOk && subOk;
  };

  // Option lists: the known categories plus any extra values present in the fetched data,
  // so every category / sub-category that actually exists can be selected.
  const sourceRows = selectedStore === "multi" ? multiBranchData : mergedTransactions;
  const buildOptions = (base, values) => {
    const seen = new Set(base.map((o) => lc(o.value)));
    const extra = [];
    values.forEach((v) => {
      const key = lc(v);
      if (!key || seen.has(key)) return;
      seen.add(key);
      extra.push({ value: v, label: toTitle(getCatLabel(v)) });
    });
    extra.sort((a, b) => a.label.localeCompare(b.label));
    return [ALL_OPTION, ...base, ...extra];
  };
  const categoryOptions = buildOptions(
    categories.filter((o) => o.value !== "all"),
    sourceRows.map((t) => t.Category || t.type)
  );
  const subCategoryOptions = buildOptions(
    subCategories.filter((o) => o.value !== "all"),
    sourceRows.flatMap((t) => [t.SubCategory, t.SubCategory1])
  );
  const categoryFilterLabel = selectedCategories.length ? selectedCategories.map((o) => o.label).join(", ") : "All";
  const subCategoryFilterLabel = selectedSubCategories.length ? selectedSubCategories.map((o) => o.label).join(", ") : "All";

  const toNumber = (v) => (isNaN(+v) ? 0 : +v);

  const displayedRows = mergedTransactions.filter(matchesFilters);
  const displayedMultiRows = multiBranchData.filter(matchesFilters);

  // ✅ CRITICAL FIX: Use 'cash' field (calculated closing cash) for opening balance, not 'Closecash' (physical cash)
  // The 'cash' field contains the previous day's total closing cash, which should be today's opening
  const openingCash = toNumber(
    preOpen?.cash ?? preOpen?.Closecash ??  // Calculated closing cash from previous day (fallback to physical for backward compatibility)
    0
  );

  const openingRbl = toNumber(preOpen?.rbl ?? 0); // ✅ Added opening RBL

  // ✅ Updated totals calculation with RBL
  const totals = displayedRows.reduce(
    (acc, r) => ({
      cash: acc.cash + toNumber(r.cash),
      rbl: acc.rbl + toNumber(r.rbl), // ✅ Added RBL calculation
      bank: acc.bank + toNumber(r.bank),
      upi: acc.upi + toNumber(r.upi),
    }),
    { cash: openingCash, rbl: openingRbl, bank: 0, upi: 0 } // ✅ Added rbl with opening
  );

  const totalCash = totals.cash;
  const totalRblAmount = totals.rbl; // ✅ Added RBL total
  const totalBankAmount = totals.bank;
  const totalUpiAmount = totals.upi;

  const num = (v) => {
    if (v === null || v === undefined) return 0;
    const cleaned = String(v).replace(/[^0-9.-]/g, "");
    const n = parseFloat(cleaned);
    return isNaN(n) ? 0 : n;
  };

  // ✅ Updated export data with RBL
  const exportData = [
    {
      date: "OPENING BALANCE",
      invoiceNo: "",
      customerName: "",
      quantity: "",
      Category: "",
      SubCategory: "",
      SubCategory1: "",
      amount: openingCash + openingRbl,
      totalTransaction: openingCash + openingRbl,
      securityAmount: "",
      Balance: "",
      remark: "",
      billValue: "",
      cash: openingCash,
      rbl: openingRbl, // ✅ Added RBL to export
      bank: 0,
      upi: 0,
      attachment: "",
    },

    ...displayedRows
      .map((t) => {
        const isReturn = t.Category === "Return";
        const isCancel = t.Category === "Cancel";
        const isRent = t.Category === "RentOut";

        let cash = num(t.cash);
        let rbl = num(t.rbl); // ✅ Added RBL to export mapping
        let bank = num(t.bank);
        let upi = num(t.upi);

        if (isReturn || isCancel) {
          cash = -Math.abs(cash);
          rbl = -Math.abs(rbl); // ✅ Added RBL negative handling
          bank = -Math.abs(bank);
          upi = -Math.abs(upi);
        }

        const securityAmount = num(t.securityAmount);
        const balance = num(t.Balance);
        const amount = isRent ? securityAmount + balance
          : cash + rbl + bank + upi; // ✅ Added rbl

        return {
          date: t.date,
          time: t.time || "",
          invoiceNo: t.invoiceNo || t.locCode || "",
          customerName: t.customerName || "",
          quantity: t.quantity || 1,
          Category: t.Category || t.type || "",
          SubCategory: getCatLabel(t.SubCategory || t.category || ""),
          SubCategory1: t.SubCategory1 || t.subCategory1 || "",
          amount,
          totalTransaction: t.totalTransaction ?? amount,
          securityAmount: isRent ? securityAmount : "",
          Balance: isRent ? balance : "",
          remark: t.remark || "",
          discountAmount: num(t.discountAmount || 0),
          billValue: num(t.billValue || t.invoiceAmount || t.amount || amount),
          cash,
          rbl, // ✅ Added RBL to export
          bank,
          upi,
          attachment: t.hasAttachment ? "Yes" : "No",
        };
      }),
  ];

  const [editingIndex, setEditingIndex] = useState(null);
  const [editedTransaction, setEditedTransaction] = useState({});
  const [isSyncing, setIsSyncing] = useState(false);
  const [isFetching, setIsFetching] = useState(false);

  const handleEditClick = async (transaction, index) => {
    setIsSyncing(true);

    if (!transaction._id) {
      const patchedTransaction = {
        ...transaction,
        customerName: transaction.customerName || "",
        locCode: transaction.locCode || currentusers.locCode,
        type: transaction.Category || transaction.type || 'income',
        category: transaction.SubCategory || transaction.category || 'General',
        paymentMethod: 'cash',
        date: transaction.date || new Date().toISOString().split('T')[0],
        cash: transaction.cash || 0,
        rbl: transaction.rbl || 0, // ✅ Added RBL to sync
        bank: transaction.bank || 0,
        upi: transaction.upi || 0,
      };

      try {
        const response = await fetch(`${baseUrl.baseUrl}user/syncTransaction`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patchedTransaction),
        });

        const result = await response.json();

        if (!response.ok) {
          console.error("❌ Sync failed:", result);
          alert("❌ Failed to sync transaction.\n" + (result?.error || 'Unknown error'));
          setIsSyncing(false);
          return;
        }

        transaction._id = result.data._id;
      } catch (err) {
        alert("❌ Sync error: " + err.message);
        setIsSyncing(false);
        return;
      }
    }

    setEditedTransaction({
      _id: transaction._id,
      cash: transaction.cash || 0,
      rbl: transaction.rbl || 0, // ✅ Added RBL to edit
      bank: transaction.bank || 0,
      upi: transaction.upi || 0,
      securityAmount: transaction.securityAmount || 0,
      Balance: transaction.Balance || 0,
      date: transaction.date || "",
      customerName: transaction.customerName || "",
      invoiceNo: transaction.invoiceNo || transaction.locCode || "",
      Category: transaction.Category || transaction.type || "",
      SubCategory: transaction.SubCategory || transaction.category || "",
      SubCategory1: transaction.SubCategory1 || transaction.subCategory1 || "",
      remark: transaction.remark || "",
      billValue: transaction.billValue || 0,
      totalTransaction:
        (transaction.Category === "RentOut")
          ? (Number(transaction.securityAmount || 0) +
            Number(transaction.Balance || 0))
          : (Number(transaction.totalTransaction) ||
            Number(transaction.amount) ||
            (Number(transaction.cash || 0) +
              Number(transaction.rbl || 0) + // ✅ Added rbl
              Number(transaction.bank || 0) +
              Number(transaction.upi || 0))),
      amount:
        (transaction.Category === "RentOut")
          ? (Number(transaction.securityAmount || 0) +
            Number(transaction.Balance || 0))
          : (transaction.amount || 0)
    });

    setEditingIndex(index);
    setIsSyncing(false);
  };

  const handleInputChange = (field, raw) => {
    if (raw === '' || raw === '-') {
      setEditedTransaction(prev => ({ ...prev, [field]: raw }));
      return;
    }

    const numericValue = Number(raw);
    if (isNaN(numericValue)) return;

    setEditedTransaction(prev => {
      const cash = field === 'cash' ? numericValue : Number(prev.cash) || 0;
      const rbl = field === 'rbl' ? numericValue : Number(prev.rbl) || 0; // ✅ Added RBL handling
      const bank = field === 'bank' ? numericValue : Number(prev.bank) || 0;
      const upi = field === 'upi' ? numericValue : Number(prev.upi) || 0;

      const security = field === 'securityAmount'
        ? numericValue
        : Number(prev.securityAmount) || 0;

      const balance = field === 'Balance'
        ? numericValue
        : Number(prev.Balance) || 0;

      const isRentOut = (prev.Category || '').toLowerCase() === 'rentout';
      const splitTotal = security + balance;
      const payTotal = cash + rbl + bank + upi; // ✅ Added rbl

      return {
        ...prev,
        [field]: numericValue,
        cash, rbl, bank, upi, // ✅ Added rbl
        securityAmount: security,
        Balance: balance,
        amount: isRentOut ? splitTotal : payTotal,
        totalTransaction: isRentOut ? splitTotal : payTotal,
      };
    });
  };

  const handleSave = async () => {
    const {
      _id,
      cash, rbl, bank, upi, // ✅ Added rbl
      date,
      invoiceNo = "",
      invoice = "",
      customerName,
      securityAmount,
      Balance,
      paymentMethod,
    } = editedTransaction;

    if (!_id) {
      alert("❌ Cannot update: missing transaction ID.");
      return;
    }

    try {
      const numSec = Number(securityAmount) || 0;
      const numBal = Number(Balance) || 0;

      let adjCash = Number(cash) || 0;
      let adjRbl = Number(rbl) || 0; // ✅ Added RBL adjustment
      let adjBank = Number(bank) || 0;
      let adjUpi = Number(upi) || 0;

      const negRow = ["return", "cancel"].includes(
        (editedTransaction.Category || "").toLowerCase()
      );
      if (negRow) {
        adjCash = -Math.abs(adjCash);
        adjRbl = -Math.abs(adjRbl); // ✅ Added RBL negative handling
        adjBank = -Math.abs(adjBank);
        adjUpi = -Math.abs(adjUpi);
      }

      const isRentOut = editedTransaction.Category === "RentOut";
      const originalBillValue = editedTransaction.billValue;
      const computedTotal = isRentOut
        ? numSec + numBal
        : adjCash + adjRbl + adjBank + adjUpi; // ✅ Added rbl

      const paySum = adjCash + adjRbl + adjBank + adjUpi; // ✅ Added rbl
      if (!isRentOut && paySum !== computedTotal) {
        if (adjCash !== 0) { adjCash = computedTotal; adjRbl = adjBank = adjUpi = 0; }
        else if (adjRbl !== 0) { adjRbl = computedTotal; adjCash = adjBank = adjUpi = 0; } // ✅ Added RBL priority
        else if (adjBank !== 0) { adjBank = computedTotal; adjCash = adjRbl = adjUpi = 0; }
        else { adjUpi = computedTotal; adjCash = adjRbl = adjBank = 0; }
      }

      const payload = {
        cash: adjCash,
        rbl: adjRbl, // ✅ Added RBL to payload
        bank: adjBank,
        upi: adjUpi,
        date,
        invoiceNo: invoiceNo || invoice,
        customerName: customerName || "",
        paymentMethod,
        securityAmount: numSec,
        Balance: numBal,
        billValue: originalBillValue,
        amount: computedTotal,
        totalTransaction: computedTotal,
        type: editedTransaction.Category || "RentOut",
        category: editedTransaction.SubCategory || "Security",
        subCategory1: editedTransaction.SubCategory1 || "Balance Payable",
      };

      const res = await fetch(`${baseUrl.baseUrl}user/editTransaction/${_id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok) {
        alert("❌ Update failed: " + (json?.message || "Unknown error"));
        return;
      }
      alert("✅ Transaction updated.");

      const updatedRow = {
        ...editedTransaction,
        cash: adjCash,
        rbl: adjRbl, // ✅ Added RBL to updated row
        bank: adjBank,
        upi: adjUpi,
        securityAmount: numSec,
        Balance: numBal,
        amount: computedTotal,
        totalTransaction: computedTotal,
        billValue: originalBillValue,
        date,
        invoiceNo: invoiceNo || invoice,
      };

      setMongoTransactions(prev =>
        prev.map(tx => (tx._id === _id && (tx.Category || tx.type) === editedTransaction.Category ? updatedRow : tx))
      );
      setMergedTransactions(prev =>
        prev.map(t => (t._id === _id && (t.Category || t.type) === editedTransaction.Category ? updatedRow : t))
      );
      setEditingIndex(null);
    } catch (err) {
      console.error("Update error:", err);
      alert("❌ Update failed: " + err.message);
    }
  };

  // Enter moves across edit/filter bars; S saves active row edit
  useKeyboardFormNav({
    containerRef: formContainerRef,
    onSave: () => {
      if (editingIndex !== null) {
        handleSave();
      }
    },
    enabled: true,
    autoFocusFirst: false,
  });

  return (
    <>
      <Helmet>
        <title> Financial Summary | RootFin</title>
      </Helmet>

      <div ref={formContainerRef} data-kb-form="true" className="bg-[#FFFFFF] min-h-screen">
        <Headers title={"Financial Summary Report"} />
        <div className={`transition-all duration-300 ${isSidebarOpen ? "ml-[240px]" : "ml-0"}`}>
          {/* Clean Page Title Header */}
          <div className="bg-white px-8 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-4 no-print">
            <h1 className="text-[18px] font-semibold text-[#212121]">Financial Summary Report</h1>
          </div>

          <div className="px-8 py-6 bg-[#FFFFFF]">
            <style>{`
              @keyframes fadeIn {
                from { opacity: 0; transform: translateY(-4px); }
                to   { opacity: 1; transform: translateY(0); }
              }
              @keyframes dropdownOpen {
                from { opacity: 0; transform: translateY(-6px) scale(0.98); }
                to   { opacity: 1; transform: translateY(0) scale(1); }
              }
              @keyframes shimmer {
                0%   { background-position: -400px 0; }
                100% { background-position: 400px 0; }
              }
              .shimmer {
                background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
                background-size: 400px 100%;
                animation: shimmer 1.4s infinite;
                border-radius: 6px;
              }
              .branch-select-btn {
                background-color: white !important;
                color: #374151 !important;
                border: 1px solid #cbd5e1 !important;
                box-shadow: none !important;
                transform: none !important;
              }
              .branch-select-btn:hover {
                background-color: #f8fafc !important;
                border-color: #94a3b8 !important;
                transform: none !important;
                box-shadow: none !important;
              }
            `}</style>

            {/* Filter Bar */}
            <div className="bg-white mb-5 no-print">
              <div className="flex flex-col gap-4">
                {/* Row 1: From Date + To Date (Left) | Category + Sub Category + Store (Middle/Right) */}
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="flex flex-wrap items-end gap-3">
                    {/* From Date */}
                    <div className="rf-form-field !mb-0">
                      <label className="rf-field-label !text-[#6A6A6A]">From Date</label>
                      <input
                        type="date"
                        id="fromDate"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        max="2099-12-31"
                        min="2000-01-01"
                        className="rf-input !w-[160px]"
                      />
                    </div>

                    {/* To Date */}
                    <div className="rf-form-field !mb-0">
                      <label className="rf-field-label !text-[#6A6A6A]">To Date</label>
                      <input
                        type="date"
                        id="toDate"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        max="2099-12-31"
                        min="2000-01-01"
                        className="rf-input !w-[160px]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end gap-3">
                    {/* Category */}
                    <div className="rf-form-field !mb-0 w-[180px]">
                      <label className="rf-field-label !text-[#6A6A6A]">Category</label>
                      <Select
                        classNamePrefix="rf-select"
                        isMulti
                        closeMenuOnSelect={false}
                        hideSelectedOptions={false}
                        isClearable={false}
                        options={categoryOptions}
                        value={selectedCategories.length ? selectedCategories : [ALL_OPTION]}
                        onChange={handleMultiChange(setSelectedCategories)}
                        components={{ Option: CheckboxOption, ValueContainer: CompactValueContainer, MultiValueRemove: () => null }}
                        menuPortalTarget={document.body}
                        styles={appSelectStyles}
                      />
                    </div>

                    {/* Sub Category */}
                    <div className="rf-form-field !mb-0 w-[180px]">
                      <label className="rf-field-label !text-[#6A6A6A]">Sub Category</label>
                      <Select
                        classNamePrefix="rf-select"
                        isMulti
                        closeMenuOnSelect={false}
                        hideSelectedOptions={false}
                        isClearable={false}
                        options={subCategoryOptions}
                        value={selectedSubCategories.length ? selectedSubCategories : [ALL_OPTION]}
                        onChange={handleMultiChange(setSelectedSubCategories)}
                        components={{ Option: CheckboxOption, ValueContainer: CompactValueContainer, MultiValueRemove: () => null }}
                        menuPortalTarget={document.body}
                        styles={appSelectStyles}
                      />
                    </div>

                    {/* Store */}
                    <div className="rf-form-field !mb-0 w-[240px]">
                      <label className="rf-field-label !text-[#6A6A6A]">Store</label>
                      <Select
                        classNamePrefix="rf-select"
                        options={storeOptions}
                        value={storeOptions.find(o => o.value === selectedStore) || storeOptions[0]}
                        onChange={(opt) => {
                          setSelectedStore(opt ? opt.value : "current");
                          // clear previous store's rows so they aren't mistaken for the new store
                          setMergedTransactions([]);
                          setMongoTransactions([]);
                          setPreOpen([]);
                          setEditingIndex(null);
                        }}
                        isSearchable
                        menuPortalTarget={document.body}
                        styles={appSelectStyles}
                      />
                    </div>
                  </div>
                </div>

                {/* Row 2: Fetch Data (Left) + Export CSV & Print PDF */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleFetch}
                      disabled={isFetching}
                      className={
                        isFetching
                          ? "rf-btn-disabled h-[40px] !px-6"
                          : "rf-btn-primary h-[40px] !px-6 cursor-pointer"
                      }
                    >
                      {isFetching ? (
                        <>
                          <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                          </svg>
                          <span>Fetching...</span>
                        </>
                      ) : 'Fetch Data'}
                    </button>

                    {/* Select Branches dropdown button */}
                    {selectedStore === "multi" && (
                      <button
                        type="button"
                        onClick={() => setShowStoreSelector(prev => !prev)}
                        className="rf-btn-secondary h-[40px] cursor-pointer"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-4 h-4 text-[#6A6A6A] shrink-0"><path d="M3 6h18M7 12h10M11 18h2"/></svg>
                        <span>
                          {selectedStores.length === 0 ? "Select Branches" : `${selectedStores.length} Branch${selectedStores.length > 1 ? "es" : ""}`}
                        </span>
                        {selectedStores.length > 0 && (
                          <span className="inline-flex items-center justify-center h-5 px-1.5 rounded-full bg-[#F2572B] text-white text-[10px] font-bold">
                            {selectedStores.length}
                          </span>
                        )}
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`w-3.5 h-3.5 text-[#6A6A6A] transition-transform shrink-0 ${showStoreSelector ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6"/></svg>
                      </button>
                    )}
                  </div>

                  {/* Export CSV & Print PDF */}
                  <div className="flex items-center gap-3">
                    <CSVLink
                      data={selectedStore === "all" ? allStoresSummary : selectedStore === "multi" ? displayedMultiRows.map(t => ({ ...t, SubCategory: getCatLabel(t.SubCategory), attachment: t.hasAttachment ? "Yes" : "No" })) : exportData}
                      headers={selectedStore === "all" ? allStoresCsvHeaders : selectedStore === "multi" ? multiBranchCsvHeaders : headers}
                      filename={`${fromDate} to ${toDate} report.csv`}
                    >
                      <button
                        type="button"
                        className="rf-btn-cancel h-[40px] !px-5 cursor-pointer"
                      >
                        <span>Export CSV</span>
                        <FiDownload className="w-4 h-4 text-[#212121]" />
                      </button>
                    </CSVLink>
                    <button
                      type='button'
                      onClick={handlePrint}
                      className="rf-btn-cancel h-[40px] !px-5 cursor-pointer"
                    >
                      <span>Print PDF</span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-[#212121]"><path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><path d="M6 14h12v8H6z"/></svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div ref={printRef}>
              {/* Loading skeleton */}
              {isFetching && (
                <div className="bg-white shadow-sm rounded-none border border-gray-200 overflow-hidden p-4">
                  <div className="shimmer h-8 w-full mb-2 rounded-none" />
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="flex gap-2 mb-2">
                      <div className="shimmer h-6 rounded-none" style={{ width: '10%' }} />
                      <div className="shimmer h-6 rounded-none" style={{ width: '14%' }} />
                      <div className="shimmer h-6 rounded-none" style={{ width: '16%' }} />
                      <div className="shimmer h-6 rounded-none" style={{ width: '8%' }} />
                      <div className="shimmer h-6 rounded-none" style={{ width: '10%' }} />
                      <div className="shimmer h-6 rounded-none flex-1" />
                    </div>
                  ))}
                </div>
              )}

              {!isFetching && selectedStore === "all" ? (
                <div className="bg-white shadow-sm rounded-none border border-gray-200 overflow-hidden">
                  <div style={{ maxHeight: "500px", overflowY: "auto" }}>
                    <table className="w-full border-collapse min-w-full text-sm">
                      <thead style={{ position: "sticky", top: 0, zIndex: 2 }}>
                        <tr className="bg-[#1e1e1e] text-white text-xs uppercase tracking-wide">
                          <th className="px-3 py-3 text-left font-bold border-r border-[#333333] text-xs">Store</th>
                          <th className="px-3 py-3 text-left font-bold border-r border-[#333333] text-xs">LocCode</th>
                          <th className="px-3 py-3 text-right font-bold border-r border-[#333333] text-xs">Cash</th>
                          <th className="px-3 py-3 text-right font-bold border-r border-[#333333] text-xs">Razorpay</th>
                          <th className="px-3 py-3 text-right font-bold border-r border-[#333333] text-xs">Card/Bank</th>
                          <th className="px-3 py-3 text-right font-bold border-r border-[#333333] text-xs">UPI</th>
                          <th className="px-3 py-3 text-right font-bold border-r border-[#333333] text-xs">Total Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allStoresSummary.map((s, idx) => (
                          <tr key={s.locCode} className="border-b border-gray-100 hover:bg-gray-50/80 transition-colors">
                            <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs font-medium">{s.store}</td>
                            <td className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">{s.locCode}</td>
                            <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Number(s.cash).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                            <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Number(s.rbl).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                            <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Number(s.bank).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                            <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Number(s.upi).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                            <td className="px-3 py-2 text-right font-semibold text-gray-900 text-xs">{Number(s.amount).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-[#e2e8f0] font-bold border-t-2 border-gray-300">
                          <td className="px-3 py-2.5 text-gray-800 uppercase tracking-wide text-xs font-bold" colSpan={2}>Total</td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">{Number(allStoresTotals.cash).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">{Number(allStoresTotals.rbl).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">{Number(allStoresTotals.bank).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">{Number(allStoresTotals.upi).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">{Number(allStoresTotals.amount).toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              ) : !isFetching && selectedStore === "multi" ? (
                <div className="bg-white shadow-sm rounded-none border border-gray-200 overflow-hidden">
                  <div style={{ maxHeight: "600px", overflowY: "auto", overflowX: "auto" }}>
                    <table className="w-full border-collapse text-xs" style={{ minWidth: '1300px' }}>
                      <thead style={{ position: "sticky", top: 0, zIndex: 2 }}>
                        <tr className="bg-[#1e1e1e] text-white text-xs uppercase tracking-wide">
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Date</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Invoice No.</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Customer Name</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Qty</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Category</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Sub Category</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Remarks</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Amount</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Total Txn</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Discount</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Bill Value</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Cash</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Razorpay</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Card/Bank</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">UPI</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Attachment</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Branch</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedMultiRows
                          .map((t, index) => {
                            if (t.Category === "RentOut") {
                              return (
                                <React.Fragment key={`mb-frag-${t._id || t.invoiceNo || index}`}>
                                  <tr key={`mb-${index}-sec`} className="border-b border-gray-100 hover:bg-gray-50/80 transition-colors">
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs whitespace-nowrap">{t.date}{t.time && <div className="text-[10px] text-gray-500 tx-time">{t.time}</div>}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.invoiceNo || t.locCode}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.customerName || "-"}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.quantity}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.Category}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.SubCategory}</td>
                                    <td className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">{t.remark}</td>
                                    <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.securityAmount}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.totalTransaction}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.discountAmount || 0}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.billValue}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.cash}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.rbl ?? 0}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.bank}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.upi}</td>
                                    <td rowSpan="2" className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">
                                      {t.hasAttachment && t._id ? (
                                        <a href={`${baseUrl.baseUrl}user/transaction/${t._id}/attachment`} target="_blank" rel="noopener noreferrer" className="text-purple-600 hover:underline text-xs">View</a>
                                      ) : "-"}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs font-medium">{t.branch}</td>
                                  </tr>
                                  <tr key={`mb-${index}-bal`} className="border-b border-gray-100 hover:bg-gray-50/80 transition-colors">
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs whitespace-nowrap">{t.date}{t.time && <div className="text-[10px] text-gray-500 tx-time">{t.time}</div>}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.invoiceNo || t.locCode}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.customerName || "-"}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.SubCategory1}</td>
                                    <td className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">{t.remark}</td>
                                    <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.Balance}</td>
                                  </tr>
                                </React.Fragment>
                              );
                            }
                            return (
                              <tr key={`mb-${t.invoiceNo || t._id || t.locCode}-${index}`} className="border-b border-gray-100 hover:bg-gray-50/80 transition-colors">
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs whitespace-nowrap">{t.date}{t.time && <div className="text-[10px] text-gray-500 tx-time">{t.time}</div>}</td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.invoiceNo || t.locCode}</td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.customerName || "-"}</td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.quantity}</td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.Category || t.type}</td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">
                                  {[t.SubCategory].concat(t.Category === "RentOut" ? [t.SubCategory1 || t.subCategory1] : []).filter(Boolean).map(getCatLabel).join(" + ") || "-"}
                                </td>
                                <td className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">{t.remark}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Math.round(Number(t.amount)).toLocaleString()}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Math.round(Number(t.totalTransaction)).toLocaleString()}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Math.round(Number(t.discountAmount || 0)).toLocaleString()}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Math.round(Number(t.billValue)).toLocaleString()}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.cash}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.rbl ?? 0}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.bank}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{t.upi}</td>
                                <td className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">
                                  {t.hasAttachment && t._id ? (
                                    <a href={`${baseUrl.baseUrl}user/transaction/${t._id}/attachment`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-purple-600 hover:underline text-xs">
                                      <FiDownload size={14} />Download
                                    </a>
                                  ) : "-"}
                                </td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs font-medium">{t.branch}</td>
                              </tr>
                            );
                          })}
                        {multiBranchData.length === 0 && (
                          <tr>
                            <td colSpan={17} className="text-center py-8 text-gray-400 text-sm">
                              {selectedStores.length === 0 ? "Select branches above and click Fetch Data" : "No transactions found"}
                            </td>
                          </tr>
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-[#e2e8f0] font-bold border-t-2 border-gray-300" style={{ position: "sticky", bottom: 0, zIndex: 2 }}>
                          <td colSpan="10" className="px-3 py-2.5 text-left text-gray-800 text-xs font-bold uppercase tracking-wide">Total</td>
                          <td className="px-3 py-2.5"></td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">
                            {Math.round(displayedMultiRows.reduce((s, r) => s + (isNaN(+r.cash) ? 0 : +r.cash), 0)).toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">
                            {Math.round(displayedMultiRows.reduce((s, r) => s + (isNaN(+r.rbl) ? 0 : +r.rbl), 0)).toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">
                            {Math.round(displayedMultiRows.reduce((s, r) => s + (isNaN(+r.bank) ? 0 : +r.bank), 0)).toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">
                            {Math.round(displayedMultiRows.reduce((s, r) => s + (isNaN(+r.upi) ? 0 : +r.upi), 0)).toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5"></td>
                          <td className="px-3 py-2.5"></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              ) : (
                !isFetching && <div className="bg-white shadow-sm rounded-none border border-gray-200 overflow-hidden">
                  <div style={{ maxHeight: "600px", overflowY: "auto", overflowX: "auto" }}>
                    <table className="w-full border-collapse text-xs" style={{ minWidth: '1200px' }}>
                      <thead
                        style={{
                          position: "sticky",
                          top: 0,
                          zIndex: 2,
                        }}
                      >
                        <tr className="bg-[#1e1e1e] text-white text-xs uppercase tracking-wide font-bold">
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Date</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Invoice No.</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Customer Name</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Qty</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Category</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Sub Category</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Remarks</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Amount</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Total Txn</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Discount</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Bill Value</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Cash</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Razorpay</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">Card/Bank</th>
                          <th className="px-3 py-3 text-right font-bold whitespace-nowrap border-r border-[#333333] text-xs">UPI</th>
                          <th className="px-3 py-3 text-left font-bold whitespace-nowrap border-r border-[#333333] text-xs">Attachment</th>
                          {showAction && <th className="print-hide px-3 py-3 text-center font-bold whitespace-nowrap border-r border-[#333333] text-xs">Action</th>}
                        </tr>
                      </thead>

                      <tbody>
                        <tr className="print-opening bg-gray-100/70 font-bold text-gray-800 border-b border-gray-200">
                          <td colSpan="10" className="px-3 py-2.5 text-xs uppercase tracking-wide font-bold">
                            Opening Balance
                          </td>
                          <td className="px-3 py-2.5"></td>
                          <td className="px-3 py-2.5 text-right font-bold">{preOpen.cash || 0}</td>
                          <td className="px-3 py-2.5 text-right font-bold">{preOpen.rbl ?? 0}</td>
                          <td className="px-3 py-2.5 text-right font-bold">0</td>
                          <td className="px-3 py-2.5 text-right font-bold">0</td>
                          <td className="px-3 py-2.5"></td>
                          {showAction && <td className="print-hide px-3 py-2.5"></td>}
                        </tr>

                        {displayedRows
                          .map((transaction, index) => {
                            const isEditing = editingIndex === index;
                            const t = isEditing ? editedTransaction : transaction;

                            if (t.Category === "RentOut") {
                              return (
                                <React.Fragment key={`sb-frag-${t._id || t.invoiceNo || index}`}>
                                  <tr key={`${index}-sec`} className="border-b border-gray-100 hover:bg-gray-50/80 transition-colors">
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs whitespace-nowrap">{t.date}{t.time && <div className="text-[10px] text-gray-500 tx-time">{t.time}</div>}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.invoiceNo || t.locCode}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">
                                      {t.customerName || t.customer || t.name || "-"}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">
                                      {isEditing ? (
                                        <input
                                          type="number"
                                          value={editedTransaction.quantity}
                                          onChange={(e) =>
                                            handleInputChange("quantity", e.target.value)
                                          }
                                          className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                        />
                                      ) : (
                                        t.quantity
                                      )}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">
                                      {t.Category}
                                    </td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.SubCategory}</td>
                                    <td className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">{t.remark}</td>
                                    <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                      {isEditing ? (
                                        <input
                                          type="number"
                                          value={editedTransaction.securityAmount}
                                          onChange={(e) =>
                                            handleInputChange("securityAmount", e.target.value)
                                          }
                                          className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                        />
                                      ) : (
                                        t.securityAmount
                                      )}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                      {t.totalTransaction}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                      {t.discountAmount || 0}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                      {t.billValue}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                      {isEditing && editedTransaction._id ? (
                                        <input
                                          type="number"
                                          step="any"
                                          value={editedTransaction.cash}
                                          onChange={(e) =>
                                            handleInputChange("cash", e.target.value)
                                          }
                                          className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                        />
                                      ) : (
                                        t.cash
                                      )}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                      {isEditing && editedTransaction._id ? (
                                        <input
                                          type="number"
                                          value={editedTransaction.rbl}
                                          onChange={(e) =>
                                            handleInputChange("rbl", e.target.value)
                                          }
                                          className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                        />
                                      ) : (
                                        t.rbl ?? 0
                                      )}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                      {isEditing && editedTransaction._id ? (
                                        <input
                                          type="number"
                                          step="any"
                                          value={editedTransaction.bank}
                                          onChange={(e) =>
                                            handleInputChange("bank", e.target.value)
                                          }
                                          className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                        />
                                      ) : (
                                        t.bank
                                      )}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                      {isEditing && editedTransaction._id ? (
                                        <input
                                          type="number"
                                          step="any"
                                          value={editedTransaction.upi}
                                          onChange={(e) =>
                                            handleInputChange("upi", e.target.value)
                                          }
                                          className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                        />
                                      ) : (
                                        t.upi
                                      )}
                                    </td>
                                    <td rowSpan="2" className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">
                                      {t.hasAttachment && t._id ? (
                                        <a
                                          href={`${baseUrl.baseUrl}user/transaction/${t._id}/attachment`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-purple-600 hover:underline text-xs"
                                        >
                                          View
                                        </a>
                                      ) : (
                                        "-"
                                      )}
                                    </td>

                                    {showAction && (
                                      <td rowSpan="2" className="print-hide px-3 py-2 text-center border-r border-gray-100 text-xs">
                                        {isSyncing && editingIndex === index ? (
                                          <span className="text-gray-400 text-xs">Syncing…</span>
                                        ) : isEditing ? (
                                          <button
                                            onClick={handleSave}
                                            className="bg-emerald-600 text-white px-3 py-1 rounded-none text-xs font-medium hover:bg-emerald-700"
                                          >
                                            Save
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => handleEditClick(transaction, index)}
                                            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#212121] border-b border-[#212121] pb-0.5 hover:text-[#F2572B] hover:border-[#F2572B] transition-colors cursor-pointer bg-transparent"
                                          >
                                            <FiEdit2 size={12} />
                                            <span>Edit</span>
                                          </button>
                                        )}
                                      </td>
                                    )}
                                  </tr>

                                  <tr key={`${index}-bal`} className="border-b border-gray-100 hover:bg-gray-50/80 transition-colors">
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs whitespace-nowrap">{t.date}{t.time && <div className="text-[10px] text-gray-500 tx-time">{t.time}</div>}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.invoiceNo || t.locCode}</td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">
                                      {t.customerName || t.customer || t.name || "-"}
                                    </td>
                                    <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.SubCategory1}</td>
                                    <td className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">{t.remark}</td>
                                    <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                      {isEditing ? (
                                        <input
                                          type="number"
                                          value={editedTransaction.Balance}
                                          onChange={(e) =>
                                            handleInputChange("Balance", e.target.value)
                                          }
                                          className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                        />
                                      ) : (
                                        t.Balance
                                      )}
                                    </td>
                                  </tr>
                                </React.Fragment>
                              );
                            }

                            return (
                              <tr
                                key={`${t.invoiceNo || t._id || t.locCode}-${new Date(
                                  t.date
                                ).toISOString().split("T")[0]}-${index}`}
                                className="border-b border-gray-100 hover:bg-gray-50/80 transition-colors"
                              >
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs whitespace-nowrap">{t.date}{t.time && <div className="text-[10px] text-gray-500 tx-time">{t.time}</div>}</td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.invoiceNo || t.locCode}</td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">
                                  {t.customerName || t.customer || t.name || "-"}
                                </td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">
                                  {isEditing ? (
                                    <input
                                      type="number"
                                      value={editedTransaction.quantity}
                                      onChange={(e) =>
                                        handleInputChange("quantity", e.target.value)
                                      }
                                      className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                    />
                                  ) : (
                                    t.quantity
                                  )}
                                </td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">{t.Category || t.type}</td>
                                <td className="px-3 py-2 text-gray-700 border-r border-gray-100 text-xs">
                                  {[t.SubCategory]
                                    .concat(
                                      t.Category === "RentOut" ? [t.SubCategory1 || t.subCategory1] : []
                                    )
                                    .filter(Boolean)
                                    .map(getCatLabel)
                                    .join(" + ") || "-"}
                                </td>
                                <td className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">{t.remark}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Math.round(Number(t.amount)).toLocaleString()}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Math.round(Number(t.totalTransaction)).toLocaleString()}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Math.round(Number(t.discountAmount || 0)).toLocaleString()}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">{Math.round(Number(t.billValue)).toLocaleString()}</td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                  {isEditing && editedTransaction._id ? (
                                    <input
                                      type="number"
                                      value={editedTransaction.cash}
                                      onChange={(e) => handleInputChange("cash", e.target.value)}
                                      className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                    />
                                  ) : (
                                    t.cash
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                  {isEditing &&
                                    editedTransaction._id &&
                                    t.SubCategory !== "Cash to Bank" ? (
                                    <input
                                      type="number"
                                      value={editedTransaction.rbl}
                                      onChange={(e) => handleInputChange("rbl", e.target.value)}
                                      className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                    />
                                  ) : (
                                    t.rbl ?? 0
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                  {isEditing && editedTransaction._id ? (
                                    <input
                                      type="number"
                                      value={editedTransaction.bank}
                                      onChange={(e) => handleInputChange("bank", e.target.value)}
                                      className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                    />
                                  ) : (
                                    t.bank
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right text-gray-700 border-r border-gray-100 text-xs">
                                  {isEditing && editedTransaction._id ? (
                                    <input
                                      type="number"
                                      value={editedTransaction.upi}
                                      onChange={(e) => handleInputChange("upi", e.target.value)}
                                      className="w-full border border-gray-300 rounded-none p-1 text-sm"
                                    />
                                  ) : (
                                    t.upi
                                  )}
                                </td>
                                <td className="px-3 py-2 text-gray-500 border-r border-gray-100 text-xs">
                                  {t.hasAttachment && t._id ? (
                                    <a
                                      href={`${baseUrl.baseUrl}user/transaction/${t._id}/attachment`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1 text-[#F2572B] hover:underline text-xs"
                                    >
                                      <FiDownload size={14} />
                                      Download
                                    </a>
                                  ) : (
                                    "-"
                                  )}
                                </td>

                                {showAction && (
                                  <td className="print-hide px-3 py-2 text-center border-r border-gray-100 text-xs">
                                    {isSyncing && editingIndex === index ? (
                                      <span className="text-gray-400 text-xs">Syncing…</span>
                                    ) : isEditing ? (
                                      <button
                                        onClick={handleSave}
                                        className="bg-emerald-600 text-white px-3 py-1 rounded-none text-xs font-medium hover:bg-emerald-700"
                                      >
                                        Save
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleEditClick(transaction, index)}
                                        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#212121] border-b border-[#212121] pb-0.5 hover:text-[#F2572B] hover:border-[#F2572B] transition-colors cursor-pointer bg-transparent"
                                      >
                                        <FiEdit2 size={12} />
                                        <span>Edit</span>
                                      </button>
                                    )}
                                  </td>
                                )}
                              </tr>
                            );
                          })}

                        {mergedTransactions.length === 0 && (
                          <tr>
                            <td colSpan={showAction ? 17 : 16} className="text-center py-8 text-gray-400 text-sm">
                              No transactions found
                            </td>
                          </tr>
                        )}
                      </tbody>

                      <tfoot>
                        <tr
                          className="bg-[#DCDCDC] font-bold border-t border-[#D4D4D4]"
                          style={{ position: "sticky", bottom: 0, zIndex: 2 }}
                        >
                          <td colSpan="10" className="px-3 py-2.5 text-left text-gray-800 text-xs font-bold uppercase tracking-wider">
                            Total
                          </td>
                          <td className="px-3 py-2.5"></td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">{Math.round(Number(totalCash)).toLocaleString()}</td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">{Math.round(Number(totalRblAmount)).toLocaleString()}</td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">{Math.round(Number(totalBankAmount)).toLocaleString()}</td>
                          <td className="px-3 py-2.5 text-right text-gray-900 text-xs font-bold">{Math.round(Number(totalUpiAmount)).toLocaleString()}</td>
                          <td className="px-3 py-2.5"></td>
                          {showAction && <td className="print-hide px-3 py-2.5"></td>}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Branch selector dropdown panel — fixed position to escape overflow */}
            {selectedStore === "multi" && showStoreSelector && (
              <div
                className="fixed z-[9999] bg-white rounded-none border border-gray-200 shadow-2xl no-print"
                style={{ top: '180px', left: '400px', minWidth: '560px' }}
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gray-50 rounded-none">
                  <span className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                    {selectedStores.length} of {visibleLocations.length} selected
                  </span>
                  <div className="flex gap-2">
                    <button onClick={() => setSelectedStores(visibleLocations.map(l => l.locCode))} className="px-3 py-1 text-xs font-medium rounded-none bg-[#F2572B] text-white hover:bg-[#D9431A] transition-colors">All</button>
                    <button onClick={() => setSelectedStores([])} className="px-3 py-1 text-xs font-medium rounded-none border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors">None</button>
                    <button onClick={() => setShowStoreSelector(false)} className="px-3 py-1 text-xs font-medium rounded-none bg-[#F2572B] text-white hover:bg-[#D9431A] transition-colors">Done ✓</button>
                  </div>
                </div>
                <div className="p-3 grid grid-cols-4 gap-2 max-h-56 overflow-y-auto">
                  {visibleLocations.map(loc => {
                    const isChecked = selectedStores.includes(loc.locCode);
                    return (
                      <label key={loc.locCode} className={`flex items-center gap-2 cursor-pointer rounded-xl px-3 py-2 text-xs font-medium transition-all border ${isChecked ? "bg-purple-50 border-[#F2572B] text-[#F2572B]" : "bg-white border-gray-200 text-gray-600 hover:border-purple-200 hover:bg-gray-50"}`}>
                        <input type="checkbox" checked={isChecked} onChange={e => { if (e.target.checked) { setSelectedStores(prev => [...prev, loc.locCode]); } else { setSelectedStores(prev => prev.filter(c => c !== loc.locCode)); } }} className="accent-[#F2572B] shrink-0" />
                        <span className="truncate">{loc.locName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
      </>
    )
  }

export default Datewisedaybook;
