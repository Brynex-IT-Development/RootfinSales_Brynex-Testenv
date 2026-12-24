import { useEffect, useState, useMemo, useRef } from "react";
import { Helmet } from "react-helmet";
import {
  Ticket,
  Plus,
  Layers,
  Search,
  RefreshCw,
  Copy,
  Check,
  Trash2,
  Download,
  X,
  Percent,
  Tag,
} from "lucide-react";
import Headers from "../components/Header.jsx";
import AppSelect from "../components/AppSelect.jsx";
import useSidebar from "../hooks/useSidebar.js";
import useKeyboardFormNav from "../hooks/useKeyboardFormNav.js";
import { useActiveStores } from "../utils/storeService.js";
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
  used: { label: "Used", bg: "bg-[#F4F4F5]", text: "text-[#525252]", dot: "bg-[#71717A]" },
  expired: { label: "Expired", bg: "bg-[#FEE2E2]", text: "text-[#DC2626]", dot: "bg-[#DC2626]" },
  inactive: { label: "Inactive", bg: "bg-[#FEF3C7]", text: "text-[#B45309]", dot: "bg-[#D97706]" },
};

const defaultForm = () => ({
  code: "",
  prefix: "FEST",
  bulkCount: 10,
  name: "",
  batchName: "",
  discountType: "fixed",
  discountValue: "",
  maxDiscountAmount: "",
  minBillAmount: "0",
  validFrom: new Date().toISOString().split("T")[0],
  validUntil: "",
  usageLimit: "1",
  allStores: true,
  selectedStores: [],
  categoriesText: "",
  itemsText: "",
  notes: "",
});

