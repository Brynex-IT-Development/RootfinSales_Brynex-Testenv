import { useEffect, useRef, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import {
  PAYMENT_MODES,
  MODE_LABELS,
  NOTHING_CHANGED,
  formatINR,
  paymentTotals,
  checkPaymentEdit,
  submitTransactionEdit,
  signInAgain,
} from "../utils/transactionEdits.js";

// Same minimum as the server (backend/utils/paymentEdit.js)
const MIN_REASON = 5;
// Order of the mode buttons store users pick from
const MODE_CHOICES = ["cash", "upi", "bank", "rbl"];
const hasAmount = (n) => Math.abs(Number(n) || 0) >= 0.005;

/**
 * Day book edit dialog.
 *
 * Admin / Super Admin: they type the new amounts in the row; this shows before/after
 * and saves straight away.
 * Everyone else: no amounts can be typed. Each recorded amount appears as a box and
 * they only pick which payment mode it really came in (Cash / UPI / Bank / RBL).
 * The edit then goes to an Admin for approval.
 *
 * Keyboard: ← → pick a mode, ↑ ↓ change amount box, Enter moves on / sends, Esc cancels.
 *
 * review = { id, invoiceNo, customerName, type, categoryLabel, billValue, before, after? }
 * (`after` is only used for admins). Render with a `key` per edit so the form resets.
 */
const TransactionEditReviewModal = ({ review, isApprover, onClose, onDone }) => {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState("");
  const [needsSignIn, setNeedsSignIn] = useState(false);
  // Store users: which mode each recorded amount should move to (keyed by its current mode)
  const [modeFor, setModeFor] = useState(() =>
    Object.fromEntries(PAYMENT_MODES.filter((m) => hasAmount(review?.before?.[m])).map((m) => [m, m]))
  );

  const modeButtons = useRef({}); // `${amountMode}:${choice}` -> button
  const reasonRef = useRef(null);
  useEffect(() => {
    const first = PAYMENT_MODES.find((m) => hasAmount(review?.before?.[m]));
    if (!isApprover && first) modeButtons.current[`${first}:${first}`]?.focus();
    else reasonRef.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!review) return null;
  const { id, invoiceNo, customerName, type, categoryLabel, billValue, before } = review;
  const isRentOut = (type || "").toLowerCase() === "rentout";
  const rows = isRentOut ? [...PAYMENT_MODES, "securityAmount", "Balance"] : PAYMENT_MODES;
  const recorded = PAYMENT_MODES.filter((m) => hasAmount(before[m]));

  let after = review.after || before;
  if (!isApprover) {
    after = { ...before, cash: 0, rbl: 0, bank: 0, upi: 0 };
    recorded.forEach((m) => { after[modeFor[m]] += Number(before[m]) || 0; });
  }

  const checks = checkPaymentEdit({ type, before, after, billValue, isApprover });
  const unchanged = checks.includes(NOTHING_CHANGED);
  const problems = checks.filter((p) => p !== NOTHING_CHANGED);
  const reasonOk = reason.trim().length >= MIN_REASON;
  const canSubmit = recorded.length > 0 && !unchanged && problems.length === 0 && reasonOk && !submitting;
  // Shown only after Send is pressed (or while typing a too-short reason)
  const blocker = recorded.length === 0
    ? "this entry has no amount to move. Ask an Admin"
    : problems.length > 0
      ? "fix the problem shown in red above"
      : unchanged
        ? (isApprover ? "change at least one amount in the row" : "pick the correct payment mode")
        : !reasonOk
          ? `write a reason (at least ${MIN_REASON} characters)`
          : "";
  const showBlocker = Boolean(blocker) && !submitting && (attempted || reason.trim().length > 0);

  const submit = async () => {
    if (submitting) return;
    if (!canSubmit) { setAttempted(true); return; }
    setSubmitting(true);
    setServerError("");
    try {
      const payload = { editReason: reason.trim() };
      rows.forEach((k) => { payload[k] = after[k]; });
      const result = await submitTransactionEdit(id, payload);
      onDone(result);
    } catch (err) {
      setServerError(err.message);
      setNeedsSignIn(err.status === 401);
      setSubmitting(false);
    }
  };

  const focusBox = (m) => modeButtons.current[`${m}:${modeFor[m]}`]?.focus();

  const onModeKey = (e, m, boxIndex) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const step = e.key === "ArrowRight" ? 1 : MODE_CHOICES.length - 1;
      const next = MODE_CHOICES[(MODE_CHOICES.indexOf(modeFor[m]) + step) % MODE_CHOICES.length];
      setModeFor((prev) => ({ ...prev, [m]: next }));
      modeButtons.current[`${m}:${next}`]?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const other = recorded[boxIndex + (e.key === "ArrowDown" ? 1 : -1)];
      if (other) focusBox(other);
      else if (e.key === "ArrowDown") reasonRef.current?.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const nextBox = recorded[boxIndex + 1];
      if (nextBox) focusBox(nextBox);
      else reasonRef.current?.focus();
    }
  };

  const onReasonKey = (e) => {
    if (e.key === "ArrowUp" && !isApprover && recorded.length && e.currentTarget.selectionStart === 0) {
      e.preventDefault();
      focusBox(recorded[recorded.length - 1]);
    }
    if (e.key !== "Enter" || e.shiftKey) return; // Shift+Enter = new line
    e.preventDefault();
    submit();
  };

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
      onClick={submitting ? undefined : onClose}
      onKeyDown={(e) => { if (e.key === "Escape" && !submitting) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-review-title"
    >
      <div
        className="bg-white rounded-[20px] shadow-[0_20px_60px_rgba(0,0,0,0.16)] w-full max-w-[480px] max-h-[90vh] overflow-y-auto px-7 py-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="edit-review-title" className="text-[18px] font-semibold text-[#1B1B1B] tracking-tight">
          {isApprover ? "Save payment changes" : "Change payment mode"}
        </h2>
        <p className="text-[13px] text-[#6A6A6A] mt-1">
          {[invoiceNo, customerName, categoryLabel].filter(Boolean).join(" · ")}
        </p>

        {isApprover ? (
          <table className="w-full mt-5 text-[13px] tabular-nums">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-[#6A6A6A]">
                <th className="text-left font-semibold pb-2">Mode</th>
                <th className="text-right font-semibold pb-2">Before</th>
                <th className="text-right font-semibold pb-2">After</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((k) => {
                const changed = Math.abs((Number(before[k]) || 0) - (Number(after[k]) || 0)) >= 0.005;
                return (
                  <tr key={k} className={`border-t border-[#F0F0F0] ${changed ? "bg-[#FEF3EE]" : ""}`}>
                    <td className="py-2 pl-1 text-[#212121]">{MODE_LABELS[k]}</td>
                    <td className="py-2 text-right text-[#6A6A6A]">{formatINR(before[k])}</td>
                    <td className={`py-2 pr-1 text-right ${changed ? "font-semibold text-[#212121]" : "text-[#6A6A6A]"}`}>
                      {formatINR(after[k])}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t-2 border-[#E5E5E5] font-semibold">
                <td className="py-2 pl-1">Total paid</td>
                <td className="py-2 text-right">{formatINR(paymentTotals(before).net)}</td>
                <td className="py-2 pr-1 text-right">{formatINR(paymentTotals(after).net)}</td>
              </tr>
              {Number(billValue) > 0 && (
                <tr className="text-[#6A6A6A]">
                  <td className="py-1 pl-1">Bill value</td>
                  <td colSpan={2} className="py-1 pr-1 text-right">{formatINR(billValue)}</td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <div className="mt-5 space-y-3">
            {recorded.map((m, boxIndex) => {
              const moved = modeFor[m] !== m;
              return (
                <div key={m} className={`rounded-xl border p-3.5 ${moved ? "border-[#F2572B] bg-[#FEF3EE]" : "border-[#E5E5E5]"}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[17px] font-semibold text-[#212121] tabular-nums">
                      {formatINR(Math.abs(Number(before[m]) || 0))}
                    </span>
                    <span className="text-[12px] text-[#6A6A6A] inline-flex items-center gap-1.5">
                      {moved ? (
                        <>
                          <span className="line-through">{MODE_LABELS[m]}</span>
                          <ArrowRight size={12} />
                          <span className="font-semibold text-[#F2572B]">{MODE_LABELS[modeFor[m]]}</span>
                        </>
                      ) : (
                        <>Recorded as {MODE_LABELS[m]}</>
                      )}
                    </span>
                  </div>
                  <div role="radiogroup" aria-label={`Payment mode for ${formatINR(before[m])}`} className="mt-2.5 grid grid-cols-4 gap-1.5">
                    {MODE_CHOICES.map((choice) => {
                      const selected = modeFor[m] === choice;
                      return (
                        <button
                          key={choice}
                          ref={(el) => { modeButtons.current[`${m}:${choice}`] = el; }}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          tabIndex={selected ? 0 : -1}
                          onKeyDown={(e) => onModeKey(e, m, boxIndex)}
                          onClick={() => setModeFor((prev) => ({ ...prev, [m]: choice }))}
                          className={`rounded-[8px] border py-2 text-[12.5px] font-medium cursor-pointer transition-colors outline-none focus:ring-2 focus:ring-[#F2572B] focus:ring-offset-2 ${
                            selected
                              ? "bg-[#1B1B1B] border-[#1B1B1B] text-white"
                              : "bg-white border-[#E5E5E5] text-[#4A4A4A] hover:border-[#1B1B1B]"
                          }`}
                        >
                          {MODE_LABELS[choice]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {problems.length > 0 && (
          <ul role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] text-red-700 list-disc pl-7 space-y-1">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}

        <label className="block mt-4">
          <span className="text-[12px] font-semibold text-[#212121]">Reason for edit</span>
          <textarea
            ref={reasonRef}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={onReasonKey}
            rows={2}
            maxLength={500}
            placeholder="e.g. Customer paid by UPI, entered as cash by mistake"
            className="mt-1 w-full rounded-[10px] border border-[#E5E5E5] p-2.5 text-[13px] outline-none focus:border-[#F2572B]"
          />
        </label>

        {serverError && (
          <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] text-red-700">
            <p>{serverError}</p>
            {needsSignIn && (
              <button type="button" onClick={signInAgain} className="mt-2 rf-btn-primary cursor-pointer">
                Sign in again
              </button>
            )}
          </div>
        )}

        {showBlocker && (
          <p role="status" className="mt-4 text-right text-[12px] font-medium text-red-600">
            To {isApprover ? "save" : "send"}, {blocker}.
          </p>
        )}

        <div className={`${showBlocker ? "mt-2" : "mt-6"} flex items-center justify-between gap-3`}>
          <button type="button" onClick={onClose} disabled={submitting} className="rf-btn-secondary cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            aria-disabled={!canSubmit}
            className={canSubmit ? "rf-btn-primary cursor-pointer" : "rf-btn-disabled"}
          >
            {submitting && <Loader2 size={14} className="animate-spin" />}
            {isApprover ? "Save changes" : "Send for approval"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TransactionEditReviewModal;
