import { useEffect, useState, useMemo, useRef } from "react";
import { Helmet } from "react-helmet";
import {
  Gift,
  Plus,
  Search,
  RefreshCw,
  Copy,
  Check,
  X,
  CreditCard,
  ShieldCheck,
  Wallet,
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

const formatDate = (d) => {
  if (!d) return "No Expiry";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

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

const STATUS_STYLE = {
  active: { label: "Active", bg: "bg-[#DCFCE7]", text: "text-[#15803D]", dot: "bg-[#15803D]" },
  partially_used: { label: "Partially Used", bg: "bg-[#FDE3D9]", text: "text-[#F2572B]", dot: "bg-[#F2572B]" },
  redeemed: { label: "Redeemed", bg: "bg-[#F4F4F5]", text: "text-[#525252]", dot: "bg-[#71717A]" },
  expired: { label: "Expired", bg: "bg-[#FEE2E2]", text: "text-[#DC2626]", dot: "bg-[#DC2626]" },
  inactive: { label: "Inactive", bg: "bg-[#F4F4F5]", text: "text-[#71717A]", dot: "bg-[#A1A1AA]" },
};

const generatePreviewCode = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const seg = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `GC-${seg()}-${seg()}`;
};

const GiftCards = () => {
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

  const [cards, setCards] = useState([]);
  const [summary, setSummary] = useState({
    totalCards: 0,
    activeCards: 0,
    totalSoldValue: 0,
    totalActiveLiability: 0,
    totalRedeemedValue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedStore, setSelectedStore] = useState(isAdmin ? "all" : currentUser?.locCode || "all");
  const [banner, setBanner] = useState(null);
  const [copiedCode, setCopiedCode] = useState("");

  // Quick Balance Checker
  const [lookupCode, setLookupCode] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState("");

  // Create & Sell Gift Card Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    code: generatePreviewCode(),
    initialValue: "",
    customerName: "",
    customerPhone: "",
    paymentMethod: "cash",
    locCode: currentUser?.locCode || "",
    expiryDate: "",
    notes: "",
    activateImmediately: true,
  });
  const [creating, setCreating] = useState(false);

  // History Modal
  const [selectedCard, setSelectedCard] = useState(null);
  const createModalRef = useRef(null);

  const showToast = (type, message) => {
    setBanner({ type, message });
    setTimeout(() => setBanner(null), 4500);
  };

  const fetchGiftCards = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (selectedStore && selectedStore !== "all") params.set("locCode", selectedStore);
      if (searchTerm.trim()) params.set("search", searchTerm.trim());

      const res = await fetch(`${API_URL}/api/offers/gift-cards?${params.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setCards(json.data || []);
        if (json.summary) setSummary(json.summary);
      }
    } catch (err) {
      console.error("Failed to load gift cards:", err);
      showToast("error", "Could not load gift cards");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGiftCards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, selectedStore]);

  const handleCreateGiftCard = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!(Number(createForm.initialValue) > 0)) {
      showToast("error", "Enter a gift card value greater than ₹0");
      return;
    }

    setCreating(true);
    try {
      const targetLoc = createForm.locCode || currentUser?.locCode || stores[0]?.locCode || "001";
      const storeObj = stores.find((s) => s.locCode === targetLoc);
      const res = await fetch(`${API_URL}/api/offers/gift-cards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...createForm,
          initialValue: Number(createForm.initialValue),
          locCode: targetLoc,
          issuedStore: storeObj?.locName || storeObj?.name || currentUser?.storeName || "",
          expiryDate: createForm.expiryDate || null,
          createdBy: currentUser?.email || currentUser?.username || "",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Failed to create gift card");

      showToast("success", json.message || "Gift card issued and recorded as liability");
      setShowCreateModal(false);
      setCreateForm({
        code: generatePreviewCode(),
        initialValue: "",
        customerName: "",
        customerPhone: "",
        paymentMethod: "cash",
        locCode: currentUser?.locCode || "",
        expiryDate: "",
        notes: "",
        activateImmediately: true,
      });
      fetchGiftCards();
    } catch (err) {
      showToast("error", err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (card) => {
    const nextStatus = card.status === "inactive" ? "active" : "inactive";
    try {
      const res = await fetch(`${API_URL}/api/offers/gift-cards/${card._id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          createdBy: currentUser?.email || currentUser?.username || "",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Failed to update status");
      showToast("success", `Gift card ${card.code} ${nextStatus === "active" ? "activated" : "deactivated"}`);
      fetchGiftCards();
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleBalanceLookup = async (e) => {
    e.preventDefault();
    const code = lookupCode.trim().toUpperCase();
    if (!code) return;
    setLookupLoading(true);
    setLookupError("");
    setLookupResult(null);
    try {
      const res = await fetch(`${API_URL}/api/offers/gift-cards/lookup?code=${encodeURIComponent(code)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setLookupError(json.message || "Gift card not found");
      } else {
        setLookupResult(json.data);
      }
    } catch {
      setLookupError("Failed to check gift card balance");
    } finally {
      setLookupLoading(false);
    }
  };

  const copyCode = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(""), 1800);
  };

  useKeyboardFormNav({
    containerRef: createModalRef,
    enabled: showCreateModal,
    onSave: () => handleCreateGiftCard(),
    isSaving: creating,
  });

  const filteredCards = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        (c.code || "").toLowerCase().includes(q) ||
        (c.customerName || "").toLowerCase().includes(q) ||
        (c.customerPhone || "").toLowerCase().includes(q)
    );
  }, [cards, searchTerm]);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#212121]">
      <Helmet>
        <title>Gift Cards | RootFin</title>
      </Helmet>

      <Headers title="Gift Cards" />

      <div className={`transition-all duration-300 flex flex-col ${isSidebarOpen ? "ml-[240px]" : "ml-0"}`}>
        {/* Page Header Bar */}
        <div className="bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[18px] font-semibold text-[#1B1B1B]">Gift Cards</h1>
          <button
            type="button"
            onClick={() => {
              setCreateForm((f) => ({ ...f, code: generatePreviewCode() }));
              setShowCreateModal(true);
            }}
            className="rf-btn-primary !py-2 !px-4 !text-[13px] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create &amp; Sell Gift Card</span>
          </button>
        </div>

        <div className="px-6 md:px-8 py-6 space-y-5">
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
                  Active Liability
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#FEF3EE] text-[#F2572B] flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#F2572B] tabular-nums mt-2">
                {formatINR(summary.totalActiveLiability)}
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">Unredeemed balance on active cards</p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Total Sold Value
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#1B1B1B] tabular-nums mt-2">
                {formatINR(summary.totalSoldValue)}
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">{summary.totalCards || 0} card(s) issued</p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Total Redeemed
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#15803D] tabular-nums mt-2">
                {formatINR(summary.totalRedeemedValue)}
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">Applied across invoices</p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Active Cards
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#FEF3EE] text-[#F2572B] flex items-center justify-center">
                  <Gift className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#1B1B1B] tabular-nums mt-2">
                {summary.activeCards || 0}
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">Ready for redemption</p>
            </div>
          </div>

          {/* Quick Check Balance Card */}
          <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#F2572B] mb-2.5">
              Quick Balance Check
            </p>
            <form onSubmit={handleBalanceLookup} className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                placeholder="Enter gift card code (e.g. GC-XXXX-XXXX)"
                className="rf-input !h-[40px] !w-[280px] uppercase font-mono"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="rf-btn-primary !h-[40px] !px-5 !text-[13px] cursor-pointer"
              >
                {lookupLoading ? "Checking..." : "Check Balance"}
              </button>
              {lookupError && <span className="text-[13px] text-[#DC2626] font-medium">{lookupError}</span>}
              {lookupResult && (
                <div className="flex flex-wrap items-center gap-4 bg-[#FAFAFA] border border-[#E5E5E5] rounded-[10px] px-4 py-2 text-[13px]">
                  <span className="font-mono font-bold text-[#1B1B1B]">{lookupResult.code}</span>
                  <span>
                    Balance: <strong className="text-[#15803D]">{formatINR(lookupResult.balance)}</strong> /{" "}
                    {formatINR(lookupResult.initialValue)}
                  </span>
                  <span className="text-[#6A6A6A]">Expiry: {formatDate(lookupResult.expiryDate)}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedCard(lookupResult)}
                    className="text-[#F2572B] font-semibold hover:underline cursor-pointer"
                  >
                    View History
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex bg-[#F0F1F3] rounded-full p-1 items-center gap-0.5 flex-wrap">
              {[
                { key: "all", label: "All" },
                { key: "active", label: "Active" },
                { key: "partially_used", label: "Partially Used" },
                { key: "redeemed", label: "Redeemed" },
                { key: "expired", label: "Expired" },
                { key: "inactive", label: "Inactive" },
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    statusFilter === st.key
                      ? "bg-[#1B1B1B] text-white shadow-xs"
                      : "text-[#212121] hover:bg-[#E5E7EB]"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8A8A8A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search code or customer..."
                  className="rf-input !pl-9 !h-[40px] !w-[230px] bg-white"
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
                onClick={fetchGiftCards}
                className="h-[40px] w-[40px] rounded-[10px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] flex items-center justify-center cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`w-4 h-4 text-[#525252] ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {/* Gift Cards Table */}
          <div className="bg-white rounded-[12px] border border-[#E5E5E5] overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left border-collapse">
                <thead className="bg-[#1B1B1B] text-white">
                  <tr>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Card Code</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Customer</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Initial Value</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Balance</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-center">Payment</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Issued Store</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Expiry</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-center">Status</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-[#F0F0F0] text-[13px]">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="py-14 text-center text-[#8A8A8A]">
                        Loading gift cards...
                      </td>
                    </tr>
                  ) : filteredCards.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-14 text-center text-[#8A8A8A]">
                        No gift cards found. Click &ldquo;Create &amp; Sell Gift Card&rdquo; to issue one.
                      </td>
                    </tr>
                  ) : (
                    filteredCards.map((card) => {
                      const st = STATUS_STYLE[card.status] || STATUS_STYLE.inactive;
                      const canToggle = !["redeemed", "expired"].includes(card.status);
                      return (
                        <tr key={card._id} className="hover:bg-[#FEF3EE]/60 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="inline-flex items-center gap-2">
                              <span className="font-mono font-semibold text-[#1B1B1B]">{card.code}</span>
                              <button
                                type="button"
                                onClick={() => copyCode(card.code)}
                                className="text-[#8A8A8A] hover:text-[#F2572B] cursor-pointer"
                                title="Copy code"
                              >
                                {copiedCode === card.code ? (
                                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-[#212121]">{card.customerName || "Walk-in"}</div>
                            {card.customerPhone && (
                              <div className="text-[11px] text-[#8A8A8A] font-mono">{card.customerPhone}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-medium text-[#525252] tabular-nums">
                            {formatINR(card.initialValue)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-[#1B1B1B] tabular-nums">
                            {formatINR(card.balance)}
                          </td>
                          <td className="py-3.5 px-4 text-center uppercase text-[11px] font-semibold text-[#525252]">
                            {card.paymentMethod || "cash"}
                          </td>
                          <td className="py-3.5 px-4 text-[#6A6A6A]">{card.issuedStore || card.locCode || "—"}</td>
                          <td className="py-3.5 px-4 text-[#6A6A6A] text-[12px]">{formatDate(card.expiryDate)}</td>
                          <td className="py-3.5 px-4 text-center">
                            <span className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[11px] font-semibold ${st.bg} ${st.text}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                              {st.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedCard(card)}
                                className="px-2.5 py-1 rounded-[8px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] text-[12px] font-medium text-[#212121] cursor-pointer"
                              >
                                History
                              </button>
                              {canToggle && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(card)}
                                  className={`px-2.5 py-1 rounded-[8px] text-[12px] font-semibold cursor-pointer ${
                                    card.status === "inactive"
                                      ? "bg-[#DCFCE7] text-[#15803D] hover:bg-[#BBF7D0]"
                                      : "bg-[#F4F4F5] text-[#525252] hover:bg-[#E4E4E7]"
                                  }`}
                                >
                                  {card.status === "inactive" ? "Activate" : "Deactivate"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Create & Sell Gift Card Modal */}
      {showCreateModal && (
        <div
          data-kb-modal="true"
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <form
            ref={createModalRef}
            onSubmit={handleCreateGiftCard}
            className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1B1B1B]">Create &amp; Sell Gift Card</h2>
                <p className="text-[12px] text-[#8A8A8A]">
                  Sale is automatically recorded as Gift Card Liability in Daybook &amp; Ledgers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg hover:bg-[#F4F4F5] text-[#525252] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Unique Card Code *</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={createForm.code}
                      onChange={(e) => setCreateForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                      className="rf-input !h-[42px] font-mono uppercase flex-1"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setCreateForm((f) => ({ ...f, code: generatePreviewCode() }))}
                      className="h-[42px] px-2.5 rounded-[10px] border border-[#E5E5E5] hover:bg-[#F7F7F7] text-[#525252] cursor-pointer"
                      title="Generate new code"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Card Value (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={createForm.initialValue}
                    onChange={(e) => setCreateForm((f) => ({ ...f, initialValue: e.target.value }))}
                    placeholder="e.g. 2000"
                    className="rf-input !h-[42px]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Customer Name</label>
                  <input
                    type="text"
                    value={createForm.customerName}
                    onChange={(e) => setCreateForm((f) => ({ ...f, customerName: e.target.value }))}
                    placeholder="Buyer / recipient name"
                    className="rf-input !h-[42px]"
                  />
                </div>
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Customer Phone</label>
                  <input
                    type="text"
                    value={createForm.customerPhone}
                    onChange={(e) => setCreateForm((f) => ({ ...f, customerPhone: e.target.value }))}
                    placeholder="10-digit mobile"
                    className="rf-input !h-[42px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Payment Method</label>
                  <AppSelect
                    value={createForm.paymentMethod}
                    onChange={(e) => setCreateForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                    className="rf-input !h-[42px] bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank">Card / Bank</option>
                  </AppSelect>
                </div>

                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Store</label>
                  <AppSelect
                    value={createForm.locCode || stores[0]?.locCode || ""}
                    onChange={(e) => setCreateForm((f) => ({ ...f, locCode: e.target.value }))}
                    className="rf-input !h-[42px] bg-white"
                    disabled={!isAdmin && Boolean(currentUser?.locCode)}
                  >
                    {stores.map((s) => (
                      <option key={s.locCode} value={s.locCode}>
                        {s.locName || s.name}
                      </option>
                    ))}
                  </AppSelect>
                </div>

                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Expiry Date</label>
                  <input
                    type="date"
                    value={createForm.expiryDate}
                    onChange={(e) => setCreateForm((f) => ({ ...f, expiryDate: e.target.value }))}
                    className="rf-input !h-[42px]"
                  />
                </div>
              </div>

              <div className="rf-form-field !mb-0">
                <label className="rf-field-label">Notes</label>
                <input
                  type="text"
                  value={createForm.notes}
                  onChange={(e) => setCreateForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Optional occasion or notes..."
                  className="rf-input !h-[42px]"
                />
              </div>

              <label className="flex items-center gap-2 text-[13px] text-[#212121] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createForm.activateImmediately}
                  onChange={(e) => setCreateForm((f) => ({ ...f, activateImmediately: e.target.checked }))}
                  className="w-4 h-4 accent-[#F2572B] cursor-pointer"
                />
                <span>Activate gift card immediately upon issue</span>
              </label>
            </div>

            <div className="px-6 py-4 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rf-btn-cancel cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" disabled={creating} className="rf-btn-primary cursor-pointer">
                {creating ? "Creating..." : "Issue Gift Card"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Gift Card History Modal */}
      {selectedCard && (
        <div
          data-kb-modal="true"
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1B1B1B] font-mono">
                  {selectedCard.code} — Transaction History
                </h2>
                <p className="text-[12px] text-[#6A6A6A] mt-0.5">
                  Initial: {formatINR(selectedCard.initialValue)} · Remaining:{" "}
                  <strong className="text-[#F2572B]">{formatINR(selectedCard.balance)}</strong> · Expiry:{" "}
                  {formatDate(selectedCard.expiryDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCard(null)}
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
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase">Action</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase text-right">Amount</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase text-right">Balance After</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase">Invoice / Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0]">
                  {(selectedCard.transactions || []).map((tx, idx) => (
                    <tr key={tx._id || idx} className="hover:bg-[#FEF3EE]/50">
                      <td className="py-3 px-4 text-[12px] text-[#525252] whitespace-nowrap">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td className="py-3 px-4 capitalize font-medium text-[#212121]">
                        {String(tx.type || "").replace("_", " ")}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-bold tabular-nums ${
                          tx.type === "redeem" ? "text-[#DC2626]" : "text-[#15803D]"
                        }`}
                      >
                        {tx.amount > 0 ? `${tx.type === "redeem" ? "-" : "+"}${formatINR(tx.amount)}` : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">
                        {formatINR(tx.balanceAfter)}
                      </td>
                      <td className="py-3 px-4 text-[12px] text-[#525252]">
                        {tx.invoiceNumber && <div className="font-mono text-[#1B1B1B]">{tx.invoiceNumber}</div>}
                        <div>{tx.reason || "—"}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GiftCards;