const Vouchers = () => {
  const isSidebarOpen = useSidebar();
  const { stores } = useActiveStores();

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("rootfinuser") || "{}");
    } catch {
      return {};
    }
  }, []);

  const [vouchers, setVouchers] = useState([]);
  const [summary, setSummary] = useState({
    totalVouchers: 0,
    activeVouchers: 0,
    usedVouchers: 0,
    expiredVouchers: 0,
    totalRedemptions: 0,
    totalDiscountGiven: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [banner, setBanner] = useState(null);
  const [copiedCode, setCopiedCode] = useState("");

  // Create modal ("single" | "bulk")
  const [modalMode, setModalMode] = useState(null);
  const [form, setForm] = useState(defaultForm());
  const [submitting, setSubmitting] = useState(false);
  const [lastBulkCreated, setLastBulkCreated] = useState([]);

  // Redemption history modal
  const [selectedVoucher, setSelectedVoucher] = useState(null);

  const modalRef = useRef(null);

  const showToast = (type, message) => {
    setBanner({ type, message });
    setTimeout(() => setBanner(null), 5000);
  };

  const fetchVouchers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (typeFilter !== "all") params.set("discountType", typeFilter);
      if (searchTerm.trim()) params.set("search", searchTerm.trim());

      const res = await fetch(`${API_URL}/api/offers/vouchers?${params.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setVouchers(json.data || []);
        if (json.summary) setSummary(json.summary);
      }
    } catch (err) {
      console.error("Failed to fetch vouchers:", err);
      showToast("error", "Could not load vouchers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVouchers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, typeFilter]);

  const handleSaveVoucher = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!form.name.trim()) {
      showToast("error", "Voucher name is required");
      return;
    }
    if (!(Number(form.discountValue) > 0)) {
      showToast("error", "Discount value must be greater than 0");
      return;
    }

    setSubmitting(true);
    try {
      const applicableStores = form.allStores ? [] : form.selectedStores;
      const applicableCategories = form.categoriesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const applicableItems = form.itemsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        name: form.name.trim(),
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        maxDiscountAmount: Number(form.maxDiscountAmount) || 0,
        minBillAmount: Number(form.minBillAmount) || 0,
        validFrom: form.validFrom || null,
        validUntil: form.validUntil || null,
        usageLimit: Number(form.usageLimit) || 0,
        applicableStores,
        applicableCategories,
        applicableItems,
        notes: form.notes.trim(),
        locCode: currentUser?.locCode || "",
        createdBy: currentUser?.email || currentUser?.username || "",
      };

      const isBulk = modalMode === "bulk";
      if (isBulk) {
        payload.prefix = form.prefix.trim().toUpperCase() || "VCH";
        payload.count = Number(form.bulkCount) || 10;
        payload.batchName = form.batchName.trim() || form.name.trim();
      } else {
        payload.code = form.code.trim().toUpperCase();
      }

      const res = await fetch(
        `${API_URL}/api/offers/vouchers${isBulk ? "/bulk" : ""}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Failed to save voucher");

      if (isBulk && Array.isArray(json.data)) {
        setLastBulkCreated(json.data);
      } else {
        setLastBulkCreated([]);
      }
      showToast("success", json.message || "Voucher created");
      setModalMode(null);
      setForm(defaultForm());
      fetchVouchers();
    } catch (err) {
      showToast("error", err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (voucher) => {
    const nextStatus = voucher.status === "inactive" ? "active" : "inactive";
    try {
      const res = await fetch(`${API_URL}/api/offers/vouchers/${voucher._id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Status update failed");
      showToast("success", `Voucher ${voucher.code} set to ${nextStatus}`);
      fetchVouchers();
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleDeleteVoucher = async (voucher) => {
    if (!window.confirm(`Delete unused voucher ${voucher.code}?`)) return;
    try {
      const res = await fetch(`${API_URL}/api/offers/vouchers/${voucher._id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Delete failed");
      showToast("success", `Voucher ${voucher.code} deleted`);
      fetchVouchers();
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const exportCsv = (list, filename = "vouchers.csv") => {
    if (!list.length) return;
    const headers = [
      "Code",
      "Name",
      "Batch",
      "Discount Type",
      "Discount Value",
      "Max Cap",
      "Min Bill",
      "Usage Limit",
      "Used Count",
      "Valid From",
      "Valid Until",
      "Status",
    ];
    const rows = list.map((v) => [
      v.code,
      `"${String(v.name || "").replace(/"/g, '""')}"`,
      `"${String(v.batchName || "").replace(/"/g, '""')}"`,
      v.discountType,
      v.discountValue,
      v.maxDiscountAmount || 0,
      v.minBillAmount || 0,
      v.usageLimit === 0 ? "Unlimited" : v.usageLimit,
      v.usedCount || 0,
      v.validFrom ? new Date(v.validFrom).toISOString().slice(0, 10) : "",
      v.validUntil ? new Date(v.validUntil).toISOString().slice(0, 10) : "",
      v.status,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyCode = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(""), 1800);
  };

  useKeyboardFormNav({
    containerRef: modalRef,
    enabled: Boolean(modalMode),
    onSave: () => handleSaveVoucher(),
    isSaving: submitting,
  });

  const filteredVouchers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return vouchers;
    return vouchers.filter(
      (v) =>
        (v.code || "").toLowerCase().includes(q) ||
        (v.name || "").toLowerCase().includes(q) ||
        (v.batchName || "").toLowerCase().includes(q)
    );
  }, [vouchers, searchTerm]);

  const toggleStoreChoice = (locCode) => {
    setForm((f) => {
      const exists = f.selectedStores.includes(locCode);
      return {
        ...f,
        selectedStores: exists
          ? f.selectedStores.filter((s) => s !== locCode)
          : [...f.selectedStores, locCode],
      };
    });
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#212121]">
      <Helmet>
        <title>Vouchers | RootFin</title>
      </Helmet>

      <Headers title="Vouchers" />

      <div className={`transition-all duration-300 flex flex-col ${isSidebarOpen ? "ml-[240px]" : "ml-0"}`}>
        {/* Page Header Bar */}
        <div className="bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[18px] font-semibold text-[#1B1B1B]">Vouchers</h1>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => exportCsv(filteredVouchers, "vouchers-export.csv")}
              disabled={filteredVouchers.length === 0}
              className="rf-btn-secondary !py-2 !px-3.5 !text-[13px] cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setForm(defaultForm());
                setModalMode("bulk");
              }}
              className="rf-btn-secondary !py-2 !px-3.5 !text-[13px] cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>Bulk Generate</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setForm(defaultForm());
                setModalMode("single");
              }}
              className="rf-btn-primary !py-2 !px-4 !text-[13px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Voucher</span>
            </button>
          </div>
        </div>

        <div className="px-6 md:px-8 py-6 space-y-5">
          {banner && (
            <div
              className={`rounded-[12px] px-4 py-3 text-[13px] font-medium flex flex-wrap items-center justify-between gap-3 border ${
                banner.type === "error"
                  ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                  : "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]"
              }`}
            >
              <span>{banner.message}</span>
              <div className="flex items-center gap-3">
                {lastBulkCreated.length > 0 && banner.type === "success" && (
                  <button
                    type="button"
                    onClick={() => exportCsv(lastBulkCreated, `bulk-vouchers-${Date.now()}.csv`)}
                    className="px-3 py-1 rounded-[8px] bg-[#15803D] text-white text-[12px] font-semibold cursor-pointer"
                  >
                    Download {lastBulkCreated.length} Bulk Codes CSV
                  </button>
                )}
                <button type="button" onClick={() => setBanner(null)} className="cursor-pointer opacity-70 hover:opacity-100">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Active Vouchers
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
                  <Ticket className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#15803D] tabular-nums mt-2">
                {summary.activeVouchers || 0}
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">Out of {summary.totalVouchers || 0} total</p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Total Redemptions
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#FEF3EE] text-[#F2572B] flex items-center justify-center">
                  <Tag className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#1B1B1B] tabular-nums mt-2">
                {summary.totalRedemptions || 0}
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">Applied at invoice billing</p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Total Discount Given
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#FEF3EE] text-[#F2572B] flex items-center justify-center">
                  <Percent className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#F2572B] tabular-nums mt-2">
                {formatINR(summary.totalDiscountGiven)}
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">Across redeemed vouchers</p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                  Used &amp; Expired
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#F4F4F5] text-[#525252] flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[24px] font-bold text-[#1B1B1B] tabular-nums mt-2">
                {(summary.usedVouchers || 0) + (summary.expiredVouchers || 0)}
              </p>
              <p className="text-[12px] text-[#6A6A6A] mt-1">
                {summary.usedVouchers || 0} used · {summary.expiredVouchers || 0} expired
              </p>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex bg-[#F0F1F3] rounded-full p-1 items-center gap-0.5 flex-wrap">
              {[
                { key: "all", label: "All" },
                { key: "active", label: "Active" },
                { key: "used", label: "Used" },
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
                  placeholder="Search code, name, or batch..."
                  className="rf-input !pl-9 !h-[40px] !w-[230px] bg-white"
                />
              </div>
              <div className="w-[155px]">
                <AppSelect
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="rf-input !h-[40px] bg-white"
                >
                  <option value="all">All Types</option>
                  <option value="fixed">Fixed (₹)</option>
                  <option value="percentage">Percentage (%)</option>
                </AppSelect>
              </div>
              <button
                type="button"
                onClick={fetchVouchers}
                className="h-[40px] w-[40px] rounded-[10px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] flex items-center justify-center cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`w-4 h-4 text-[#525252] ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {/* Vouchers Table */}
          <div className="bg-white rounded-[12px] border border-[#E5E5E5] overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] text-left border-collapse">
                <thead className="bg-[#1B1B1B] text-white">
                  <tr>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Code</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Name / Batch</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Discount</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Min Bill</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-center">Usage</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Applicability</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider">Validity</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-center">Status</th>
                    <th className="py-3.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-[#F0F0F0] text-[13px]">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="py-14 text-center text-[#8A8A8A]">
                        Loading vouchers...
                      </td>
                    </tr>
                  ) : filteredVouchers.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-14 text-center text-[#8A8A8A]">
                        No vouchers found. Click &ldquo;New Voucher&rdquo; or &ldquo;Bulk Generate&rdquo; to create discount codes.
                      </td>
                    </tr>
                  ) : (
                    filteredVouchers.map((v) => {
                      const st = STATUS_STYLE[v.status] || STATUS_STYLE.inactive;
                      const storesSummary =
                        v.applicableStores?.length > 0
                          ? `${v.applicableStores.length} store(s)`
                          : "All Stores";
                      const catSummary =
                        v.applicableCategories?.length > 0
                          ? v.applicableCategories.join(", ")
                          : "All Categories";
                      return (
                        <tr key={v._id} className="hover:bg-[#FEF3EE]/60 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="inline-flex items-center gap-2">
                              <span className="font-mono font-semibold text-[#1B1B1B]">{v.code}</span>
                              <button
                                type="button"
                                onClick={() => copyCode(v.code)}
                                className="text-[#8A8A8A] hover:text-[#F2572B] cursor-pointer"
                                title="Copy code"
                              >
                                {copiedCode === v.code ? (
                                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-[#212121]">{v.name}</div>
                            {v.batchName && (
                              <span className="text-[11px] text-[#8A8A8A]">Batch: {v.batchName}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-[#F2572B]">
                              {v.discountType === "percentage"
                                ? `${v.discountValue}% OFF`
                                : `${formatINR(v.discountValue)} OFF`}
                            </span>
                            {v.discountType === "percentage" && Number(v.maxDiscountAmount) > 0 && (
                              <div className="text-[11px] text-[#8A8A8A]">
                                Max {formatINR(v.maxDiscountAmount)}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-[#525252]">
                            {Number(v.minBillAmount) > 0 ? formatINR(v.minBillAmount) : "None"}
                          </td>
                          <td className="py-3.5 px-4 text-center tabular-nums font-semibold text-[#212121]">
                            {v.usedCount || 0} / {v.usageLimit === 0 ? "∞" : v.usageLimit}
                          </td>
                          <td className="py-3.5 px-4 text-[12px] text-[#525252]">
                            <div>{storesSummary}</div>
                            <div className="text-[11px] text-[#8A8A8A] truncate max-w-[170px]" title={catSummary}>
                              {catSummary}
                              {v.applicableItems?.length > 0 ? ` · ${v.applicableItems.length} item(s)` : ""}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-[12px] text-[#6A6A6A] whitespace-nowrap">
                            <div>{formatDate(v.validFrom)}</div>
                            <div className="text-[11px] text-[#8A8A8A]">to {formatDate(v.validUntil)}</div>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[11px] font-semibold ${st.bg} ${st.text}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                              {st.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {(v.redemptions?.length || 0) > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedVoucher(v)}
                                  className="px-2.5 py-1 rounded-[8px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] text-[12px] font-medium text-[#212121] cursor-pointer"
                                >
                                  Uses ({v.redemptions.length})
                                </button>
                              )}
                              {v.status !== "used" && v.status !== "expired" && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(v)}
                                  className={`px-2.5 py-1 rounded-[8px] text-[12px] font-semibold cursor-pointer ${
                                    v.status === "inactive"
                                      ? "bg-[#DCFCE7] text-[#15803D]"
                                      : "bg-[#F4F4F5] text-[#525252]"
                                  }`}
                                >
                                  {v.status === "inactive" ? "Activate" : "Pause"}
                                </button>
                              )}
                              {(v.usedCount || 0) === 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVoucher(v)}
                                  className="p-1.5 rounded-[8px] hover:bg-[#FEE2E2] text-[#8A8A8A] hover:text-[#DC2626] cursor-pointer"
                                  title="Delete unused voucher"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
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

      {/* Create Single / Bulk Voucher Modal */}
      {modalMode && (
        <div
          data-kb-modal="true"
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <form
            ref={modalRef}
            onSubmit={handleSaveVoucher}
            className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-2xl w-full max-w-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1B1B1B]">
                  {modalMode === "bulk" ? "Bulk Generate Vouchers" : "Create Discount Voucher"}
                </h2>
                <p className="text-[12px] text-[#8A8A8A]">
                  {modalMode === "bulk"
                    ? "Generate up to 500 unique voucher codes sharing the same rules."
                    : "Create a single unique discount voucher code."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 rounded-lg hover:bg-[#F4F4F5] text-[#525252] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Campaign / Voucher Name *</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Festive Flat 500 Off"
                    className="rf-input !h-[42px]"
                    required
                  />
                </div>

                {modalMode === "single" ? (
                  <div className="rf-form-field !mb-0">
                    <label className="rf-field-label">Voucher Code (leave blank to auto-generate)</label>
                    <input
                      type="text"
                      value={form.code}
                      onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                      placeholder="e.g. FEST500"
                      className="rf-input !h-[42px] font-mono uppercase"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rf-form-field !mb-0">
                      <label className="rf-field-label">Code Prefix *</label>
                      <input
                        type="text"
                        value={form.prefix}
                        onChange={(e) => setForm((f) => ({ ...f, prefix: e.target.value.toUpperCase() }))}
                        placeholder="FEST"
                        className="rf-input !h-[42px] font-mono uppercase"
                      />
                    </div>
                    <div className="rf-form-field !mb-0">
                      <label className="rf-field-label">Quantity (1–500) *</label>
                      <input
                        type="number"
                        min="1"
                        max="500"
                        value={form.bulkCount}
                        onChange={(e) => setForm((f) => ({ ...f, bulkCount: e.target.value }))}
                        className="rf-input !h-[42px]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Discount Type *</label>
                  <AppSelect
                    value={form.discountType}
                    onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value }))}
                    className="rf-input !h-[42px] bg-white"
                  >
                    <option value="fixed">Fixed Amount (₹)</option>
                    <option value="percentage">Percentage (%)</option>
                  </AppSelect>
                </div>

                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">
                    {form.discountType === "percentage" ? "Discount (%) *" : "Discount (₹) *"}
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    max={form.discountType === "percentage" ? "100" : undefined}
                    step="0.01"
                    value={form.discountValue}
                    onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))}
                    placeholder={form.discountType === "percentage" ? "10" : "500"}
                    className="rf-input !h-[42px]"
                    required
                  />
                </div>

                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Max Discount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.maxDiscountAmount}
                    onChange={(e) => setForm((f) => ({ ...f, maxDiscountAmount: e.target.value }))}
                    placeholder="0 = No cap"
                    disabled={form.discountType !== "percentage"}
                    className="rf-input !h-[42px] disabled:bg-[#F4F4F5]"
                  />
                </div>

                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Min Bill (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.minBillAmount}
                    onChange={(e) => setForm((f) => ({ ...f, minBillAmount: e.target.value }))}
                    placeholder="0"
                    className="rf-input !h-[42px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Valid From</label>
                  <input
                    type="date"
                    value={form.validFrom}
                    onChange={(e) => setForm((f) => ({ ...f, validFrom: e.target.value }))}
                    className="rf-input !h-[42px]"
                  />
                </div>
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Valid Until</label>
                  <input
                    type="date"
                    value={form.validUntil}
                    onChange={(e) => setForm((f) => ({ ...f, validUntil: e.target.value }))}
                    className="rf-input !h-[42px]"
                  />
                </div>
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Usage Limit (0 = Unlimited)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.usageLimit}
                    onChange={(e) => setForm((f) => ({ ...f, usageLimit: e.target.value }))}
                    className="rf-input !h-[42px]"
                  />
                </div>
              </div>

              {/* Store Applicability */}
              <div className="pt-2 border-t border-[#EFEFEF] space-y-2">
                <div className="flex items-center justify-between">
                  <label className="rf-field-label !mb-0">Store Applicability</label>
                  <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#212121] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.allStores}
                      onChange={(e) => setForm((f) => ({ ...f, allStores: e.target.checked }))}
                      className="w-4 h-4 accent-[#F2572B] cursor-pointer"
                    />
                    <span>All Stores</span>
                  </label>
                </div>
                {!form.allStores && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {stores.map((s) => {
                      const active = form.selectedStores.includes(s.locCode);
                      return (
                        <button
                          key={s.locCode}
                          type="button"
                          onClick={() => toggleStoreChoice(s.locCode)}
                          className={`px-3 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? "bg-[#FEF3EE] border-[#F2572B] text-[#F2572B]"
                              : "bg-white border-[#E5E5E5] text-[#525252] hover:bg-[#F7F7F7]"
                          }`}
                        >
                          {s.locName || s.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Category & Item Applicability */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Applicable Categories (comma-separated, blank = All)</label>
                  <input
                    type="text"
                    value={form.categoriesText}
                    onChange={(e) => setForm((f) => ({ ...f, categoriesText: e.target.value }))}
                    placeholder="e.g. Rings, Necklaces"
                    className="rf-input !h-[42px]"
                  />
                </div>
                <div className="rf-form-field !mb-0">
                  <label className="rf-field-label">Applicable Items / SKUs (comma-separated, blank = All)</label>
                  <input
                    type="text"
                    value={form.itemsText}
                    onChange={(e) => setForm((f) => ({ ...f, itemsText: e.target.value }))}
                    placeholder="e.g. SKU-101, Gold Ring"
                    className="rf-input !h-[42px]"
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-end gap-2.5">
              <button type="button" onClick={() => setModalMode(null)} className="rf-btn-cancel cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="rf-btn-primary cursor-pointer">
                {submitting
                  ? "Saving..."
                  : modalMode === "bulk"
                  ? `Generate ${form.bulkCount || 0} Vouchers`
                  : "Create Voucher"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Redemption History Modal */}
      {selectedVoucher && (
        <div
          data-kb-modal="true"
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1B1B1B] font-mono">
                  {selectedVoucher.code} — Redemptions
                </h2>
                <p className="text-[12px] text-[#6A6A6A] mt-0.5">{selectedVoucher.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVoucher(null)}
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
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase">Invoice</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase">Customer</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase text-right">Discount</th>
                    <th className="py-3 px-4 text-[11px] font-semibold uppercase text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0]">
                  {(selectedVoucher.redemptions || []).map((r, idx) => (
                    <tr key={r._id || idx} className="hover:bg-[#FEF3EE]/50">
                      <td className="py-3 px-4 text-[12px] text-[#525252]">{formatDateTime(r.redeemedAt)}</td>
                      <td className="py-3 px-4 font-mono text-[#1B1B1B]">{r.invoiceNumber || "—"}</td>
                      <td className="py-3 px-4 text-[#212121]">{r.customerName || "—"}</td>
                      <td className="py-3 px-4 text-right font-semibold text-[#15803D] tabular-nums">
                        {formatINR(r.discountApplied)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block rounded-[6px] px-2 py-0.5 text-[11px] font-semibold capitalize ${
                            r.status === "restored"
                              ? "bg-[#FEF3C7] text-[#B45309]"
                              : "bg-[#DCFCE7] text-[#15803D]"
                          }`}
                        >
                          {r.status}
                        </span>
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

export default Vouchers;
