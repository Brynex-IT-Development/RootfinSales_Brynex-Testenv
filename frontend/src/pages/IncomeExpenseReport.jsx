import React, { useState, useCallback, useMemo } from "react";
import { Helmet } from "react-helmet";
import { RefreshCw, ChevronDown, ChevronRight, Filter, TrendingUp, TrendingDown, ArrowUpDown, ShieldCheck, Download, Target } from "lucide-react";
import { CSVLink } from "react-csv";
import Headers from "../components/Header.jsx";
import baseUrl from "../api/api";
import useSidebar from "../hooks/useSidebar";
import { baseExpenseCats } from "../config/expenseCategories.js";
import { useActiveStores } from "../utils/storeService.js";
import { canViewAdminOnlyTransactions } from "../utils/adminTransactionVisibility.js";

import AppSelect from "../components/AppSelect.jsx";
import { isAdminOrSuperAdmin } from "../utils/roleUtils";

const fmt = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(n || 0);

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const firstOfMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};

const STORE_LIST = [];

const DEPT_LOC_CODES = [];

const EXPENSE_CATEGORIES = new Set([
  "petty expenses","staff reimbursement","maintenance expenses","telephone internet",
  "utility bill","salary","rent","courier charges","asset purchase","promotion_services",
  "spot incentive","other expenses","shoe sales return",
  "shirt sales return","dry cleaning","altration","material","travel exp","fuel exp",
  "waste management","water charges","printing stationary","staff welfare",
  "staff accommodation","incentive","compensation","write off",
  "office supplies","bank fees and charges","travel expense","directors travelling expense",
  "employee travel expenses","cluster travelling expense","telephone expense","automobile expense",
  "it and internet expenses","rent expense","janitorial expense","postage","bad debt",
  "salaries and employee wages","meals and entertainment","depreciation expense","consultant expense",
  "repairs and maintenance","repairs & maintenance","other expenses","lodging","transportation expense",
  "depreciation and amortisation","epf contribution-employer","esi contribution-employer",
  "interest and fine","fines and penalties","rates & taxes","interest on tds",
  "fine's and penalty-electricity","interest & late fee","telephone & internet expense",
  "office expenses [parent]","printing and stationery","printing & stationary","internet expenses",
  "internet expense","office expenses","office expense","printer consumables","fuel expenses",
  "legal charges","charity","cleaning expenses","labour charges office","parking charge",
  "subscription charges","marketing & promotion","advertising and marketing","salary and wages",
  "salary/salary advance","salary advance","employee wages","overtime payment","consultation charges","accounting charges",
  "bank charges","finance charges","paytm deductions","car loan interest","emi","utility charges",
  "electricity charges","staff welfare expenses","staff food and accomodation","gift expenses",
  "rent expenses - warehouse","generator expenses","meeting expenses","vehicle insurance",
  "printer service","domain purchase","filing fees","selling expenses","discount allowed",
  "equipment rent","mca charges","gst late fees and interest","rental supplies expense",
  "training & development expenses","interior designing","audit fee","lease registration charges",
  "payment gateway charges","house rent allowance","utility connection / government fees",
  "tds late fee","trademark expense","cost of goods sold","labor","materials","subcontractor",
  "job costing","transportation expenses","freight expenses","dry cleaning expenses",
  "uniform stitching","alteration expense","raw materials / dress accessories","raw materials and consumables",
  "raw materials","raw material","raw materials & consumables","raw materials/dress accessories",
  "freight charges","product expenses","labour charges - warehouse","uniform expense","food expense",
  "refund"
]);

// Maps raw DB category values → human-readable display labels
const CATEGORY_LABEL_MAP = {
  "dry cleaning":                       "Dry Cleaning",
  "altration":                          "Altration",
  "material":                           "Material",
  "courier charges":                    "Courier Charges",
  "maintenance expenses":               "Repairs & Maintenance",
  "repairs and maintenance":            "Repairs & Maintenance",
  "repairs & maintenance":              "Repairs & Maintenance",
  "travel exp":                         "Travel Exp",
  "travel expense":                     "Travel Expense",
  "directors travelling expense":       "Directors Travelling Expense",
  "employee travel expenses":           "Employee Travel Expenses",
  "cluster travelling expense":         "Cluster Travelling Expense",
  "fuel exp":                           "Fuel Exp",
  "fuel expenses":                      "Fuel Expenses",
  "petty expenses":                     "Office Expense",
  "office expense":                     "Office Expense",
  "office expenses":                    "Office Expenses",
  "office expenses [parent]":           "Office Expenses [parent]",
  "office supplies":                    "Office Supplies",
  "telephone internet":                 "Internet Expense",
  "internet expense":                   "Internet Expense",
  "internet expenses":                  "Internet Expenses",
  "telephone expense":                  "Telephone Expense",
  "telephone & internet expense":       "Telephone & Internet Expense",
  "it and internet expenses":           "IT and Internet Expenses",
  "utility bill":                       "Electricity Charges",
  "electricity charges":                "Electricity Charges",
  "utility charges":                    "Utility Charges",
  "utility connection / government fees":"Utility Connection / Government Fees",
  "waste management":                   "Waste Management",
  "water charges":                      "Water Charges",
  "salary":                             "Salary",
  "salary/salary advance":              "Salary Advance",
  "salary advance":                     "Salary Advance",
  "salary and wages":                   "Salary",
  "salaries and employee wages":        "Employee Wages",
  "employee wages":                     "Employee Wages",
  "overtime payment":                   "Overtime Payment",
  "printing stationary":                "Printing & Stationary",
  "printing & stationary":              "Printing & Stationary",
  "printing and stationery":            "Printing and Stationery",
  "printer consumables":                "Printer Consumables",
  "printer service":                    "Printer Service",
  "staff welfare":                      "Staff Welfare",
  "staff welfare expenses":             "Staff Welfare Expenses",
  "staff reimbursement":                "Staff Accommodation",
  "staff accommodation":                "Staff Accommodation",
  "staff food and accomodation":        "Staff Food And Accomodation",
  "rent":                               "Store Rent",
  "store rent":                         "Store Rent",
  "rent expense":                       "Rent Expense",
  "rent expenses - warehouse":          "Rent Expenses - Warehouse",
  "equipment rent":                     "Equipment Rent",
  "asset purchase":                     "Asset Purchase",
  "compensation":                       "Compensation",
  "incentive":                          "Incentive",
  "spot incentive":                     "Incentive",
  "other expenses":                     "Refund",
  "refund":                             "Refund",
  "bulk amount transfer":               "Cash to Bank",
  "cash to bank":                       "Cash to Bank",
  "write off":                          "Write Off",
  "promotion_services":                 "Promotion / Services",
  "shoe sales return":                  "Shoe Sales Return",
  "shirt sales return":                 "Shirt Sales Return",
  "returnable income":                  "Returnable Income",
  "security refund":                    "Security Refund",
  "holded security refund":             "Security Refund",
  "bank to cash":                       "Bank to Cash",
  "cash to branch":                     "Bank to Cash",
  "petty cash received":                "Petty Cash Received",
  "bank fees and charges":              "Bank Fees and Charges",
  "bank charges":                       "Bank Charges",
  "finance charges":                    "Finance Charges",
  "automobile expense":                 "Automobile Expense",
  "janitorial expense":                 "Janitorial Expense",
  "postage":                            "Postage",
  "bad debt":                           "Bad Debt",
  "meals and entertainment":            "Meals and Entertainment",
  "depreciation expense":               "Depreciation Expense",
  "depreciation and amortisation":      "Depreciation And Amortisation",
  "consultant expense":                 "Consultant Expense",
  "consultation charges":               "Consultation Charges",
  "accounting charges":                 "Accounting Charges",
  "lodging":                            "Lodging",
  "transportation expense":             "Transportation Expense",
  "transportation expenses":            "Transportation Expenses",
  "freight charges":                    "Freight Charges",
  "freight expenses":                   "Freight Expenses",
  "epf contribution-employer":          "EPF Contribution-Employer",
  "esi contribution-employer":          "ESI Contribution-Employer",
  "interest and fine":                  "Interest and Fine",
  "interest & late fee":                "Interest & Late fee",
  "interest on tds":                    "Interest on TDS",
  "tds late fee":                       "TDS Late fee",
  "fines and penalties":                "Fines and Penalties",
  "fine's and penalty-electricity":     "Fine's and penalty-Electricity",
  "rates & taxes":                      "Rates & Taxes",
  "gst late fees and interest":         "GST Late fees and interest",
  "legal charges":                      "Legal Charges",
  "charity":                            "Charity",
  "cleaning expenses":                  "Cleaning Expenses",
  "labour charges office":              "Labour Charges Office",
  "labour charges - warehouse":         "Labour Charges - Warehouse",
  "parking charge":                     "Parking charge",
  "subscription charges":               "Subscription Charges",
  "marketing & promotion":              "Marketing & Promotion",
  "advertising and marketing":          "Advertising And Marketing",
  "paytm deductions":                   "Paytm Deductions",
  "emi":                                "EMI",
  "car loan interest":                  "EMI",
  "gift expenses":                      "Gift Expenses",
  "generator expenses":                 "Generator Expenses",
  "meeting expenses":                   "Meeting Expenses",
  "vehicle insurance":                  "Vehicle Insurance",
  "domain purchase":                    "Domain Purchase",
  "filing fees":                        "Filing fees",
  "selling expenses":                   "Selling Expenses",
  "discount allowed":                   "Discount Allowed",
  "mca charges":                        "MCA Charges",
  "rental supplies expense":            "Rental Supplies Expense",
  "training & development expenses":    "Training & Development Expenses",
  "interior designing":                 "Interior Designing",
  "audit fee":                          "Audit Fee",
  "lease registration charges":         "Lease Registration Charges",
  "payment gateway charges":            "Payment Gateway Charges",
  "house rent allowance":               "House Rent Allowance",
  "trademark expense":                  "Trademark Expense",
  "cost of goods sold":                 "Cost of Goods Sold",
  "labor":                              "Labor",
  "materials":                          "Materials",
  "subcontractor":                      "Subcontractor",
  "job costing":                        "Job Costing",
  "dry cleaning expenses":              "Dry Cleaning",
  "dry cleaning expense":               "Dry Cleaning",
  "uniform stitching":                  "Uniform Stitching",
  "alteration expense":                 "Alteration Expense",
  "raw materials / dress accessories":  "Raw Materials / Dress Accessories",
  "raw materials/dress accessories":    "Raw Materials / Dress Accessories",
  "raw materials and consumables":      "Raw Materials And Consumables",
  "raw materials & consumables":        "Raw Materials And Consumables",
  "raw materials":                      "Raw Materials And Consumables",
  "raw material":                       "Raw Materials And Consumables",
  "product expenses":                   "Product expenses",
  "uniform expense":                    "Uniform Expense",
  "food expense":                       "Food expense"
};

