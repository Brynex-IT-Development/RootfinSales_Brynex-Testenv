import { useEffect, useState, useMemo, useRef } from "react";
import { Helmet } from "react-helmet";
import {
  Award,
  Search,
  SlidersHorizontal,
  History,
  Plus,
  RefreshCw,
  X,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import Headers from "../components/Header.jsx";
import AppSelect from "../components/AppSelect.jsx";
import useSidebar from "../hooks/useSidebar.js";
import useKeyboardFormNav from "../hooks/useKeyboardFormNav.js";
import { useActiveStores } from "../utils/storeService.js";
import { isAdminOrSuperAdmin } from "../utils/roleUtils.js";
import baseUrl from "../api/api.js";

const API_URL = (baseUrl?.baseUrl || "http://localhost:7000/").replace(/\/$/, "");

const formatINR = (val) =>
  `₹${(Number(val) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDateTime = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatDate = (d) => {
  if (!d) return "Never";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const TX_BADGE = {
  earn: { label: "Earned", bg: "bg-[#DCFCE7]", text: "text-[#15803D]" },
  redeem: { label: "Redeemed", bg: "bg-[#FDE3D9]", text: "text-[#F2572B]" },
  adjust_add: { label: "Manual Credit", bg: "bg-[#DBEAFE]", text: "text-[#1D4ED8]" },
  adjust_deduct: { label: "Manual Deduct", bg: "bg-[#FEE2E2]", text: "text-[#DC2626]" },
  expire: { label: "Expired", bg: "bg-[#F4F4F5]", text: "text-[#525252]" },
  return_reverse_earn: { label: "Return Reversal", bg: "bg-[#FEF3C7]", text: "text-[#B45309]" },
  return_restore_redeem: { label: "Return Restored", bg: "bg-[#DCFCE7]", text: "text-[#15803D]" },
};

const LoyaltyPoints = () => {
  const isSidebarOpen = useSidebar();
  const { stores } = useActiveStores();

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("rootfinuser") || "{}");
    } catch {
      return {};
    }
  }, []);

  const isAdmin =
    (currentUser?.power || "").toLowerCase() === "admin" || isAdminOrSuperAdmin(currentUser);

  const [activeTab, setActiveTab] = useState("balances"); // "balances" | "rules"
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState([]);
  const [summary, setSummary] = useState({
    totalCustomers: 0,
    totalActivePoints: 0,
    pointsLiabilityValue: 0,
    totalEarned: 0,
    totalRedeemed: 0,
    totalExpired: 0,
    pointValue: 1,
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStore, setSelectedStore] = useState(isAdmin ? "all" : currentUser?.locCode || "all");
  const [banner, setBanner] = useState(null);

  // Rules state
  const [rules, setRules] = useState({
    isEnabled: true,
    earnPointsPerUnit: 1,
    spendAmountPerUnit: 100,
    pointValue: 1,
    minRedeemPoints: 50,
    maxRedeemPercentOfBill: 50,
    expiryDays: 365,
    allowEarnOnRedeemedBill: true,
    reverseOnReturn: true,
  });
  const [savingRules, setSavingRules] = useState(false);

  // History modal
  const [selectedAccount, setSelectedAccount] = useState(null);

  // Manual Adjustment modal
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    customerPhone: "",
    customerName: "",
    adjustmentType: "add",
    points: "",
    reason: "",
  });
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [sweeping, setSweeping] = useState(false);

  const rulesFormRef = useRef(null);
  const adjustModalRef = useRef(null);

  const showToast = (type, message) => {
    setBanner({ type, message });
    setTimeout(() => setBanner(null), 4500);
  };

  const fetchLoyaltyData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      if (selectedStore && selectedStore !== "all") params.set("locCode", selectedStore);

      const res = await fetch(`${API_URL}/api/offers/loyalty/accounts?${params.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setAccounts(json.data || []);
        if (json.summary) setSummary(json.summary);
        if (json.rule) {
          setRules({
            isEnabled: json.rule.isEnabled !== false,
            earnPointsPerUnit: json.rule.earnPointsPerUnit ?? 1,
            spendAmountPerUnit: json.rule.spendAmountPerUnit ?? 100,
            pointValue: json.rule.pointValue ?? 1,
            minRedeemPoints: json.rule.minRedeemPoints ?? 50,
            maxRedeemPercentOfBill: json.rule.maxRedeemPercentOfBill ?? 50,
            expiryDays: json.rule.expiryDays ?? 365,
            allowEarnOnRedeemedBill: json.rule.allowEarnOnRedeemedBill !== false,
            reverseOnReturn: json.rule.reverseOnReturn !== false,
          });
        }
      }
    } catch (err) {
      console.error("Failed to fetch loyalty accounts:", err);
      showToast("error", "Could not load loyalty accounts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLoyaltyData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStore]);

  const handleSaveRules = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    setSavingRules(true);
    try {
      const res = await fetch(`${API_URL}/api/offers/loyalty/rules`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...rules,
          updatedBy: currentUser?.email || currentUser?.username || "admin",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Failed to save rules");
      showToast("success", "Loyalty earn & redemption rules saved successfully");
      fetchLoyaltyData();
    } catch (err) {
      showToast("error", err.message);
    } finally {
      setSavingRules(false);
    }
  };

  const handleManualAdjust = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!adjustForm.customerPhone.trim()) {
      showToast("error", "Customer phone number is required");
      return;
    }
    if (!(Number(adjustForm.points) > 0)) {
      showToast("error", "Enter points greater than 0");
      return;
    }
    if (!adjustForm.reason.trim()) {
      showToast("error", "Please enter a reason for manual adjustment");
      return;
    }

    setAdjustSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/offers/loyalty/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...adjustForm,
          points: Number(adjustForm.points),
          locCode: currentUser?.locCode || "",
          storeName: currentUser?.storeName || currentUser?.locName || "",
          createdBy: currentUser?.email || currentUser?.username || "",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Adjustment failed");
      showToast("success", json.message || "Points adjusted successfully");
      setShowAdjustModal(false);
      setAdjustForm({
        customerPhone: "",
        customerName: "",
        adjustmentType: "add",
        points: "",
        reason: "",
      });
      fetchLoyaltyData();
    } catch (err) {
      showToast("error", err.message);
    } finally {
      setAdjustSubmitting(false);
    }
  };

  const handleExpirySweep = async () => {
    setSweeping(true);
    try {
      const res = await fetch(`${API_URL}/api/offers/loyalty/expire-sweep`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Expiry sweep failed");
      showToast("success", json.message || "Expiry check completed");
      fetchLoyaltyData();
    } catch (err) {
      showToast("error", err.message);
    } finally {
      setSweeping(false);
    }
  };

  useKeyboardFormNav({
    containerRef: rulesFormRef,
    enabled: activeTab === "rules" && !showAdjustModal,
    onSave: () => handleSaveRules(),
    isSaving: savingRules,
  });

  useKeyboardFormNav({
    containerRef: adjustModalRef,
    enabled: showAdjustModal,
    onSave: () => handleManualAdjust(),
    isSaving: adjustSubmitting,
  });

  const filteredAccounts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        (a.customerName || "").toLowerCase().includes(q) ||
        (a.customerPhone || "").toLowerCase().includes(q)
    );
  }, [accounts, searchTerm]);

  const openAdjustForCustomer = (acc) => {
    setAdjustForm({
      customerPhone: acc?.customerPhone || "",
      customerName: acc?.customerName || "",
      adjustmentType: "add",
      points: "",
      reason: "",
    });
    setShowAdjustModal(true);
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#212121]">
      <Helmet>
        <title>Loyalty Points | RootFin</title>
      </Helmet>

      <Headers title="Loyalty Points" />

      <div className={`transition-all duration-300 flex flex-col ${isSidebarOpen ? "ml-[240px]" : "ml-0"}`}>
        {/* Page Header Bar */}
        <div className="bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="text-[18px] font-semibold text-[#1B1B1B]">Loyalty Points</h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-0.5 text-[11px] font-semibold ${
                rules.isEnabled ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#F4F4F5] text-[#525252]"
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${rules.isEnabled ? "bg-[#15803D]" : "bg-[#71717A]"}`} />
              {rules.isEnabled ? "Program Active" : "Paused"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExpirySweep}
              disabled={sweeping}
              className="rf-btn-secondary !py-2 !px-3.5 !text-[13px] cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              <span>{sweeping ? "Checking..." : "Run Expiry Check"}</span>
            </button>
            <button
              type="button"
              onClick={() => openAdjustForCustomer(null)}
              className="rf-btn-primary !py-2 !px-4 !text-[13px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Manual Adjustment</span>
            </button>
          </div>
        </div>

        <div className="px-6 md:px-8 py-6 space-y-5">
          {/* Status Banner */}
          {banner && (
            <div
              className={`rounded-[12px] px-4 py-3 text-[13px] font-medium flex items-center justify-between border ${
                banner.type === "error"
                  ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                  : "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]"
              }`}
            >
              <span>{banner.message}</span>
              <button type="button" onClick={() => setBanner(null)} className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Active Points Balance
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#FEF3EE] text-[#F2572B] flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#1B1B1B] tabular-nums mt-2">
                {(summary.totalActivePoints || 0).toLocaleString("en-IN")} pts
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">
                Across {summary.totalCustomers || 0} enrolled customer(s)
              </p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Points Liability
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#FEF3EE] text-[#F2572B] flex items-center justify-center text-[13px] font-bold">
                  ₹
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#F2572B] tabular-nums mt-2">
                {formatINR(summary.pointsLiabilityValue)}
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">
                At ₹{summary.pointValue || 1} per point
              </p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Total Points Earned
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#15803D] tabular-nums mt-2">
                {(summary.totalEarned || 0).toLocaleString("en-IN")} pts
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">
                Earn rate: {rules.earnPointsPerUnit} pt / ₹{rules.spendAmountPerUnit}
              </p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Redeemed &amp; Expired
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#F4F4F5] text-[#525252] flex items-center justify-center">
                  <ArrowDownRight className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#1B1B1B] tabular-nums mt-2">
                {(summary.totalRedeemed || 0).toLocaleString("en-IN")} pts
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">
                Expired: {(summary.totalExpired || 0).toLocaleString("en-IN")} pts
              </p>
            </div>
          </div>

          {/* Segmented Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex bg-[#F0F1F3] rounded-full p-1 items-center gap-0.5">
              <button
                type="button"
                onClick={() => setActiveTab("balances")}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "balances"
                    ? "bg-[#1B1B1B] text-white shadow-xs"
                    : "text-[#212121] hover:bg-[#E5E7EB]"
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Customer Balances &amp; History</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("rules")}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "rules"
                    ? "bg-[#1B1B1B] text-white shadow-xs"
                    : "text-[#212121] hover:bg-[#E5E7EB]"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Earn &amp; Redemption Rules</span>
              </button>
            </div>

            {activeTab === "balances" && (
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#8A8A8A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search phone or customer..."
                    className="rf-input !pl-9 !h-[40px] !w-[240px] bg-white"
                  />
                </div>
                {isAdmin && (
                  <div className="w-[180px]">
                    <AppSelect
                      value={selectedStore}
                      onChange={(e) => setSelectedStore(e.target.value)}
                      className="rf-input !h-[40px] bg-white"
                    >
                      <option value="all">All Stores</option>
                      {stores.map((s) => (
                        <option key={s.locCode} value={s.locCode}>
                          {s.locName || s.name}
                        </option>
                      ))}
                    </AppSelect>
                  </div>
                )}
                <button
                  type="button"
                  onClick={fetchLoyaltyData}
                  className="h-[40px] w-[40px] rounded-[10px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] flex items-center justify-center cursor-pointer"
                  title="Refresh"
                >
                  <RefreshCw className={`w-4 h-4 text-[#525252] ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>
            )}
          </div>

          {/* TAB 1: Customer Balances Table */}
          {activeTab === "balances" && (
            <div className="bg-white rounded-[12px] border border-[#E5E5E5] overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left border-collapse">
                  <thead className="bg-[#1B1B1B] text-white">
                    <tr>
                      <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Customer</th>
                      <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Phone</th>
                      <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Store</th>
                      <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Balance (Pts)</th>
                      <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Value (₹)</th>
                      <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Earned</th>
                      <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Redeemed</th>
                      <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Last Activity</th>
                      <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-[#F0F0F0] text-[13px]">
                    {loading ? (
                      <tr>
                        <td colSpan={9} className="py-14 text-center text-[#8A8A8A]">
                          Loading customer loyalty accounts...
                        </td>
                      </tr>
                    ) : filteredAccounts.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-14 text-center text-[#8A8A8A]">
                          No loyalty accounts found. Points are created automatically when invoices are billed with a customer phone number, or via Manual Adjustment.
                        </td>
                      </tr>
                    ) : (
                      filteredAccounts.map((acc) => (
                        <tr key={acc._id} className="hover:bg-[#FEF3EE]/60 transition-colors">
                          <td className="py-3.5 px-4 font-medium text-[#212121]">
                            {acc.customerName || "Walk-in Customer"}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[#525252]">{acc.customerPhone}</td>
                          <td className="py-3.5 px-4 text-[#6A6A6A]">{acc.storeName || acc.locCode || "—"}</td>
                          <td className="py-3.5 px-4 text-right font-bold text-[#F2572B] tabular-nums">
                            {(acc.pointsBalance || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-[#1B1B1B] tabular-nums">
                            {formatINR(acc.pointsValue)}
                          </td>
                          <td className="py-3.5 px-4 text-right text-[#15803D] tabular-nums">
                            +{(acc.totalEarned || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 text-right text-[#6A6A6A] tabular-nums">
                            {(acc.totalRedeemed || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 text-[#6A6A6A] text-[12px]">
                            {formatDateTime(acc.lastActivityAt)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedAccount(acc)}
                                className="px-2.5 py-1 rounded-[8px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] text-[12px] font-medium text-[#212121] cursor-pointer"
                              >
                                History ({acc.transactionCount || 0})
                              </button>
                              <button
                                type="button"
                                onClick={() => openAdjustForCustomer(acc)}
                                className="px-2.5 py-1 rounded-[8px] bg-[#FEF3EE] hover:bg-[#FDE3D9] text-[12px] font-semibold text-[#F2572B] cursor-pointer"
                              >
                                Adjust
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: Earn & Redemption Rules */}
          {activeTab === "rules" && (
            <form
              ref={rulesFormRef}
              onSubmit={handleSaveRules}
              className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-6 space-y-6 max-w-4xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#EFEFEF]">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#1B1B1B]">
                    Loyalty Program Configuration
                  </h2>
                  <p className="text-[12px] text-[#8A8A8A] mt-0.5">
                    Configure how customers earn, redeem, and expire points across all stores.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rules.isEnabled}
                    onChange={(e) => setRules((r) => ({ ...r, isEnabled: e.target.checked }))}
                    className="w-4 h-4 accent-[#F2572B] cursor-pointer"
                  />
                  <span className="text-[13px] font-semibold text-[#212121]">Enable Loyalty Program</span>
                </label>
              </div>

              {/* Earn Rules */}
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F2572B] mb-3">
                  Earn Rules
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rf-form-field !mb-0">
                    <label className="rf-field-label">Points Earned per Spend Unit</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={rules.earnPointsPerUnit}
                      onChange={(e) => setRules((r) => ({ ...r, earnPointsPerUnit: Number(e.target.value) }))}
                      className="rf-input !h-[42px] bg-white"
                    />
                  </div>
                  <div className="rf-form-field !mb-0">
                    <label className="rf-field-label">Amount Spent Unit (₹)</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={rules.spendAmountPerUnit}
                      onChange={(e) => setRules((r) => ({ ...r, spendAmountPerUnit: Number(e.target.value) }))}
                      className="rf-input !h-[42px] bg-white"
                    />
                  </div>
                </div>
                <p className="text-[12px] text-[#6A6A6A] mt-2">
                  Preview: Customer earns <strong>{rules.earnPointsPerUnit || 0} point(s)</strong> for every{" "}
                  <strong>₹{rules.spendAmountPerUnit || 100}</strong> spent (e.g., ₹2,500 bill earns{" "}
                  <strong>
                    {Math.floor(2500 / Math.max(1, Number(rules.spendAmountPerUnit) || 100)) *
                      (Number(rules.earnPointsPerUnit) || 0)}{" "}
                    pts
                  </strong>
                  ).
                </p>
              </div>

              {/* Redemption Rules */}
              <div className="pt-4 border-t border-[#EFEFEF]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F2572B] mb-3">
                  Redemption &amp; Expiry Rules
                </p>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="rf-form-field !mb-0">
                    <label className="rf-field-label">Point Value (₹ per pt)</label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={rules.pointValue}
                      onChange={(e) => setRules((r) => ({ ...r, pointValue: Number(e.target.value) }))}
                      className="rf-input !h-[42px] bg-white"
                    />
                  </div>
                  <div className="rf-form-field !mb-0">
                    <label className="rf-field-label">Minimum Redeem (Pts)</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={rules.minRedeemPoints}
                      onChange={(e) => setRules((r) => ({ ...r, minRedeemPoints: Number(e.target.value) }))}
                      className="rf-input !h-[42px] bg-white"
                    />
                  </div>
                  <div className="rf-form-field !mb-0">
                    <label className="rf-field-label">Max Redeem (% of Bill)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={rules.maxRedeemPercentOfBill}
                      onChange={(e) =>
                        setRules((r) => ({ ...r, maxRedeemPercentOfBill: Number(e.target.value) }))
                      }
                      className="rf-input !h-[42px] bg-white"
                    />
                  </div>
                  <div className="rf-form-field !mb-0">
                    <label className="rf-field-label">Expiry Days (0 = Never)</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={rules.expiryDays}
                      onChange={(e) => setRules((r) => ({ ...r, expiryDays: Number(e.target.value) }))}
                      className="rf-input !h-[42px] bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Return & Billing Policies */}
              <div className="pt-4 border-t border-[#EFEFEF] space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F2572B]">
                  Invoice &amp; Return Policy
                </p>
                <label className="flex items-center gap-2.5 text-[13px] text-[#212121] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rules.allowEarnOnRedeemedBill}
                    onChange={(e) =>
                      setRules((r) => ({ ...r, allowEarnOnRedeemedBill: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#F2572B] cursor-pointer"
                  />
                  <span>Allow customers to earn points on the remaining paid amount when redeeming points</span>
                </label>
                <label className="flex items-center gap-2.5 text-[13px] text-[#212121] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rules.reverseOnReturn}
                    onChange={(e) => setRules((r) => ({ ...r, reverseOnReturn: e.target.checked }))}
                    className="w-4 h-4 accent-[#F2572B] cursor-pointer"
                  />
                  <span>Automatically reverse earned points and restore redeemed points on invoice returns</span>
                </label>
              </div>

              <div className="pt-4 border-t border-[#EFEFEF] flex justify-end">
                <button
                  type="submit"
                  disabled={savingRules}
                  className="rf-btn-primary !px-6 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{savingRules ? "Saving..." : "Save Rules"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Customer Transaction History Modal */}
      {selectedAccount && (
        <div
          data-kb-modal="true"
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1B1B1B]">
                  {selectedAccount.customerName || "Customer"} — Points History
                </h2>
                <p className="text-[12px] text-[#6A6A6A] mt-0.5">
                  Phone: <span className="font-mono">{selectedAccount.customerPhone}</span> · Balance:{" "}
                  <strong className="text-[#F2572B]">{selectedAccount.pointsBalance} pts</strong> (
                  {formatINR(selectedAccount.pointsValue)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                className="p-1.5 rounded-lg hover:bg-[#F4F4F5] text-[#525252] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[#1B1B1B] text-white sticky top-0">
                  <tr>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase">Date</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase">Type</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase text-right">Points</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase text-right">Balance After</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase">Invoice / Expiry</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0]">
                  {(selectedAccount.transactions || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#8A8A8A]">
                        No point transactions yet.
                      </td>
                    </tr>
                  ) : (
                    selectedAccount.transactions.map((tx, idx) => {
                      const badge = TX_BADGE[tx.type] || {
                        label: tx.type,
                        bg: "bg-[#F4F4F5]",
                        text: "text-[#525252]",
                      };
                      const isPositive = (Number(tx.pointsDelta) || 0) >= 0;
                      return (
                        <tr key={tx._id || idx} className="hover:bg-[#FEF3EE]/50">
                          <td className="py-3 px-4 text-[12px] text-[#525252] whitespace-nowrap">
                            {formatDateTime(tx.createdAt)}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-block rounded-[6px] px-2 py-0.5 text-[11px] font-semibold ${badge.bg} ${badge.text}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-bold tabular-nums ${
                              isPositive ? "text-[#15803D]" : "text-[#DC2626]"
                            }`}
                          >
                            {isPositive ? `+${tx.points}` : `-${tx.points}`}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-[#1B1B1B] tabular-nums">
                            {tx.balanceAfter}
                          </td>
                          <td className="py-3 px-4 text-[12px] text-[#6A6A6A]">
                            {tx.invoiceNumber && <div className="font-mono text-[#212121]">{tx.invoiceNumber}</div>}
                            {tx.expiresAt && <div>Exp: {formatDate(tx.expiresAt)}</div>}
                          </td>
                          <td className="py-3 px-4 text-[12px] text-[#525252]">{tx.reason || "—"}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Manual Points Adjustment Modal */}
      {showAdjustModal && (
        <div
          data-kb-modal="true"
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <form
            ref={adjustModalRef}
            onSubmit={handleManualAdjust}
            className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#1B1B1B]">Manual Points Adjustment</h2>
              <button
                type="button"
                onClick={() => setShowAdjustModal(false)}
                className="p-1 rounded-lg hover:bg-[#F4F4F5] text-[#525252] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rf-form-field !mb-0">
                <label className="rf-field-label">Customer Phone *</label>
                <input
                  type="text"
                  value={adjustForm.customerPhone}
                  onChange={(e) => setAdjustForm((f) => ({ ...f, customerPhone: e.target.value }))}
                  placeholder="10-digit mobile number"
                  className="rf-input !h-[42px]"
                  required
                />
              </div>

              <div className="rf-form-field !mb-0">
                <label className="rf-field-label">Customer Name</label>
                <input
                  type="text"
                  value={adjustForm.customerName}
                  onChange={(e) => setAdjustForm((f) => ({ ...f, customerName: e.target.value }))}
                  placeholder="Customer full name"
                  className="rf-input !h-[42px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Action *</label>
                  <AppSelect
                    value={adjustForm.adjustmentType}
                    onChange={(e) => setAdjustForm((f) => ({ ...f, adjustmentType: e.target.value }))}
                    className="rf-input !h-[42px] bg-white"
                  >
                    <option value="add">Add Points (+)</option>
                    <option value="deduct">Deduct Points (-)</option>
                  </AppSelect>
                </div>

                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Points *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={adjustForm.points}
                    onChange={(e) => setAdjustForm((f) => ({ ...f, points: e.target.value }))}
                    placeholder="e.g. 100"
                    className="rf-input !h-[42px]"
                    required
                  />
                </div>
              </div>

              <div className="rf-form-field !mb-0">
                <label className="rf-field-label">Reason (Required) *</label>
                <textarea
                  rows={3}
                  value={adjustForm.reason}
                  onChange={(e) => setAdjustForm((f) => ({ ...f, reason: e.target.value }))}
                  placeholder="Explain why points are being added or deducted..."
                  className="rf-input !h-auto py-2.5"
                  required
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowAdjustModal(false)}
                className="rf-btn-cancel cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjustSubmitting}
                className="rf-btn-primary cursor-pointer"
              >
                {adjustSubmitting ? "Saving..." : "Apply Adjustment"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default LoyaltyPoints;
