import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Clock } from "lucide-react";
import baseUrl from "../api/api.js";
import { daybookToday, previousDaybookDate } from "../utils/daybookDates.js";
import { isInvoicePage, invoicePageAccess, invoiceLockAt, formatDayLabel, formatTimeLabel } from "../utils/daybookLock.js";

const DaybookGuard = ({ user, admin = false, children }) => {
  const { pathname } = useLocation();
  const power = (user?.power || "").toLowerCase();
  const role = (user?.role || "").toLowerCase();
  const exempt = !user || admin || power === "admin" || power === "super_admin" || power === "superadmin" ||
    ["admin", "superadmin", "super_admin", "super admin", "cluster_manager", "cluster_admin", "financial_head", "financial_admin"].includes(role);
  const needsCheck = !exempt && pathname !== "/" && pathname !== "/daybook" && pathname !== "/login";
  const date = previousDaybookDate(daybookToday());
  // The closure status is location/date specific, not page specific. Keeping the
  // pathname out of the key avoids re-checking (and showing the verification
  // screen) every time the user navigates to another page.
  const checkKey = `${user?.locCode || ""}:${date}`;
  const [state, setState] = useState({ loading: true, reason: null, key: null });

  useEffect(() => {
    if (exempt || pathname === "/login") return;
    const openedOn = daybookToday();
    const timer = window.setInterval(() => {
      if (daybookToday() !== openedOn) window.location.assign("/");
    }, 60000);
    return () => window.clearInterval(timer);
  }, [exempt, pathname]);

  // quiet: re-check in the background without showing the verification screen
  const checkClosure = useCallback(async ({ quiet = false } = {}) => {
    if (!needsCheck) return;
    if (!quiet) setState({ loading: true, reason: null, key: checkKey });
    try {
      const params = new URLSearchParams({ locCode: String(user.locCode || ""), date });
      const response = await fetch(`${baseUrl.baseUrl}user/getsaveCashBank?${params}`);
      if (!response.ok) throw new Error("Unable to check daybook status.");
      const result = await response.json();
      // closingRequired === false: the store had no day book before yesterday
      // (e.g. newly created), so there is nothing to close.
      const reason = !result.data ? (result.closingRequired === false ? null : "missing_yesterday") :
        result.data.status === "pending_approval" ? "pending_approval" : null;
      setState({ loading: false, reason, key: checkKey });
    } catch (_error) {
      if (!quiet) setState({ loading: false, reason: "check_failed", key: checkKey });
    }
  }, [needsCheck, checkKey, date, user?.locCode]);

  useEffect(() => {
    if (needsCheck && state.key !== checkKey) checkClosure();
  }, [needsCheck, state.key, checkKey, checkClosure]);

  // While something is wrong, re-check quietly on every page change, so closing
  // yesterday's day book unlocks the pages without a reload.
  useEffect(() => {
    if (needsCheck && state.key === checkKey && state.reason) checkClosure({ quiet: true });
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!needsCheck) return children;
  if (state.loading || state.key !== checkKey) return <div className="p-8 text-center">Verifying daybook status...</div>;
  if (!state.reason) return children;

  // Invoice and return pages stay open until 12 noon today, with a warning
  const invoicePage = isInvoicePage(pathname);
  const invoiceAccess = invoicePage ? invoicePageAccess(state.reason, date) : "block";
  if (invoiceAccess === "open") return children;
  const lockTime = formatTimeLabel(invoiceLockAt(date));
  const dayLabel = formatDayLabel(date);
  if (invoiceAccess === "warn") {
    return (
      <>
        <div role="status" className="ml-[240px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#FDE68A] bg-[#FFFBEB] px-6 py-2.5">
          <p className="flex items-center gap-2 text-[13px] text-[#92400E]">
            <Clock size={15} className="shrink-0" />
            <span>
              <strong className="font-semibold">Yesterday&apos;s day book ({dayLabel}) is not closed.</strong>{" "}
              Close it before {lockTime} today or invoices and returns will be locked.
            </span>
          </p>
          <Link
            to={`/daybook?closeDate=${date}`}
            className="shrink-0 rounded-[8px] bg-[#1B1B1B] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-black"
          >
            Close day book
          </Link>
        </div>
        {children}
      </>
    );
  }

  const invoiceLocked = invoicePage && state.reason === "missing_yesterday";
  return (
    <div className="min-h-[80vh] flex items-center justify-center p-6">
      <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900">
          {invoiceLocked ? "Invoices Locked" : state.reason === "missing_yesterday" ? "Day Book Frozen" : state.reason === "pending_approval" ? "Late Closure Pending" : "Day Book Unavailable"}
        </h1>
        <p className="mt-4 text-gray-600">
          {invoiceLocked
            ? `Yesterday's day book (${dayLabel}) was not closed by ${lockTime}. Close it to unlock invoices and returns.`
            : state.reason === "missing_yesterday"
              ? "Yesterday's day book is not closed. Close it now and it will be sent for accountant approval."
              : state.reason === "pending_approval"
                ? "Yesterday's day book was closed late and is awaiting accountant approval — the late closure pending approval."
                : "Daybook status could not be checked. Please try again."}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          {state.reason === "missing_yesterday" && (
            // Opens the page in late-close mode for yesterday (see BillWiseIncome `closeDate`).
            <Link to={`/daybook?closeDate=${date}`} className="rounded-lg bg-purple-600 px-4 py-2 text-white">Close Yesterday&apos;s Day Book</Link>
          )}
          <button type="button" onClick={() => checkClosure()} className="rounded-lg border px-4 py-2 text-gray-800">
            Check Status Again
          </button>
        </div>
      </div>
    </div>
  );
};

export default DaybookGuard;
