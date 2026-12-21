import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Loader2, RefreshCw, Store } from "lucide-react";
import Header from "../components/Header.jsx";
import { useSidebar } from "../hooks/useSidebar.js";
import { fetchActiveStores, getActiveStores } from "../utils/storeService.js";
import {
  PAYMENT_MODES,
  MODE_LABELS,
  formatINR,
  paymentTotals,
  cashDecrease,
  fetchEditRequests,
  approveEditRequest,
  rejectEditRequest,
  signInAgain,
} from "../utils/transactionEdits.js";

const TABS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const formatDate = (raw, withTime = false) => {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Kolkata",
  });
};

const personLabel = (p) => (p ? [p.name || p.email, p.role].filter(Boolean).join(" · ") : "—");

/** Admin / Super Admin: approve or reject day book edits made by store staff. */
const EditApprovals = () => {
  const isSidebarOpen = useSidebar();
  const [tab, setTab] = useState("pending");
  const [requests, setRequests] = useState([]);
  const [stores, setStores] = useState(() => getActiveStores() || []);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null); // request id whose reject note is open
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [needsSignIn, setNeedsSignIn] = useState(false);

  useEffect(() => {
    fetchActiveStores()
      .then((list) => { if (Array.isArray(list) && list.length > 0) setStores(list); })
      .catch(() => {});
  }, []);

  const storeName = (locCode) => {
    const code = String(locCode || "").trim();
    const match = stores.find((s) => String(s.locCode || "").trim() === code);
    return match?.locName || match?.name || `Store ${code}`;
  };

  const showError = (err) => {
    setError(err.message);
    setNeedsSignIn(err.status === 401);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setNeedsSignIn(false);
    try {
      const res = await fetchEditRequests({ status: tab });
      setRequests(res.data || []);
    } catch (err) {
      setRequests([]);
      showError(err);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { load(); }, [load]);

  const approve = async (r) => {
    const drop = cashDecrease(r.oldValues, r.newValues);
    const confirmText = drop > 0
      ? `Cash for ${storeName(r.locCode)} goes down by ${formatINR(drop)}.\n\nApprove only if this money shows in the bank / UPI / Razorpay statement.\n\nApprove this edit?`
      : "Approve this edit and apply it to the day book?";
    if (!window.confirm(confirmText)) return;
    setBusyId(r._id);
    setError("");
    try {
      await approveEditRequest(r._id);
      setRequests((list) => list.filter((x) => x._id !== r._id));
    } catch (err) {
      showError(err);
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (r) => {
    setBusyId(r._id);
    setError("");
    try {
      await rejectEditRequest(r._id, note.trim());
      setRequests((list) => list.filter((x) => x._id !== r._id));
      setRejecting(null);
      setNote("");
    } catch (err) {
      showError(err);
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = tab === "pending" ? requests.length : 0;

  return (
    <div className="min-h-screen bg-[#FFFFFF]">
      <Header title="Edit Approvals" />

      <div className={`transition-all duration-300 ${isSidebarOpen ? "ml-[240px]" : "ml-0"}`}>
        <div className="bg-white px-8 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[18px] font-semibold text-[#212121]">Day Book Edit Approvals</h1>
            {pendingCount > 0 && (
              <span
                aria-label={`${pendingCount} pending`}
                className="bg-[#F2572B] text-white text-[11px] font-semibold min-w-[22px] h-[22px] px-1.5 rounded-full inline-flex items-center justify-center"
              >
                {pendingCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div role="tablist" className="inline-flex rounded-[10px] border border-[#E5E5E5] p-0.5">
              {TABS.map((t) => (
                <button
                  key={t.value}
                  role="tab"
                  aria-selected={tab === t.value}
                  onClick={() => { setTab(t.value); setRejecting(null); }}
                  className={`px-3.5 py-1.5 text-[12.5px] font-medium rounded-[8px] cursor-pointer ${
                    tab === t.value ? "bg-[#1B1B1B] text-white" : "text-[#4A4A4A] hover:bg-[#F5F5F5]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={load} className="rf-btn-secondary cursor-pointer">
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        <main className="bg-white px-8 py-6 max-w-[1400px]">
          {error && (
            <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <p>{error}</p>
              {needsSignIn && (
                <button type="button" onClick={signInAgain} className="mt-3 rf-btn-primary cursor-pointer">
                  Sign in again
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2.5 text-[#6A6A6A]">
              <Loader2 className="w-5 h-5 animate-spin text-[#F2572B]" />
              <span className="text-[13px]">Loading edit requests...</span>
            </div>
          ) : requests.length === 0 ? (
            <div className="rounded-xl border border-[#E5E5E5] bg-white p-12 text-center text-[#6A6A6A] text-[13px]">
              No {tab} edit requests.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {requests.map((r) => {
                const before = r.oldValues || {};
                const after = r.newValues || {};
                const isRentOut = (r.type || "").toLowerCase() === "rentout";
                const keys = isRentOut ? [...PAYMENT_MODES, "securityAmount", "Balance"] : PAYMENT_MODES;
                const drop = cashDecrease(before, after);
                const busy = busyId === r._id;

                return (
                  <article key={r._id} className="rounded-xl border border-[#E5E5E5] bg-white p-5 flex flex-col">
                    <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EFEFEF]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-[#FDE3D9] text-[#F2572B] flex items-center justify-center shrink-0">
                          <Store size={18} />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-[15px] font-semibold text-[#212121] truncate leading-tight">{storeName(r.locCode)}</h2>
                          <p className="text-[12px] text-[#6A6A6A] truncate mt-0.5">
                            {[r.invoiceNo, r.customerName, [r.type, r.category].filter(Boolean).join(" / ")].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[12px] font-semibold text-[#212121]">{formatDate(r.transactionDate)}</p>
                        <p className="text-[11px] text-[#6A6A6A] mt-0.5">Entry date</p>
                      </div>
                    </div>

                    <table className="w-full mt-3 text-[13px] tabular-nums">
                      <thead>
                        <tr className="text-[11px] uppercase tracking-wide text-[#6A6A6A]">
                          <th className="text-left font-semibold py-1.5">Mode</th>
                          <th className="text-right font-semibold py-1.5">Before</th>
                          <th className="text-right font-semibold py-1.5">After</th>
                          <th className="text-right font-semibold py-1.5">Change</th>
                        </tr>
                      </thead>
                      <tbody>
                        {keys.map((k) => {
                          const diff = (Number(after[k]) || 0) - (Number(before[k]) || 0);
                          const changed = Math.abs(diff) >= 0.005;
                          const risky = k === "cash" && diff < 0;
                          return (
                            <tr key={k} className={`border-t border-[#F0F0F0] ${risky ? "bg-red-50" : changed ? "bg-[#FEF3EE]" : ""}`}>
                              <td className="py-1.5 pl-1">{MODE_LABELS[k]}</td>
                              <td className="py-1.5 text-right text-[#6A6A6A]">{formatINR(before[k])}</td>
                              <td className={`py-1.5 text-right ${changed ? "font-semibold" : "text-[#6A6A6A]"}`}>{formatINR(after[k])}</td>
                              <td className={`py-1.5 pr-1 text-right ${risky ? "text-red-700 font-semibold" : "text-[#6A6A6A]"}`}>
                                {changed ? `${diff > 0 ? "+" : "−"}${formatINR(Math.abs(diff))}` : ""}
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="border-t-2 border-[#E5E5E5] font-semibold">
                          <td className="py-1.5 pl-1">Total paid</td>
                          <td className="py-1.5 text-right">{formatINR(paymentTotals(before).net)}</td>
                          <td className="py-1.5 text-right">{formatINR(paymentTotals(after).net)}</td>
                          <td />
                        </tr>
                        {Number(r.billValue) > 0 && (
                          <tr className="text-[#6A6A6A]">
                            <td className="py-1 pl-1">Bill value</td>
                            <td colSpan={3} className="py-1 pr-1 text-right">{formatINR(r.billValue)}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>

                    {drop > 0 && r.status === "pending" && (
                      <div className="mt-3 flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-800">
                        <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                        <p>
                          Cash in the drawer goes down by <strong>{formatINR(drop)}</strong>. Check that this money
                          shows in the bank / UPI / Razorpay statement before approving.
                        </p>
                      </div>
                    )}
                    {r.isStale && (
                      <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] text-red-700">
                        {r.transactionMissing
                          ? "This day book entry no longer exists. Reject the request."
                          : "This entry changed after the request was made. Reject it and ask the store to send a new one."}
                      </div>
                    )}

                    <dl className="mt-3 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-[12.5px]">
                      <dt className="text-[#6A6A6A]">Reason</dt>
                      <dd className="text-[#212121]">{r.reason}</dd>
                      {r.reference && (<><dt className="text-[#6A6A6A]">Reference</dt><dd className="text-[#212121] font-medium">{r.reference}</dd></>)}
                      <dt className="text-[#6A6A6A]">Requested by</dt>
                      <dd className="text-[#212121]">{personLabel(r.requestedBy)} · {formatDate(r.createdAt, true)}</dd>
                      {r.status !== "pending" && (
                        <>
                          <dt className="text-[#6A6A6A]">{r.status === "approved" ? "Approved by" : "Rejected by"}</dt>
                          <dd className="text-[#212121]">{personLabel(r.reviewedBy)} · {formatDate(r.reviewedAt, true)}</dd>
                          {r.reviewNote && (<><dt className="text-[#6A6A6A]">Note</dt><dd className="text-[#212121]">{r.reviewNote}</dd></>)}
                        </>
                      )}
                    </dl>

                    {r.status === "pending" && (
                      rejecting === r._id ? (
                        <div className="mt-4">
                          <textarea
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            rows={2}
                            maxLength={500}
                            placeholder="Reason for rejecting (shown to the store)"
                            className="w-full rounded-[10px] border border-[#E5E5E5] p-2.5 text-[13px] outline-none focus:border-[#F2572B]"
                          />
                          <div className="mt-2 flex justify-end gap-2">
                            <button type="button" onClick={() => { setRejecting(null); setNote(""); }} className="rf-btn-secondary cursor-pointer">
                              Cancel
                            </button>
                            <button type="button" disabled={busy} onClick={() => reject(r)} className={busy ? "rf-btn-disabled" : "rf-btn-danger cursor-pointer"}>
                              {busy ? "Rejecting..." : "Reject edit"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 pt-4 border-t border-[#EFEFEF] flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => { setRejecting(r._id); setNote(""); }}
                            className="rf-btn-secondary cursor-pointer"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={busy || r.isStale}
                            onClick={() => approve(r)}
                            className={busy || r.isStale ? "rf-btn-disabled" : "rf-btn-primary cursor-pointer"}
                          >
                            {busy ? "Approving..." : "Approve"}
                          </button>
                        </div>
                      )
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default EditApprovals;