const BASE_EXPENSE_LABEL_MAP = Object.fromEntries(
  baseExpenseCats.map((category) => [category.value, category.label])
);

const getCategoryLabel = (cat) => {
  const key = String(cat || "").toLowerCase().trim();
  return BASE_EXPENSE_LABEL_MAP[key] || CATEGORY_LABEL_MAP[key] || cat;
};

const getTxId = (t) => String(t?._id?.$oid || t?._id || t?.id || "");

const getMonthSpan = (fromDate, toDate) => {
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 1;
  return Math.max(1, (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1);
};



export default function IncomeExpenseReport() {
  const isSidebarOpen = useSidebar();
  const { stores: activeStores } = useActiveStores();
  const user = useMemo(
    () => JSON.parse(localStorage.getItem("rootfinuser")) || {},
    []
  );
  const isAdmin = (user.power || "").toLowerCase() === "admin" || (user.role || "").toLowerCase() === "admin" || isAdminOrSuperAdmin(user);
  const isSuperAdmin = ["superadmin", "super_admin"].includes((user.role || "").toLowerCase());
  const isClusterManager = (user.role || "").toLowerCase() === "cluster_manager";
  const isFinancialHead = (user.role || "").toLowerCase() === "financial_head";
  const clusterAllowedLocCodes = useMemo(
    () => (user.allowedLocCodes || []).map(String),
    [user.allowedLocCodes]
  );
  const canSelectStore = isAdmin || isSuperAdmin || isClusterManager || isFinancialHead;
  const userCanSeeAdminExpenses = canViewAdminOnlyTransactions(user);
  const reportStores = useMemo(() => {
    const byCode = new Map(STORE_LIST.map((store) => [String(store.locCode), store]));
    activeStores.forEach((store) => {
      const locCode = String(store.locCode || "").trim();
      if (!locCode) return;
      byCode.set(locCode, { ...byCode.get(locCode), ...store, locCode });
    });
    return [...byCode.values()];
  }, [activeStores]);

  const [fromDate, setFromDate] = useState(firstOfMonth());
  const [toDate, setToDate] = useState(today());
  const [filterCategories, setFilterCategories] = useState([]);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [selectedStore, setSelectedStore] = useState("all");
  
  const [incomeRows, setIncomeRows] = useState([]);
  const [returnableIncomeRows, setReturnableIncomeRows] = useState([]);
  const [expenseRows, setExpenseRows] = useState([]);
  const [holdedSecurityRefundRows, setHoldedSecurityRefundRows] = useState([]);
  const [cashToBankRows, setCashToBankRows] = useState([]);
  const [bankToCashRows, setBankToCashRows] = useState([]);
  const [expenseTargets, setExpenseTargets] = useState([]);
  const [offersSummary, setOffersSummary] = useState(null);

  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [expanded, setExpanded] = useState({});

  // Close dropdown when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event) => {
      const categoryDropdown = document.getElementById('category-dropdown-container');
      if (categoryDropdown && !categoryDropdown.contains(event.target)) {
        setShowCategoryDropdown(false);
      }
    };
    
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const ALL_LOC_CODES = useMemo(
    () => isClusterManager ? clusterAllowedLocCodes.map(String) : reportStores.map((store) => store.locCode),
    [clusterAllowedLocCodes, isClusterManager, reportStores]
  );
  const ALL_STORES_ONLY = useMemo(
    () => ALL_LOC_CODES.filter((code) => !DEPT_LOC_CODES.includes(code)),
    [ALL_LOC_CODES]
  );
  const ALL_DEPTS_ONLY = useMemo(
    () => ALL_LOC_CODES.filter((code) => DEPT_LOC_CODES.includes(code)),
    [ALL_LOC_CODES]
  );

  const userStoreName = `${user.storeName || ""} ${user.locName || ""} ${user.username || ""}`
    .toLowerCase()
    .replace(/[\s_.-]+/g, "");
  const assignedLocCode = user.locCode || "";
  const locCode = canSelectStore ? selectedStore : assignedLocCode;

  const fetchData = useCallback(async () => {
    setLoading(true);
    setHasSearched(true);
    setIncomeRows([]);
    setReturnableIncomeRows([]);
    setExpenseRows([]);
    setHoldedSecurityRefundRows([]);
    setCashToBankRows([]);
    setBankToCashRows([]);
    setExpenseTargets([]);
    setOffersSummary(null);
    setExpanded({});
    try {
      const API = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";

      // Fetch Offers Usage & Points Liability summary in parallel (non-blocking)
      const offerLocParam = locCode && !["all", "all_stores", "all_depts"].includes(locCode) ? locCode : "all";
      fetch(`${API}/api/offers/summary?dateFrom=${fromDate}&dateTo=${toDate}&locCode=${encodeURIComponent(offerLocParam)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j?.success && j?.data) setOffersSummary(j.data);
        })
        .catch(() => {});

      const safeFetch = async (url) => {
        try {
          const res = await fetch(url);
          if (!res.ok) { console.warn(`Fetch failed (${res.status}): ${url}`); return {}; }
          return await res.json();
        } catch (e) { console.warn("Fetch error:", url, e.message); return {}; }
      };

      let locCodesToFetch = [locCode];
      if (locCode === "all" || !locCode) {
        locCodesToFetch = ALL_LOC_CODES;
      } else if (locCode === "all_stores") {
        locCodesToFetch = ALL_STORES_ONLY;
      } else if (locCode === "all_depts") {
        locCodesToFetch = ALL_DEPTS_ONLY;
      }

      let mongoJson = { data: [] };
      if (locCode === "all" || (!locCode && canSelectStore)) {
        // Query LocCode=all directly for 100% complete Mongo transactions across all stores & departments
        const mongoRes = await fetch(`${API}/user/Getpayment?LocCode=all&DateFrom=${fromDate}&DateTo=${toDate}`);
        mongoJson = mongoRes.ok ? await mongoRes.json() : {};
      } else if (locCode === "all_stores" || locCode === "all_depts" || (isClusterManager && (!locCode || locCode === "all"))) {
        const mongoResults = await Promise.all(
          locCodesToFetch.map(lc =>
            fetch(`${API}/user/Getpayment?LocCode=${lc}&DateFrom=${fromDate}&DateTo=${toDate}`)
              .then(r => r.ok ? r.json() : {})
              .catch(() => ({}))
          )
        );
        const merged = mongoResults.flatMap(r => Array.isArray(r) ? r : (r?.data || []));
        mongoJson = { data: merged };
      } else {
        const mongoRes  = await fetch(`${API}/user/Getpayment?LocCode=${locCode}&DateFrom=${fromDate}&DateTo=${toDate}`);
        mongoJson = mongoRes.ok ? await mongoRes.json() : {};
      }

      // MongoDB income / expense / cash to bank / bank to cash
      const mongoTxns = Array.isArray(mongoJson) ? mongoJson : (mongoJson.data || []);
      const mongoIncome = [];
      const mongoReturnableIncome = [];
      const mongoExpense = [];
      const mongoCashToBank = [];
      const mongoBankToCash = [];
      const mongoHoldedSecurity = [];

      mongoTxns.forEach(t => {
        const tp  = (t.type || "").toLowerCase();
        const sub = (t.subCategory || "").toLowerCase().trim();
        const cat = (t.category || "").toLowerCase().trim();
        const inv = (t.invoiceNo || "").toUpperCase();
        const isShoeOrShirtSale = sub === "shoe sales" || sub === "shirt sales" || sub === "mixed sales"
          || cat === "shoe sales" || cat === "shirt sales" || cat === "mixed sales";
        const isSalesReturn = sub === "shoe sales return" || sub === "shirt sales return" || sub === "mixed sales return"
          || cat === "shoe sales return" || cat === "shirt sales return" || cat === "mixed sales return";
        const isReturnInvoice = inv.startsWith("RTN-") || inv.startsWith("RET-");

        const rmk = (t.remark || t.remarks || "").toUpperCase();
        const expType = (t.expenseType || "").toLowerCase().trim();
        const isDirectOrIndirect = expType === "direct" || expType === "indirect" ||
          rmk.includes("[DIRECT") || rmk.includes("[INDIRECT") ||
          tp === "direct" || tp === "indirect" || tp === "direct expense" || tp === "indirect expense";

        const isBankToCash = cat === "bank to cash" || sub === "bank to cash" || cat.includes("bank to cash") || sub.includes("bank to cash") || cat.includes("cash to branch") || sub.includes("cash to branch");
        const isCashToBank = !isBankToCash && (cat === "bulk amount transfer" || cat === "cash to bank" || sub === "bulk amount transfer" || sub === "cash to bank" || tp === "money transfer");
        
        const isExpenseCategory = tp === "expense" || isDirectOrIndirect || EXPENSE_CATEGORIES.has(cat);
        const isActualExpense = isExpenseCategory || isReturnInvoice;

        // Skip non-expense and non-shoe/shirt sales that have INV- or RTN- prefix
        if (!isActualExpense && !isShoeOrShirtSale && !isSalesReturn && !isReturnInvoice && (inv.startsWith("INV-") || inv.startsWith("RTN-") || inv.startsWith("RET-"))) return;

        if (t.isAdminLevel && !userCanSeeAdminExpenses) {
          return; // Skip every admin-only income or expense for store users
        }

        const normalizedCategory = (isShoeOrShirtSale && isActualExpense) 
          ? "Sales Return"
          : isShoeOrShirtSale 
            ? "Sales" 
            : isSalesReturn 
              ? "Sales Return" 
              : isReturnInvoice 
                ? "Return Invoice" 
                : isBankToCash 
                  ? "Bank to Cash" 
                  : isCashToBank 
                    ? "Cash to Bank" 
                    : (t.category || "Uncategorized");

        let normalizedSubCategory = (isShoeOrShirtSale && isActualExpense)
          ? ((sub === "shoe sales" || cat === "shoe sales") ? "Shoe Sales Return" 
             : (sub === "shirt sales" || cat === "shirt sales") ? "Shirt Sales Return" 
             : "Mixed Sales Return")
          : isShoeOrShirtSale 
            ? (t.subCategory || t.category || "Sales") 
            : isSalesReturn 
              ? (t.subCategory || t.category || "Sales Return") 
              : isReturnInvoice 
                ? (t.subCategory || "Sales Return") 
                : isBankToCash 
                  ? "Bank to Cash" 
                  : isCashToBank 
                    ? "Cash to Bank" 
                    : (t.subCategory || t.category || "");

        const originalSubCategory = normalizedSubCategory;

        if (isExpenseCategory && userCanSeeAdminExpenses && !isReturnInvoice) {
          normalizedSubCategory = t.isAdminLevel ? "Admin Entry" : "Store Entry";
        }

        const row = {
          date: (t.date || "").split("T")[0],
          invoiceNo: t.invoiceNo || t.locCode || "",
          customerName: t.customerName || "",
          category: normalizedCategory,
          originalCategory: t.category || "",
          subCategory: normalizedSubCategory,
          originalSubCategory: originalSubCategory,
          remark: t.remark || t.remarks || "",
          cash: Number(t.cash || 0),
          rbl:  Number(t.rbl || t.rblRazorPay || 0),
          bank: Number(t.bank || 0),
          upi:  Number(t.upi || 0),
          locCode: t.locCode || locCode,
          _id: t._id,
          hasAttachment: Boolean(t.hasAttachment),
          paymentMethod: t.paymentMethod || "",
        };

        if (isBankToCash) {
          mongoBankToCash.push(row);
        } else if (isCashToBank) {
          mongoCashToBank.push(row);
        } else if (cat.includes("security refund") || sub.includes("security refund") || (tp === "return" && !isSalesReturn && !isReturnInvoice)) {
          row.category = "Security Refund";
          row.subCategory = "Security Refund";
          mongoHoldedSecurity.push(row);
        } else if (isReturnInvoice || tp === "return" || isSalesReturn) {
          mongoExpense.push(row);
        } else if (tp === "liability" || cat === "gift card sale") {
          row.category = "Gift Card Sale (Liability)";
          row.subCategory = t.subCategory || "Gift Card Liability";
          row.amount = row.cash + row.rbl + row.bank + row.upi;
          mongoReturnableIncome.push(row);
        } else if (tp === "income") {
          mongoIncome.push(row);
        } else if (isExpenseCategory) {
          mongoExpense.push(row);
        }
      });

      setIncomeRows(mongoIncome);
      setReturnableIncomeRows(mongoReturnableIncome);
      setExpenseRows(mongoExpense);
      setHoldedSecurityRefundRows(mongoHoldedSecurity);
      setCashToBankRows(mongoCashToBank);
      setBankToCashRows(mongoBankToCash);

      const targetParams = new URLSearchParams();
      if (locCode && !["all", "all_stores", "all_depts"].includes(locCode)) {
        targetParams.set("storeCode", locCode);
      }
      const targetJson = await safeFetch(`${API}/api/expense-targets/all?${targetParams}`);
      let targetRows = Array.isArray(targetJson?.data) ? targetJson.data : [];
      if (locCode === "all_stores") {
        const visibleCodes = new Set(ALL_STORES_ONLY.map(String));
        targetRows = targetRows.filter((target) => visibleCodes.has(String(target.storeCode)));
      } else if (locCode === "all_depts") {
        const visibleCodes = new Set(ALL_DEPTS_ONLY.map(String));
        targetRows = targetRows.filter((target) => visibleCodes.has(String(target.storeCode)));
      } else if (isClusterManager && (locCode === "all" || !locCode)) {
        const visibleCodes = new Set(clusterAllowedLocCodes.map(String));
        targetRows = targetRows.filter((target) => visibleCodes.has(String(target.storeCode)));
      }
      setExpenseTargets(targetRows);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [
    ALL_DEPTS_ONLY,
    ALL_LOC_CODES,
    ALL_STORES_ONLY,
    canSelectStore,
    clusterAllowedLocCodes,
    fromDate,
    isClusterManager,
    locCode,
    toDate,
    userCanSeeAdminExpenses,
  ]);

  // Group: category -> subCategory -> { transactions, totals }
  const buildGrouped = useCallback((rows) => {
    const map = {};
    rows.forEach(t => {
      const rawCat = t.category || "Uncategorized";
      const cat = getCategoryLabel(rawCat);
      const sub = t.subCategory || cat;
      // Filter: if categories are selected, only include if cat is in the selected array
      if (filterCategories.length > 0 && !filterCategories.includes(cat) && !filterCategories.includes(rawCat)) return;
      if (!map[cat]) map[cat] = { subCategories: {}, cash: 0, rbl: 0, bank: 0, upi: 0 };
      if (!map[cat].subCategories[sub]) map[cat].subCategories[sub] = { transactions: [], cash: 0, rbl: 0, bank: 0, upi: 0 };

      const isRentOutOrReturnable = cat === "RentOut" || cat === "Returnable Income";
      const subG = map[cat].subCategories[sub];
      subG.transactions.push(t);

      if (isRentOutOrReturnable) {
        subG.cash += t.amount || 0;
        map[cat].cash += t.amount || 0;
      } else {
        subG.cash += t.cash || 0;
        subG.rbl  += t.rbl  || 0;
        subG.bank += t.bank || 0;
        subG.upi  += t.upi  || 0;
        map[cat].cash += t.cash || 0;
        map[cat].rbl  += t.rbl  || 0;
        map[cat].bank += t.bank || 0;
        map[cat].upi  += t.upi  || 0;
      }
    });
    return map;
  }, [filterCategories]);

  const incomeGrouped = useMemo(() => buildGrouped(incomeRows), [buildGrouped, incomeRows]);
  const returnableIncomeGrouped = useMemo(() => buildGrouped(returnableIncomeRows), [buildGrouped, returnableIncomeRows]);
  const expenseGrouped = useMemo(() => buildGrouped(expenseRows), [buildGrouped, expenseRows]);
  const holdedSecRefundGrouped = useMemo(() => buildGrouped(holdedSecurityRefundRows), [buildGrouped, holdedSecurityRefundRows]);
  const cashToBankGrouped = useMemo(() => buildGrouped(cashToBankRows), [buildGrouped, cashToBankRows]);
  const bankToCashGrouped = useMemo(() => buildGrouped(bankToCashRows), [bankToCashRows, buildGrouped]);

  const sumGroup = (grouped) =>
    Object.values(grouped).reduce(
      (s, g) => ({ cash: s.cash + g.cash, rbl: s.rbl + g.rbl, bank: s.bank + g.bank, upi: s.upi + g.upi }),
      { cash: 0, rbl: 0, bank: 0, upi: 0 }
    );

  const incTotals = sumGroup(incomeGrouped);
  const retTotals = sumGroup(returnableIncomeGrouped);
  const expTotals = sumGroup(expenseGrouped);
  const holdedSecTotals = sumGroup(holdedSecRefundGrouped);
  const cashToBankTotals = sumGroup(cashToBankGrouped);
  const bankToCashTotals = sumGroup(bankToCashGrouped);

  const incTotal  = incTotals.cash + incTotals.rbl + incTotals.bank + incTotals.upi;
  const retTotal  = retTotals.cash + retTotals.rbl + retTotals.bank + retTotals.upi;
  const expTotal  = expTotals.cash + expTotals.rbl + expTotals.bank + expTotals.upi;
  const holdedSecTotal = holdedSecTotals.cash + holdedSecTotals.rbl + holdedSecTotals.bank + holdedSecTotals.upi;
  const cashToBankTotal = cashToBankTotals.cash + cashToBankTotals.rbl + cashToBankTotals.bank + cashToBankTotals.upi;
  const bankToCashTotal = bankToCashTotals.cash + bankToCashTotals.rbl + bankToCashTotals.bank + bankToCashTotals.upi;

  const retAndBankCashTotals = {
    cash: retTotals.cash + bankToCashTotals.cash,
    rbl: retTotals.rbl + bankToCashTotals.rbl,
    bank: retTotals.bank + bankToCashTotals.bank,
    upi: retTotals.upi + bankToCashTotals.upi
  };
  const retAndBankCashTotal = retTotal + bankToCashTotal;

  const grandTotalIncomeTotals = {
    cash: incTotals.cash + retTotals.cash + bankToCashTotals.cash,
    rbl: incTotals.rbl + retTotals.rbl + bankToCashTotals.rbl,
    bank: incTotals.bank + retTotals.bank + bankToCashTotals.bank,
    upi: incTotals.upi + retTotals.upi + bankToCashTotals.upi
  };
  const grandTotalIncome = incTotal + retTotal + bankToCashTotal;

  const holdedAndCashBankTotals = {
    cash: holdedSecTotals.cash + cashToBankTotals.cash,
    rbl: holdedSecTotals.rbl + cashToBankTotals.rbl,
    bank: holdedSecTotals.bank + cashToBankTotals.bank,
    upi: holdedSecTotals.upi + cashToBankTotals.upi
  };
  const holdedAndCashBankTotal = holdedSecTotal + cashToBankTotal;

  const grandTotalExpenseTotals = {
    cash: expTotals.cash + holdedSecTotals.cash + cashToBankTotals.cash,
    rbl: expTotals.rbl + holdedSecTotals.rbl + cashToBankTotals.rbl,
    bank: expTotals.bank + holdedSecTotals.bank + cashToBankTotals.bank,
    upi: expTotals.upi + holdedSecTotals.upi + cashToBankTotals.upi
  };
  const grandTotalExpense = expTotal + holdedSecTotal + cashToBankTotal;

  // 1. Top Card: Net Difference between Income TOTAL (incTotals) and Expense TOTAL (expTotals)
  const topNetCash   = incTotals.cash + expTotals.cash;
  const topNetRbl    = incTotals.rbl  + expTotals.rbl;
  const topNetBank   = incTotals.bank + expTotals.bank;
  const topNetUpi    = incTotals.upi  + expTotals.upi;
  const topNetTotal  = incTotal + expTotal;

  // 2. Table Footer: Net Difference Total between TOTAL INCOME (grandTotalIncome) and TOTAL EXPENSES (grandTotalExpense)
  const tableNetCash  = grandTotalIncomeTotals.cash + grandTotalExpenseTotals.cash;
  const tableNetRbl   = grandTotalIncomeTotals.rbl  + grandTotalExpenseTotals.rbl;
  const tableNetBank  = grandTotalIncomeTotals.bank + grandTotalExpenseTotals.bank;
  const tableNetUpi   = grandTotalIncomeTotals.upi  + grandTotalExpenseTotals.upi;
  const tableNetTotal = grandTotalIncome + grandTotalExpense;

  const allCategories = useMemo(() => {
    const fromRows = [...new Set([
      ...incomeRows,
      ...returnableIncomeRows,
      ...expenseRows,
      ...holdedSecurityRefundRows,
      ...cashToBankRows,
      ...bankToCashRows
    ].map(t => getCategoryLabel(t.category || "Uncategorized")))];
    
    const predefined = [
      "Booking", "RentOut", "Returnable Income", "Security Refund", "Cancel",
      "Sales", "Sales Return", "Bank to Cash", "Cash to Bank", "Return Invoice",
      ...baseExpenseCats.map((category) => category.label),
    ];
    return [...new Set([...predefined, ...fromRows])];
  }, [incomeRows, returnableIncomeRows, expenseRows, holdedSecurityRefundRows, cashToBankRows, bankToCashRows]);

  const toggleExpand  = (key) => setExpanded(p => ({ ...p, [key]: !p[key] }));

  const getBranchName = useCallback((lc) => {
    const store = reportStores.find(s => s.locCode === String(lc) || s.locName.toLowerCase() === String(lc).toLowerCase());
    return store ? store.locName : (lc || "-");
  }, [reportStores]);

  const attachmentUrl = (transaction) => {
    const id = getTxId(transaction);
    if (!id || !transaction?.hasAttachment) return "";
    const API = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
    return `${API}/user/transaction/${id}/attachment`;
  };

  const budgetRows = useMemo(() => {
    const monthSpan = getMonthSpan(fromDate, toDate);
    const budgetTransactions = [...expenseRows, ...holdedSecurityRefundRows, ...cashToBankRows];
    return expenseTargets.filter((target) => {
      if (filterCategories.length === 0) return true;
      const label = getCategoryLabel(target.category);
      return filterCategories.includes(label) || filterCategories.includes(target.category);
    }).map((target) => {
      const category = String(target.category || "").toLowerCase().trim();
      const subCategory = String(target.subCategory || "").toLowerCase().trim();
      const actual = budgetTransactions.reduce((sum, transaction) => {
        if (String(transaction.locCode || "") !== String(target.storeCode || "")) return sum;
        const transactionCategory = String(transaction.originalCategory || transaction.category || "").toLowerCase().trim();
        if (transactionCategory !== category) return sum;
        const transactionSub = String(transaction.originalSubCategory || transaction.subCategory || "").toLowerCase().trim();
        if (subCategory && transactionSub !== subCategory) return sum;
        return sum + Math.abs(
          Number(transaction.cash || 0) +
          Number(transaction.rbl || 0) +
          Number(transaction.bank || 0) +
          Number(transaction.upi || 0)
        );
      }, 0);
      const monthlyLimit = Number(target.targetAmount || 0);
      const effectiveLimit = monthlyLimit * monthSpan;
      const percentage = effectiveLimit > 0 ? (actual / effectiveLimit) * 100 : actual > 0 ? 100 : 0;
      return { ...target, actual, monthlyLimit, effectiveLimit, percentage, monthSpan };
    }).sort((a, b) => b.percentage - a.percentage);
  }, [cashToBankRows, expenseRows, expenseTargets, filterCategories, fromDate, holdedSecurityRefundRows, toDate]);

  const showBranch = canSelectStore;
  const colCount = showBranch ? 10 : 9;

  // CSV Export Data
  const csvData = useMemo(() => {
    const rows = [];
    rows.push(["Section", "Date", "Category", "Customer / Invoice", "Remarks", "Branch", "Cash", "Razorpay", "Bank", "UPI", "Total", "Receipt"]);
    
    // 1. Income
    Object.keys(incomeGrouped).forEach(cat => {
      const g = incomeGrouped[cat];
      Object.keys(g.subCategories).forEach(sub => {
        const sg = g.subCategories[sub];
        sg.transactions.forEach(t => {
          const isRentOut = cat === "RentOut";
          const tCash = isRentOut ? (t.amount || 0) : (t.cash || 0);
          const tTotal = tCash + (isRentOut ? 0 : (t.rbl || 0) + (t.bank || 0) + (t.upi || 0));
          rows.push([
            "INCOME",
            t.date || "",
            getCategoryLabel(cat),
            t.customerName || t.invoiceNo || "",
            t.remark || "",
            getBranchName(t.locCode),
            tCash,
            isRentOut ? 0 : t.rbl || 0,
            isRentOut ? 0 : t.bank || 0,
            isRentOut ? 0 : t.upi || 0,
            tTotal,
            attachmentUrl(t)
          ]);
        });
      });
    });

    // 2. Returnable Income
    Object.keys(returnableIncomeGrouped).forEach(cat => {
      const g = returnableIncomeGrouped[cat];
      Object.keys(g.subCategories).forEach(sub => {
        const sg = g.subCategories[sub];
        sg.transactions.forEach(t => {
          rows.push([
            "RETURNABLE INCOME",
            t.date || "",
            "Returnable Income",
            t.customerName || t.invoiceNo || "",
            t.remark || "",
            getBranchName(t.locCode),
            t.amount || 0,
            0,
            0,
            0,
            t.amount || 0,
            attachmentUrl(t)
          ]);
        });
      });
    });

    // 3. Expenses
    Object.keys(expenseGrouped).forEach(cat => {
      const g = expenseGrouped[cat];
      Object.keys(g.subCategories).forEach(sub => {
        const sg = g.subCategories[sub];
        sg.transactions.forEach(t => {
          const tTotal = (t.cash || 0) + (t.rbl || 0) + (t.bank || 0) + (t.upi || 0);
          rows.push([
            "EXPENSES",
            t.date || "",
            getCategoryLabel(cat),
            t.customerName || t.invoiceNo || "",
            t.remark || "",
            getBranchName(t.locCode),
            t.cash || 0,
            t.rbl || 0,
            t.bank || 0,
            t.upi || 0,
            tTotal,
            attachmentUrl(t)
          ]);
        });
      });
    });

    // 4. Security Refund
    Object.keys(holdedSecRefundGrouped).forEach(cat => {
      const g = holdedSecRefundGrouped[cat];
      Object.keys(g.subCategories).forEach(sub => {
        const sg = g.subCategories[sub];
        sg.transactions.forEach(t => {
          const tTotal = (t.cash || 0) + (t.rbl || 0) + (t.bank || 0) + (t.upi || 0);
          rows.push([
            "SECURITY REFUND",
            t.date || "",
            getCategoryLabel(cat),
            t.customerName || t.invoiceNo || "",
            t.remark || "",
            getBranchName(t.locCode),
            t.cash || 0,
            t.rbl || 0,
            t.bank || 0,
            t.upi || 0,
            tTotal,
            attachmentUrl(t)
          ]);
        });
      });
    });

    // 5. Cash to Bank
    Object.keys(cashToBankGrouped).forEach(cat => {
      const g = cashToBankGrouped[cat];
      Object.keys(g.subCategories).forEach(sub => {
        const sg = g.subCategories[sub];
        sg.transactions.forEach(t => {
          const tTotal = (t.cash || 0) + (t.rbl || 0) + (t.bank || 0) + (t.upi || 0);
          rows.push([
            "CASH TO BANK",
            t.date || "",
            "Cash to Bank",
            t.customerName || t.invoiceNo || "",
            t.remark || "",
            getBranchName(t.locCode),
            t.cash || 0,
            t.rbl || 0,
            t.bank || 0,
            t.upi || 0,
            tTotal,
            attachmentUrl(t)
          ]);
        });
      });
    });

    // 6. Bank to Cash
    Object.keys(bankToCashGrouped).forEach(cat => {
      const g = bankToCashGrouped[cat];
      Object.keys(g.subCategories).forEach(sub => {
        const sg = g.subCategories[sub];
        sg.transactions.forEach(t => {
          const tTotal = (t.cash || 0) + (t.rbl || 0) + (t.bank || 0) + (t.upi || 0);
          rows.push([
            "BANK TO CASH",
            t.date || "",
            "Bank to Cash",
            t.customerName || t.invoiceNo || "",
            t.remark || "",
            getBranchName(t.locCode),
            t.cash || 0,
            t.rbl || 0,
            t.bank || 0,
            t.upi || 0,
            tTotal,
            attachmentUrl(t)
          ]);
        });
      });
    });

    return rows;
  }, [bankToCashGrouped, cashToBankGrouped, expenseGrouped, getBranchName, holdedSecRefundGrouped, incomeGrouped, returnableIncomeGrouped]);

  // Renders: category header row → directly transaction rows (no subcategory intermediate row)
  const renderCategoryRows = (grouped, typeLabel) =>
    Object.keys(grouped).map(cat => {
      const g = grouped[cat];
      const catTotal = g.cash + g.rbl + g.bank + g.upi;
      const catKey = `${typeLabel}-${cat}`;
      const isCatExp = !!expanded[catKey];
      const signStr = (v) => v !== 0 ? fmt(Math.abs(v)) : "-";

      const isIncomeGroup = typeLabel === "INCOME" || typeLabel === "RETURNABLE" || typeLabel === "BANK_CASH";
      const isExpenseGroup = typeLabel === "EXPENSE" || typeLabel === "HOLDED_SEC" || typeLabel === "CASH_BANK";

      const headerBg = isIncomeGroup ? "bg-[#e8fce8] hover:bg-[#dcf5dc] text-gray-900 border-[#dcf5dc]" 
                     : isExpenseGroup ? "bg-[#ffeae8] hover:bg-[#ffdad8] text-gray-900 border-[#ffdad8]" 
                     : "bg-white hover:bg-gray-50 text-gray-900 border-gray-200";

      const textColor = "text-gray-900";
      const totalTextColor = "text-gray-900";

      // Collect all transactions directly under this category
      const transactions = Object.values(g.subCategories).flatMap(sg => sg.transactions);

      return (
        <tbody key={catKey} className="border-b border-gray-100">
          {/* Category Header Row */}
          <tr 
            className={`cursor-pointer transition-colors border-t ${headerBg}`}
            onClick={() => toggleExpand(catKey)}
          >
            <td className="px-4 py-3 text-center w-12">
              {isCatExp ? <ChevronDown size={16} className={`inline-block ${textColor}`} /> : <ChevronRight size={16} className={`inline-block ${textColor}`} />}
            </td>
            <td className="px-4 py-3 text-sm font-semibold" colSpan={showBranch ? 4 : 3}>
              <span className={`inline-flex items-center gap-1.5 font-bold ${textColor}`}>
                {getCategoryLabel(cat)}
              </span>
            </td>
            <td className={`px-4 py-3 text-right text-xs font-semibold ${textColor}`}>{g.rbl  !== 0 ? signStr(g.rbl)  : "-"}</td>
            <td className={`px-4 py-3 text-right text-xs font-semibold ${textColor}`}>{g.cash !== 0 ? signStr(g.cash) : "-"}</td>
            <td className={`px-4 py-3 text-right text-xs font-semibold ${textColor}`}>{g.bank !== 0 ? signStr(g.bank) : "-"}</td>
            <td className={`px-4 py-3 text-right text-xs font-semibold ${textColor}`}>{g.upi  !== 0 ? signStr(g.upi)  : "-"}</td>
            <td className={`px-4 py-3 text-right text-sm font-bold ${totalTextColor}`}>
              {fmt(Math.abs(catTotal))}
            </td>
            <td className="px-4 py-3"></td>
          </tr>

          {/* Direct Transaction Rows or Subcategories */}
          {isCatExp && (
            <>
              {(cat === "Sales" || cat === "Sales Return" || (typeLabel === "EXPENSE" && userCanSeeAdminExpenses)) ? (
                Object.keys(g.subCategories).map(sub => {
                  const sg = g.subCategories[sub];
                  const subKey = `${catKey}-${sub}`;
                  const isSubExp = !!expanded[subKey];
                  const subTotal = sg.cash + sg.rbl + sg.bank + sg.upi;
                  
                  return (
                    <React.Fragment key={subKey}>
                      <tr 
                        className="cursor-pointer transition-colors bg-gray-50/50 hover:bg-gray-100 border-t border-gray-100"
                        onClick={() => toggleExpand(subKey)}
                      >
                        <td className="px-4 py-2.5 text-center w-12 pl-8">
                          {isSubExp ? <ChevronDown size={14} className="inline-block text-gray-500" /> : <ChevronRight size={14} className="inline-block text-gray-500" />}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-semibold text-gray-700" colSpan={showBranch ? 4 : 3}>
                          {getCategoryLabel(sub)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs font-medium text-gray-600">{sg.rbl !== 0 ? signStr(sg.rbl) : "-"}</td>
                        <td className="px-4 py-2.5 text-right text-xs font-medium text-gray-600">{sg.cash !== 0 ? signStr(sg.cash) : "-"}</td>
                        <td className="px-4 py-2.5 text-right text-xs font-medium text-gray-600">{sg.bank !== 0 ? signStr(sg.bank) : "-"}</td>
                        <td className="px-4 py-2.5 text-right text-xs font-medium text-gray-600">{sg.upi !== 0 ? signStr(sg.upi) : "-"}</td>
                        <td className="px-4 py-2.5 text-right text-xs font-bold text-gray-700">{fmt(Math.abs(subTotal))}</td>
                        <td className="px-4 py-2.5"></td>
                      </tr>
                      
                      {isSubExp && sg.transactions.map((t, i) => {
                        const dateStr = t.date
                          ? new Date(t.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                          : "-";
                        const isRentOutOrReturnable = cat === "RentOut" || cat === "Returnable Income";
                        const isIncentiveCat = cat.toLowerCase() === "incentive";
                        const tCash = isRentOutOrReturnable ? (t.amount || 0) : (t.cash || 0);
                        const tTotal = tCash + (t.rbl || 0) + (t.bank || 0) + (t.upi || 0);
                        
                        return (
                          <tr key={`${subKey}-tx-${i}`} className="bg-white hover:bg-slate-50/60 border-b border-slate-50 text-xs">
                            <td className="px-4 py-2.5 text-gray-400 pl-12 whitespace-nowrap italic">{dateStr}</td>
                            <td className="px-4 py-2.5 text-gray-500 font-medium italic">{t.originalSubCategory || t.subCategory || getCategoryLabel(cat)}</td>
                            <td className="px-4 py-2.5 text-gray-600 italic">
                              <span className="block">
                                {isIncentiveCat
                                  ? (t.remark || t.customerName || t.invoiceNo || "-")
                                  : (t.customerName || t.invoiceNo || "-")}
                              </span>
                              {t.paymentMethod && <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase not-italic text-slate-500">{t.paymentMethod}</span>}
                            </td>
                            <td className="px-4 py-2.5 text-gray-500 italic max-w-[220px]" title={t.remark || ""}>
                              <span className="block truncate">{t.remark || "-"}</span>
                              {attachmentUrl(t) && (
                                <a href={attachmentUrl(t)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-semibold not-italic text-purple-600 hover:text-purple-800">
                                  <Download size={12} /> Receipt
                                </a>
                              )}
                            </td>
                            {showBranch && (
                              <td className="px-4 py-2.5 text-gray-500 font-medium italic">
                                {getBranchName(t.locCode)}
                              </td>
                            )}
                            <td className="px-4 py-2.5 text-right text-gray-500 font-mono italic">
                              {!isRentOutOrReturnable && t.rbl !== 0 ? fmt(Math.abs(t.rbl)) : "-"}
                            </td>
                            <td className="px-4 py-2.5 text-right text-gray-500 font-mono italic">
                              {tCash !== 0 ? fmt(Math.abs(tCash)) : "-"}
                            </td>
                            <td className="px-4 py-2.5 text-right text-gray-500 font-mono italic">
                              {!isRentOutOrReturnable && t.bank !== 0 ? fmt(Math.abs(t.bank)) : "-"}
                            </td>
                            <td className="px-4 py-2.5 text-right text-gray-500 font-mono italic">
                              {!isRentOutOrReturnable && t.upi !== 0 ? fmt(Math.abs(t.upi)) : "-"}
                            </td>
                            <td className="px-4 py-2.5 text-right text-gray-700 font-mono font-bold italic">
                              {isRentOutOrReturnable ? fmt(Math.abs(tCash)) : fmt(Math.abs(tTotal))}
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })
              ) : (
                transactions.map((t, i) => {
                  const dateStr = t.date
                    ? new Date(t.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                    : "-";
                  const isRentOutOrReturnable = cat === "RentOut" || cat === "Returnable Income";
                  const isIncentiveCat = cat.toLowerCase() === "incentive";
                  const tCash = isRentOutOrReturnable ? (t.amount || 0) : (t.cash || 0);
                  const tTotal = tCash + (t.rbl || 0) + (t.bank || 0) + (t.upi || 0);
                  
                  return (
                    <tr key={`${catKey}-tx-${i}`} className="bg-white hover:bg-slate-50/60 border-b border-slate-50 text-xs">
                      <td className="px-4 py-2.5 text-gray-500 pl-8 whitespace-nowrap italic">{dateStr}</td>
                      <td className="px-4 py-2.5 text-gray-600 font-medium italic">{t.originalSubCategory || t.subCategory || getCategoryLabel(cat)}</td>
                      <td className="px-4 py-2.5 text-gray-700 italic">
                        <span className="block">
                          {isIncentiveCat
                            ? (t.remark || t.customerName || t.invoiceNo || "-")
                            : (t.customerName || t.invoiceNo || "-")}
                        </span>
                        {t.paymentMethod && <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase not-italic text-slate-500">{t.paymentMethod}</span>}
                      </td>
                      <td className="px-4 py-2.5 text-gray-500 italic max-w-[220px]" title={t.remark || ""}>
                        <span className="block truncate">{t.remark || "-"}</span>
                        {attachmentUrl(t) && (
                          <a href={attachmentUrl(t)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-semibold not-italic text-purple-600 hover:text-purple-800">
                            <Download size={12} /> Receipt
                          </a>
                        )}
                      </td>
                      {showBranch && (
                        <td className="px-4 py-2.5 text-gray-600 font-medium italic">
                          {getBranchName(t.locCode)}
                        </td>
                      )}
                      <td className="px-4 py-2.5 text-right text-gray-600 font-mono italic">
                        {!isRentOutOrReturnable && t.rbl !== 0 ? fmt(Math.abs(t.rbl)) : "-"}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-600 font-mono italic">
                        {tCash !== 0 ? fmt(Math.abs(tCash)) : "-"}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-600 font-mono italic">
                        {!isRentOutOrReturnable && t.bank !== 0 ? fmt(Math.abs(t.bank)) : "-"}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-600 font-mono italic">
                        {!isRentOutOrReturnable && t.upi !== 0 ? fmt(Math.abs(t.upi)) : "-"}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-800 font-mono font-bold italic">
                        {isRentOutOrReturnable ? fmt(Math.abs(tCash)) : fmt(Math.abs(tTotal))}
                      </td>
                    </tr>
                  );
                })
              )}
            </>
          )}
        </tbody>
      );
    });

  const hasData = !loading && (
    Object.keys(incomeGrouped).length > 0 ||
    Object.keys(returnableIncomeGrouped).length > 0 ||
    Object.keys(expenseGrouped).length > 0 ||
    Object.keys(holdedSecRefundGrouped).length > 0 ||
    Object.keys(cashToBankGrouped).length > 0 ||
    Object.keys(bankToCashGrouped).length > 0
  );

  return (
    <>
      <Helmet>
        <title>Income &amp; Expenses Report | RootFin</title>
      </Helmet>
      <Headers title="Income & Expenses Report" />

      <div
        className={`invoice-page-wrapper transition-all duration-300 bg-[#FAFAFA] min-h-screen text-[#1B1B1B] ${
          isSidebarOpen ? "ml-[240px]" : "ml-0"
        }`}
      >
        {/* Clean Page Title Header */}
        <div className="no-print bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <div>
            <h1 className="text-[18px] font-semibold text-[#1B1B1B]">
              Income &amp; Expenses Report
            </h1>
            <p className="text-[12px] text-[#8A8A8A] mt-0.5">
              Detailed overview of income, expenses, and cashflow breakdown
            </p>
          </div>
        </div>

        <div className="px-6 md:px-8 pt-6 pb-10 space-y-5">
          {/* Top Filters Bar */}
          <div className="no-print flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              {/* From Date */}
              <div className="rf-form-field !mb-0">
                <label className="rf-field-label">From Date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="rf-input !w-[168px] !h-[40px] !rounded-[10px]"
                />
              </div>

              {/* To Date */}
              <div className="rf-form-field !mb-0">
                <label className="rf-field-label">To Date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="rf-input !w-[168px] !h-[40px] !rounded-[10px]"
                />
              </div>

              {/* Category Multi-Select */}
              <div className="rf-form-field !mb-0 w-[210px] relative" id="category-dropdown-container">
                <label className="rf-field-label">Categories</label>
                <button
                  type="button"
                  data-no-confirm="true"
                  onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
                  className="rf-input !w-full !h-[40px] !rounded-[10px] text-left flex items-center justify-between cursor-pointer bg-white"
                >
                  <span className="truncate text-[13px] text-[#1B1B1B]">
                    {filterCategories.length === 0 ? "All Categories" : `${filterCategories.length} selected`}
                  </span>
                  <ChevronDown size={14} className="text-[#7A7A7A] shrink-0" />
                </button>

                {/* Dropdown Menu */}
                {showCategoryDropdown && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#E5E5E5] rounded-[10px] shadow-lg z-50 max-h-[300px] overflow-y-auto">
                    {allCategories.map((c) => (
                      <label key={c} className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-[#FEF3EE] cursor-pointer border-b border-[#F5F5F5] last:border-0">
                        <input
                          type="checkbox"
                          checked={filterCategories.includes(c)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFilterCategories([...filterCategories, c]);
                            } else {
                              setFilterCategories(filterCategories.filter(cat => cat !== c));
                            }
                          }}
                          className="w-4 h-4 rounded accent-[#F2572B] cursor-pointer"
                        />
                        <span className="text-[12.5px] text-[#212121]">{getCategoryLabel(c)}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Store & Department Combined Dropdown */}
              {canSelectStore && (
                <div className="rf-form-field !mb-0 w-[220px]">
                  <label className="rf-field-label">Store / Department</label>
                  <AppSelect
                    value={selectedStore}
                    onChange={(e) => setSelectedStore(e.target.value)}
                    className="rf-input !w-full !h-[40px] !rounded-[10px] bg-white cursor-pointer"
                  >
                    <option value="all">All (Stores &amp; Departments)</option>
                    <option value="all_stores">{isClusterManager ? "All My Stores" : "All Stores"}</option>
                    {(isAdmin || isSuperAdmin || isFinancialHead) && (
                      <option value="all_depts">All Departments</option>
                    )}

                    <optgroup label="Stores">
                      {(isClusterManager
                        ? reportStores.filter((s) => clusterAllowedLocCodes.includes(s.locCode) && !DEPT_LOC_CODES.includes(s.locCode))
                        : reportStores.filter((s) => !DEPT_LOC_CODES.includes(s.locCode))
                      ).map((s) => (
                        <option key={s.locCode} value={s.locCode}>
                          {s.locName}
                        </option>
                      ))}
                    </optgroup>

                    {(isAdmin || isSuperAdmin || isFinancialHead) && (
                      <optgroup label="Departments">
                        {reportStores.filter((s) => DEPT_LOC_CODES.includes(s.locCode)).map((s) => (
                          <option key={s.locCode} value={s.locCode}>
                            {s.locName}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </AppSelect>
                </div>
              )}

              {/* Reset Icon Button */}
              <button
                type="button"
                data-no-confirm="true"
                onClick={() => {
                  setFromDate(firstOfMonth());
                  setToDate(today());
                  setFilterCategories([]);
                  setSelectedStore("all");
                  setIncomeRows([]);
                  setReturnableIncomeRows([]);
                  setExpenseRows([]);
                  setHoldedSecurityRefundRows([]);
                  setCashToBankRows([]);
                  setBankToCashRows([]);
                  setExpenseTargets([]);
                  setExpanded({});
                  setHasSearched(false);
                }}
                className="w-[40px] h-[40px] bg-[#EFEFF1] hover:bg-[#E4E4E7] text-[#1B1B1B] rounded-[10px] transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
                title="Reset Filters"
              >
                <RefreshCw size={15} />
              </button>

              {/* Fetch Data Button */}
              <button
                type="button"
                data-no-confirm="true"
                onClick={fetchData}
                disabled={loading}
                className="rf-btn-primary !h-[40px] !px-6 !rounded-[10px] !bg-[#F2572B] hover:!bg-[#D9431A] !text-[13px] !font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer shadow-[0_2px_8px_rgba(242, 87, 43,0.24)]"
              >
                {loading && <RefreshCw size={14} className="animate-spin" />}
                <span>{loading ? "Fetching..." : "Fetch Data"}</span>
              </button>
            </div>

            {/* Right Action: Export CSV */}
            {hasSearched && csvData.length > 1 && (
              <CSVLink
                data={csvData}
                filename={`income-expense-${fromDate}-to-${toDate}.csv`}
                className="rf-btn-cancel !h-[40px] !px-5 !rounded-[10px] !bg-[#EFEFF1] hover:!bg-[#E4E4E7] !text-[#1B1B1B] !text-[13px] !font-medium !border-0 inline-flex items-center gap-2 transition-colors no-underline cursor-pointer"
              >
                <span>Export CSV</span>
                <Download size={15} />
              </CSVLink>
            )}
          </div>

        {/* Summary Metric Cards */}
        {hasData && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {/* Total Income */}
            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start mb-2">
                  <p className="text-[15px] font-bold text-gray-800">Total Income</p>
                  <div className="w-10 h-10 rounded-lg bg-[#dcfce7] text-green-600 flex items-center justify-center shrink-0">
                    <TrendingUp size={20} />
                  </div>
                </div>
                <h3 className="text-[32px] leading-none font-bold text-gray-900 mb-5">{fmt(incTotal)}</h3>
              </div>
              <div className="border-t border-gray-100 pt-3">
                <div className="space-y-2">
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>Cash :</span>
                    <strong className="text-gray-800">{fmt(incTotals.cash)}</strong>
                  </div>
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>Razorpay :</span>
                    <strong className="text-gray-800">{fmt(incTotals.rbl)}</strong>
                  </div>
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>Card/Bank :</span>
                    <strong className="text-gray-800">{fmt(incTotals.bank)}</strong>
                  </div>
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>UPI :</span>
                    <strong className="text-gray-800">{fmt(incTotals.upi)}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Returnable Income */}
            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start mb-2">
                  <p className="text-[15px] font-bold text-gray-800">Returnable Income</p>
                  <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                    <ShieldCheck size={20} />
                  </div>
                </div>
                <h3 className="text-[32px] leading-none font-bold text-gray-900 mb-5">{fmt(retTotal)}</h3>
              </div>
              <div className="border-t border-gray-100 pt-3">
                <p className="text-[13px] text-gray-500">Total returnable income held</p>
              </div>
            </div>

            {/* Total Expenses */}
            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start mb-2">
                  <p className="text-[15px] font-bold text-gray-800">Total Expenses</p>
                  <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                    <TrendingDown size={20} />
                  </div>
                </div>
                <h3 className="text-[32px] leading-none font-bold text-gray-900 mb-5">{fmt(Math.abs(expTotal))}</h3>
              </div>
              <div className="border-t border-gray-100 pt-3">
                <div className="space-y-2">
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>Cash :</span>
                    <strong className="text-gray-800">{fmt(Math.abs(expTotals.cash))}</strong>
                  </div>
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>Razorpay :</span>
                    <strong className="text-gray-800">{fmt(Math.abs(expTotals.rbl))}</strong>
                  </div>
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>Card/Bank :</span>
                    <strong className="text-gray-800">{fmt(Math.abs(expTotals.bank))}</strong>
                  </div>
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>UPI :</span>
                    <strong className="text-gray-800">{fmt(Math.abs(expTotals.upi))}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Net Difference */}
            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start mb-2">
                  <p className="text-[15px] font-bold text-gray-800">Net Difference</p>
                  <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                    <ArrowUpDown size={20} />
                  </div>
                </div>
                <h3 className={`text-[32px] leading-none font-bold mb-5 ${topNetTotal >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  {topNetTotal >= 0 ? fmt(topNetTotal) : `-${fmt(Math.abs(topNetTotal))}`}
                </h3>
              </div>
              <div className="border-t border-gray-100 pt-3">
                <div className="space-y-2">
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>Cash :</span>
                    <strong className="text-gray-800">{fmt(topNetCash)}</strong>
                  </div>
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>Razorpay :</span>
                    <strong className="text-gray-800">{fmt(topNetRbl)}</strong>
                  </div>
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>Card/Bank :</span>
                    <strong className="text-gray-800">{fmt(topNetBank)}</strong>
                  </div>
                  <div className="flex justify-between text-[13px] text-gray-500">
                    <span>UPI :</span>
                    <strong className="text-gray-800">{fmt(topNetUpi)}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {hasSearched && offersSummary && (
          <div className="bg-white rounded-2xl border border-[#EAEAEA] p-5 shadow-sm mb-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[12px] font-bold uppercase tracking-wider text-[#F2572B]">
                Offers Usage &amp; Points Liability
              </h2>
              <span className="text-[11px] text-[#8A8A8A]">
                1 pt = ₹{offersSummary.pointValue || 1}
              </span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 divide-y md:divide-y-0 md:divide-x divide-[#F0F0F0]">
              <div className="pt-1 md:pt-0">
                <p className="text-[11px] font-semibold uppercase text-[#7A7A7A]">Voucher Discounts</p>
                <p className="text-[18px] font-bold text-[#1B1B1B] tabular-nums mt-0.5">
                  {fmt(offersSummary.voucherDiscounts)}
                </p>
                <p className="text-[11px] text-[#8A8A8A]">{offersSummary.voucherRedemptionCount || 0} redeemed</p>
              </div>
              <div className="pt-2 md:pt-0 md:pl-4">
                <p className="text-[11px] font-semibold uppercase text-[#7A7A7A]">Loyalty Redeemed</p>
                <p className="text-[18px] font-bold text-[#1B1B1B] tabular-nums mt-0.5">
                  {fmt(offersSummary.loyaltyRedemptions)}
                </p>
                <p className="text-[11px] text-[#8A8A8A]">
                  {offersSummary.loyaltyPointsRedeemed || 0} pts used
                </p>
              </div>
              <div className="pt-2 md:pt-0 md:pl-4">
                <p className="text-[11px] font-semibold uppercase text-[#7A7A7A]">Gift Card Sales (Liability)</p>
                <p className="text-[18px] font-bold text-[#1B1B1B] tabular-nums mt-0.5">
                  {fmt(offersSummary.giftCardSales)}
                </p>
                <p className="text-[11px] text-[#8A8A8A]">
                  Active Bal: {fmt(offersSummary.outstandingGiftCardLiability)}
                </p>
              </div>
              <div className="pt-2 md:pt-0 md:pl-4">
                <p className="text-[11px] font-semibold uppercase text-[#7A7A7A]">Gift Card Redemptions</p>
                <p className="text-[18px] font-bold text-[#15803D] tabular-nums mt-0.5">
                  {fmt(offersSummary.giftCardRedemptions)}
                </p>
                <p className="text-[11px] text-[#8A8A8A]">{offersSummary.giftCardRedemptionCount || 0} invoices</p>
              </div>
              <div className="pt-2 md:pt-0 md:pl-4">
                <p className="text-[11px] font-semibold uppercase text-[#7A7A7A]">Points Liability</p>
                <p className="text-[18px] font-bold text-[#F2572B] tabular-nums mt-0.5">
                  {fmt(offersSummary.outstandingPointsLiability)}
                </p>
                <p className="text-[11px] text-[#8A8A8A]">
                  {(offersSummary.outstandingLoyaltyPoints || 0).toLocaleString("en-IN")} active pts
                </p>
              </div>
            </div>
          </div>
        )}

        {hasSearched && budgetRows.length > 0 && (
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100 text-purple-700">
                  <Target size={20} />
                </span>
                <div>
                  <h2 className="font-bold text-slate-900">Budget vs Actual</h2>
                  <p className="text-xs text-slate-500">Monthly limits compared with expenses in the selected period.</p>
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {budgetRows[0]?.monthSpan || 1} month{budgetRows[0]?.monthSpan === 1 ? "" : "s"}
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {budgetRows.map((target) => {
                const statusColor = target.percentage >= 100
                  ? "bg-rose-500"
                  : target.percentage >= 80
                    ? "bg-amber-500"
                    : "bg-emerald-500";
                const label = getCategoryLabel(target.category);
                return (
                  <article key={target._id || `${target.storeCode}-${target.category}-${target.subCategory}`} className="rounded-xl border border-slate-200 p-4">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-800">{label}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {getBranchName(target.storeCode)}{target.subCategory ? ` • ${target.subCategory}` : " • All subcategories"}
                        </p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${target.percentage >= 100 ? "bg-rose-100 text-rose-700" : target.percentage >= 80 ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
                        {Math.round(target.percentage)}%
                      </span>
                    </div>
                    <div className="mb-2 flex items-end justify-between gap-3 text-xs text-slate-500">
                      <span>Spent <strong className="text-slate-800">{fmt(target.actual)}</strong></span>
                      <span>Limit <strong className="text-slate-800">{fmt(target.effectiveLimit)}</strong></span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full transition-all ${statusColor}`} style={{ width: `${Math.min(100, target.percentage)}%` }} />
                    </div>
                    {target.percentage >= 100 && <p className="mt-2 text-xs font-semibold text-rose-600">Limit reached or exceeded</p>}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Report Table Card */}
        <div className="bg-white rounded-[10px] border border-[#EAEAEA] shadow-[0_1px_2px_rgba(0,0,0,0.02)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-[#1B1B1B] text-white text-[11px] font-semibold uppercase tracking-[0.04em]">
                  <th className="px-4 py-3.5 text-left pl-8 whitespace-nowrap">DATE</th>
                  <th className="px-4 py-3.5 text-left whitespace-nowrap">CATEGORY/ SUBCATEGORY</th>
                  <th className="px-4 py-3.5 text-left whitespace-nowrap">CUSTOMER / INVOICE</th>
                  <th className="px-4 py-3.5 text-left whitespace-nowrap">REMARKS</th>
                  {showBranch && <th className="px-4 py-3.5 text-left whitespace-nowrap">BRANCH</th>}
                  <th className="px-4 py-3.5 text-right whitespace-nowrap">RAZORPAY</th>
                  <th className="px-4 py-3.5 text-right whitespace-nowrap">CASH</th>
                  <th className="px-4 py-3.5 text-right whitespace-nowrap">CARD/ BANK</th>
                  <th className="px-4 py-3.5 text-right whitespace-nowrap">UPI</th>
                  <th className="px-4 py-3.5 text-right whitespace-nowrap">TOTAL</th>
                </tr>
              </thead>

              {loading && (
                <tbody>
                  <tr>
                    <td colSpan={colCount} className="px-4 py-16 text-center text-gray-500">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <RefreshCw size={28} className="animate-spin text-blue-600" />
                        <p className="font-medium text-gray-600">Loading Income &amp; Expense data...</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              )}

              {!loading && !hasData && !hasSearched && (
                <tbody>
                  <tr>
                    <td colSpan={colCount} className="px-4 py-16 text-center text-gray-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Filter size={32} className="text-gray-300" />
                        <p className="text-base font-medium text-gray-600">Apply a filter to load data.</p>
                        <p className="text-xs text-gray-400">Select dates and category, then click &quot;Fetch Data&quot;.</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              )}

              {!loading && !hasData && hasSearched && (
                <tbody>
                  <tr>
                    <td colSpan={colCount} className="px-4 py-16 text-center text-gray-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <p className="text-base font-medium text-gray-600">No records match the selected filters.</p>
                        <p className="text-xs text-gray-400">Try choosing a wider date range or different category.</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              )}

              {hasData && (
                <>
                  {/* 1. INCOME SECTION */}
                  <tbody>
                    <tr className="bg-white border-b-0 border-y border-transparent">
                      <td colSpan={colCount} className="px-4 py-3 text-sm font-black text-green-700 uppercase tracking-wider relative">
                        <div className="absolute left-0 top-1 bottom-1 w-1 bg-green-500 rounded-r-md"></div>
                        <div className="flex justify-between items-center pl-2">
                          <span className="inline-flex items-center gap-2">
                            <TrendingUp size={18} className="text-green-600" />
                            INCOME
                          </span>
                          <span className="px-2 py-0.5 rounded-full border border-green-200 text-[10px] text-green-700 bg-white">
                            {Object.keys(incomeGrouped).length} Categories
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tbody>

                  {renderCategoryRows(incomeGrouped, "INCOME", true)}

                  <tbody>
                    <tr className="bg-[#1c1c1c] border-t border-[#1c1c1c]">
                      <td colSpan={showBranch ? 5 : 4} className="px-4 py-3 text-right text-sm font-bold text-white">
                        TOTAL
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{incTotals.rbl  !== 0 ? fmt(Math.abs(incTotals.rbl))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{incTotals.cash !== 0 ? fmt(Math.abs(incTotals.cash)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{incTotals.bank !== 0 ? fmt(Math.abs(incTotals.bank)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{incTotals.upi  !== 0 ? fmt(Math.abs(incTotals.upi))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-sm font-bold text-white font-mono">{fmt(Math.abs(incTotal))}</td>
                      <td className="px-4 py-3"></td>
                    </tr>
                  </tbody>

                  {/* 2. RETURNABLE INCOME (Single tab/row) */}
                  {renderCategoryRows(returnableIncomeGrouped, "RETURNABLE", false, true)}

                  {/* 3. BANK TO CASH (Single tab/row) */}
                  {renderCategoryRows(bankToCashGrouped, "BANK_CASH", true, false, true)}

                  <tbody>
                    <tr className="bg-[#1c1c1c] border-t border-[#1c1c1c]">
                      <td colSpan={showBranch ? 5 : 4} className="px-4 py-3 text-right text-sm font-bold text-white">
                        TOTAL
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{retAndBankCashTotals.rbl  !== 0 ? fmt(Math.abs(retAndBankCashTotals.rbl))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{retAndBankCashTotals.cash !== 0 ? fmt(Math.abs(retAndBankCashTotals.cash)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{retAndBankCashTotals.bank !== 0 ? fmt(Math.abs(retAndBankCashTotals.bank)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{retAndBankCashTotals.upi  !== 0 ? fmt(Math.abs(retAndBankCashTotals.upi))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-sm font-bold text-white font-mono">{fmt(Math.abs(retAndBankCashTotal))}</td>
                      <td className="px-4 py-3"></td>
                    </tr>
                    <tr className="bg-[#1c1c1c] border-t border-[#333]">
                      <td colSpan={showBranch ? 5 : 4} className="px-4 py-3 text-right text-sm font-bold text-white">
                        TOTAL INCOME
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{grandTotalIncomeTotals.rbl  !== 0 ? fmt(Math.abs(grandTotalIncomeTotals.rbl))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{grandTotalIncomeTotals.cash !== 0 ? fmt(Math.abs(grandTotalIncomeTotals.cash)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{grandTotalIncomeTotals.bank !== 0 ? fmt(Math.abs(grandTotalIncomeTotals.bank)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{grandTotalIncomeTotals.upi  !== 0 ? fmt(Math.abs(grandTotalIncomeTotals.upi))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-sm font-bold text-white font-mono">{fmt(Math.abs(grandTotalIncome))}</td>
                      <td className="px-4 py-3"></td>
                    </tr>
                  </tbody>

                  {/* 4. EXPENSES SECTION */}
                  <tbody>
                    <tr className="bg-white border-b-0 border-y border-transparent mt-4">
                      <td colSpan={colCount} className="px-4 py-3 text-sm font-black text-rose-600 uppercase tracking-wider relative">
                        <div className="absolute left-0 top-1 bottom-1 w-1 bg-rose-500 rounded-r-md"></div>
                        <div className="flex justify-between items-center pl-2">
                          <span className="inline-flex items-center gap-2">
                            <TrendingDown size={18} className="text-rose-600" />
                            EXPENSE
                          </span>
                          <span className="px-2 py-0.5 rounded-full border border-rose-200 text-[10px] text-rose-600 bg-white">
                            {Object.keys(expenseGrouped).length} Categories
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tbody>

                  {renderCategoryRows(expenseGrouped, "EXPENSE", false)}

                  <tbody>
                    <tr className="bg-[#1c1c1c] border-t border-[#1c1c1c]">
                      <td colSpan={showBranch ? 5 : 4} className="px-4 py-3 text-right text-sm font-bold text-white">
                        TOTAL
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{expTotals.rbl  !== 0 ? fmt(Math.abs(expTotals.rbl)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{expTotals.cash !== 0 ? fmt(Math.abs(expTotals.cash)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{expTotals.bank !== 0 ? fmt(Math.abs(expTotals.bank)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{expTotals.upi  !== 0 ? fmt(Math.abs(expTotals.upi)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-sm font-bold text-white font-mono">{expTotal !== 0 ? fmt(Math.abs(expTotal)) : "-"}</td>
                      <td className="px-4 py-3"></td>
                    </tr>
                  </tbody>

                  {/* 5. SECURITY REFUND (Single tab/row) */}
                  {renderCategoryRows(holdedSecRefundGrouped, "HOLDED_SEC", false, false, true)}

                  {/* 6. CASH TO BANK (Single tab/row) */}
                  {renderCategoryRows(cashToBankGrouped, "CASH_BANK", false, false, true)}

                  <tbody>
                    <tr className="bg-[#1c1c1c] border-t border-[#1c1c1c]">
                      <td colSpan={showBranch ? 5 : 4} className="px-4 py-3 text-right text-sm font-bold text-white">
                        TOTAL
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{holdedAndCashBankTotals.rbl  !== 0 ? fmt(Math.abs(holdedAndCashBankTotals.rbl))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{holdedAndCashBankTotals.cash !== 0 ? fmt(Math.abs(holdedAndCashBankTotals.cash)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{holdedAndCashBankTotals.bank !== 0 ? fmt(Math.abs(holdedAndCashBankTotals.bank)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{holdedAndCashBankTotals.upi  !== 0 ? fmt(Math.abs(holdedAndCashBankTotals.upi))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-sm font-bold text-white font-mono">{fmt(Math.abs(holdedAndCashBankTotal))}</td>
                      <td className="px-4 py-3"></td>
                    </tr>
                    <tr className="bg-[#1c1c1c] border-t border-[#333]">
                      <td colSpan={showBranch ? 5 : 4} className="px-4 py-3 text-right text-sm font-bold text-white">
                        TOTAL EXPENSES
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{grandTotalExpenseTotals.rbl  !== 0 ? fmt(Math.abs(grandTotalExpenseTotals.rbl))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{grandTotalExpenseTotals.cash !== 0 ? fmt(Math.abs(grandTotalExpenseTotals.cash)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{grandTotalExpenseTotals.bank !== 0 ? fmt(Math.abs(grandTotalExpenseTotals.bank)) : "-"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-white font-mono">{grandTotalExpenseTotals.upi  !== 0 ? fmt(Math.abs(grandTotalExpenseTotals.upi))  : "-"}</td>
                      <td className="px-4 py-3 text-right text-sm font-bold text-white font-mono">{fmt(Math.abs(grandTotalExpense))}</td>
                      <td className="px-4 py-3"></td>
                    </tr>
                  </tbody>

                  {/* 7. NET DIFFERENCE SECTION (Total Income - Total Expenses) */}
                  <tbody>
                    <tr className="bg-blue-50/90 border-t-4 border-blue-300">
                      <td colSpan={showBranch ? 5 : 4} className="px-4 py-3.5 text-right text-sm font-black text-blue-950 uppercase tracking-wider">
                        Net Difference Total:
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs font-bold text-gray-900 font-mono">{tableNetRbl  !== 0 ? fmt(tableNetRbl)  : "-"}</td>
                      <td className="px-4 py-3.5 text-right text-xs font-bold text-gray-900 font-mono">{tableNetCash !== 0 ? fmt(tableNetCash) : "-"}</td>
                      <td className="px-4 py-3.5 text-right text-xs font-bold text-gray-900 font-mono">{tableNetBank !== 0 ? fmt(tableNetBank) : "-"}</td>
                      <td className="px-4 py-3.5 text-right text-xs font-bold text-gray-900 font-mono">{tableNetUpi  !== 0 ? fmt(tableNetUpi)  : "-"}</td>
                      <td className={`px-4 py-3.5 text-right text-base font-black font-mono ${tableNetTotal >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                        {tableNetTotal >= 0 ? fmt(tableNetTotal) : `-${fmt(Math.abs(tableNetTotal))}`}
                      </td>
                      <td className="px-4 py-3.5"></td>
                    </tr>
                  </tbody>
                </>
              )}
            </table>
          </div>
        </div>
        </div>
      </div>
    </>
  );
}
