import React, { useEffect, useState, useCallback, useRef } from "react";
import { Check, Trash2 } from "lucide-react";

/**
 * RootFin UI Kit — Standardized Confirmation & Alert Modal
 * Matches the clean rounded-20px card with centered title & description,
 * soft gray Cancel button on the left, and purple/soft-red action button on the right.
 */
export const RootfinConfirmModal = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  confirmIcon = null,
  variant = "primary", // "primary" (purple) | "danger" (soft red)
  loading = false,
  hideCancel = false,
  children,
}) => {
  const cardRef = useRef(null);
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);

  // Keyboard: the cursor lands on the action button (on Cancel for delete-type dialogs, so
  // Enter can't delete by accident); ←/→ switch buttons; focus goes back where it was after.
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const card = cardRef.current;
    const target = variant === "danger" && !hideCancel ? cancelRef.current : confirmRef.current;
    target?.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      const lost = !now || now === document.body || card?.contains(now);
      if (lost && previous && previous !== document.body && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open, variant, hideCancel]);

  if (!open) return null;

  const handleCardKeyDown = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (hideCancel || !cancelRef.current || !confirmRef.current) return;
    e.preventDefault();
    (e.key === "ArrowLeft" ? cancelRef.current : confirmRef.current).focus();
  };

  const confirmClasses =
    variant === "danger"
      ? "bg-[#FEE2E2] hover:bg-[#FECACA] text-[#EF4444]"
      : "bg-[#F2572B] hover:bg-[#D9431A] text-white shadow-[0_2px_8px_rgba(242, 87, 43,0.28)]";

  return (
    <div
      className="rf-modal-backdrop fixed inset-0 z-[99999] flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
      onClick={loading ? undefined : onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        ref={cardRef}
        className="rf-modal-card bg-white rounded-[20px] shadow-[0_20px_60px_rgba(0,0,0,0.16)] w-full max-w-[390px] px-7 py-7 text-center"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleCardKeyDown}
      >
        <h2 className="text-[18px] font-semibold text-[#1B1B1B] tracking-tight leading-snug">
          {title}
        </h2>
        {description && (
          <p className="text-[13px] text-[#6A6A6A] mt-2.5 leading-relaxed whitespace-pre-line">
            {description}
          </p>
        )}
        {children && <div className="mt-4 text-left">{children}</div>}

        <div
          className={`mt-7 flex items-center gap-3 ${
            hideCancel ? "justify-center" : "justify-between"
          }`}
        >
          {!hideCancel && (
            <button
              ref={cancelRef}
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-[40px] px-5 rounded-[10px] bg-[#F4F4F5] hover:bg-[#E5E5E5] text-[#1B1B1B] text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              {cancelLabel}
            </button>
          )}
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`h-[40px] px-5 rounded-[10px] text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50 ${
              hideCancel ? "min-w-[130px]" : ""
            } ${confirmClasses}`}
          >
            {confirmIcon}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * Global Dialog Bus (rfConfirm & rfAlert) + Global Submit Confirmation Host
 * ─────────────────────────────────────────────────────────────────────────── */
let pushDialog = null;

/**
 * Show a RootFin confirmation modal from anywhere (returns Promise<boolean>).
 */
export const rfConfirm = (optionsOrMessage) => {
  const opts =
    typeof optionsOrMessage === "string"
      ? {
          title: "Confirm Action?",
          description: optionsOrMessage,
          confirmLabel: "Confirm",
          variant: /delete|remove|reject|undo|reset/i.test(optionsOrMessage)
            ? "danger"
            : "primary",
        }
      : optionsOrMessage || {};

  return new Promise((resolve) => {
    if (!pushDialog) {
      resolve(true);
      return;
    }
    pushDialog({
      mode: "confirm",
      title: opts.title || "Confirm Action?",
      description: opts.description || "",
      cancelLabel: opts.cancelLabel || "Cancel",
      confirmLabel: opts.confirmLabel || "Confirm",
      variant: opts.variant || "primary",
      iconType: opts.iconType || (opts.variant === "danger" ? "trash" : "check"),
      resolve,
    });
  });
};

/**
 * Classify a plain alert message into a clean RootFin title & variant.
 */
const classifyAlertMessage = (rawMessage) => {
  const text = String(rawMessage ?? "").trim();
  const clean = text.replace(/^[✅❌⚠️]+\s*/, "").replace(/^Error:\s*/i, "");
  const isError =
    /^error\b|failed|unable|cannot|invalid|required|please\s+(enter|select|fill|provide|choose)|must\s+be|not\s+found|already\s+(exists|saved)/i.test(
      text
    );
  const isSuccess =
    !isError &&
    /success|recorded|created|updated|saved|deleted|marked|sent|completed|approved|received|transferred|adjusted/i.test(
      text
    );

  if (isError) {
    return {
      title: "Action Required",
      description: clean || text,
      variant: "danger",
      confirmLabel: "OK",
      iconType: "none",
    };
  }
  if (isSuccess) {
    return {
      title: "Success",
      description: clean || text,
      variant: "primary",
      confirmLabel: "OK",
      iconType: "check",
    };
  }
  return {
    title: "Notice",
    description: clean || text,
    variant: "primary",
    confirmLabel: "OK",
    iconType: "check",
  };
};

/**
 * Show a RootFin alert modal from anywhere (returns Promise<void>).
 */
export const rfAlert = (rawMessage) => {
  const parsed = classifyAlertMessage(rawMessage);
  return new Promise((resolve) => {
    if (!pushDialog) {
      resolve();
      return;
    }
    pushDialog({
      mode: "alert",
      ...parsed,
      resolve,
    });
  });
};

// Expose globally so any page can call window.rfConfirm(...) without extra imports if needed
if (typeof window !== "undefined") {
  window.rfConfirm = rfConfirm;
  window.rfAlert = rfAlert;
}

// Button labels that represent final submit/save actions when triggered via button[type="button"]
const SUBMIT_BTN_REGEX =
  /^(submit|save|save\s+changes|save\s+as\s+\w+|save\s*(&|and)\s*\w+(\s+\w+)?|save\s+(item|group|vendor|bill|order|receive|invoice|adjustment|credit|permissions|expense|income|target|user|store|customer|price\s*list)|update\s+(item|group|vendor|bill|order|receive|invoice|adjustment|credit|user|store|customer|password|profile)|create\s+(invoice|bill|order|vendor|item|group|user|store|adjustment|receive|credit)|record\s+(payment|expense|income)|close\s+day\s*book|submit\s+[\w\s]+|confirm\s*(&|and)\s*\w+|mark\s+as\s+(received|paid|open|issued|approved|transferred|adjusted)|reset\s+password)$/i;

const SKIP_FORM_BTN_REGEX = /^(login|sign\s*in|log\s*in|search|filter|apply|clear|cancel|back|close)$/i;

const formatConfirmTitle = (label) => {
  const clean = (label || "").replace(/\s+/g, " ").trim();
  if (!clean || /^submit$/i.test(clean)) return "Confirm Submission?";
  if (/^save$/i.test(clean)) return "Save Changes?";
  return `${clean}?`;
};

// ── Save shortcut: Ctrl+S / ⌘S anywhere, or S when the cursor isn't in a typing box ──
// It presses the page's main save button (the one in the open window, if a window is open).
const SAVE_SHORTCUT_LABEL = /^(save|submit|update|initiate|complete|record|convert|confirm|finish|close\s+day\s*book)\b/i;
const SAVE_SHORTCUT_CREATE = /^create\b/i; // only on add / edit pages
const SAVE_SHORTCUT_SKIP = /\bdraft\b|cancel|delete|remove|search|filter|export|download|clear|reset|log\s*out/i;
const SHORTCUT_WINDOW_SELECTOR = '.rf-modal-backdrop, .fixed.inset-0, [role="dialog"], [aria-modal="true"]';

const isShown = (el) =>
  !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) &&
  window.getComputedStyle(el).visibility !== "hidden";

// An open window: on screen, not faded out or click-through (closed menus stay in the page that way)
const isOpenWindow = (el) => {
  if (!isShown(el) || el.closest("[aria-hidden='true'], [inert]")) return false;
  const style = window.getComputedStyle(el);
  return parseFloat(style.opacity) > 0.05 && style.pointerEvents !== "none";
};

const isTypingBox = (el) => {
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  if (el.tagName === "INPUT") return !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/i.test(el.type);
  return false;
};

const buttonLabel = (btn) =>
  (btn.textContent || btn.value || btn.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();

const looksPrimary = (btn) => /rf-btn-primary|bg-\[#F2572B\]/i.test(btn.className || "");

// How many ancestors the button shares with the focused element (closer = more)
const sharedDepth = (a, b) => {
  if (!a || !b) return 0;
  const chain = new Set();
  for (let n = a; n; n = n.parentElement) chain.add(n);
  let depth = 0;
  for (let n = b; n; n = n.parentElement) if (chain.has(n)) depth += 1;
  return depth;
};

// The page's main save button, or null. Returns disabled ones too (so we can say why nothing happened).
const findSaveButton = () => {
  const windows = [...document.querySelectorAll(SHORTCUT_WINDOW_SELECTOR)]
    .filter((el) => isOpenWindow(el) && !el.closest("header, nav, aside") && el.querySelector("button, input[type='submit']"));
  const scope = windows[windows.length - 1] || document.body;
  const onAddOrEditPage = /\/(new|create|edit)(\/|$)/i.test(window.location.pathname);
  const active = document.activeElement;
  const activeForm = active?.closest?.("form");

  const candidates = [...scope.querySelectorAll("button, input[type='submit']")].filter((btn) => {
    if (!isShown(btn) || btn.closest("header, nav, aside, [data-no-save-shortcut]")) return false;
    if (scope === document.body && btn.closest(SHORTCUT_WINDOW_SELECTOR)) return false;
    const label = buttonLabel(btn);
    if (!label || label.length > 40 || SAVE_SHORTCUT_SKIP.test(label)) return false;
    return SAVE_SHORTCUT_LABEL.test(label) || (onAddOrEditPage && SAVE_SHORTCUT_CREATE.test(label));
  });
  if (!candidates.length) return null;

  const score = (btn) => {
    let points = 0;
    if (!btn.disabled) points += 16;
    if (activeForm && activeForm.contains(btn)) points += (btn.type === "submit" ? 8 : 2);
    if (looksPrimary(btn)) points += 4;
    return points;
  };
  return candidates
    .map((btn, index) => ({ btn, index, points: score(btn), depth: sharedDepth(btn, active) }))
    .sort((a, b) => b.points - a.points || b.depth - a.depth || a.index - b.index)[0].btn;
};

export const RootfinDialogHost = () => {
  const [queue, setQueue] = useState([]);
  const queueLengthRef = useRef(0);
  queueLengthRef.current = queue.length;
  const bypassedFormsRef = useRef(new WeakSet());
  const bypassedButtonsRef = useRef(new WeakSet());

  const dialogSeqRef = useRef(0);
  const enqueue = useCallback((dialog) => {
    // Each dialog gets its own id so the next one in the queue takes the cursor too
    dialogSeqRef.current += 1;
    const queued = { ...dialog, dialogId: dialogSeqRef.current };
    setQueue((prev) => [...prev, queued]);
  }, []);

  // Register global bus + override native window.alert
  useEffect(() => {
    pushDialog = enqueue;
    const originalAlert = window.alert;
    window.alert = (msg) => {
      rfAlert(msg);
    };
    window.rfConfirm = rfConfirm;
    window.rfAlert = rfAlert;

    return () => {
      pushDialog = null;
      window.alert = originalAlert;
    };
  }, [enqueue]);

  // Global capture-phase interceptor for form submits and Save/Submit buttons
  useEffect(() => {
    const isLoginRoute = () =>
      typeof window !== "undefined" &&
      (window.location.pathname === "/login" ||
        window.location.pathname.startsWith("/login/"));

    const handleFormSubmitCapture = (e) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (isLoginRoute()) return;
      if (form.dataset.noConfirm === "true") return;
      if (form.closest(".rf-modal-backdrop")) return;

      // Allow bypassed submission through once
      if (bypassedFormsRef.current.has(form)) {
        bypassedFormsRef.current.delete(form);
        return;
      }

      const submitter =
        e.submitter ||
        form.querySelector('button[type="submit"]:not(:disabled), input[type="submit"]:not(:disabled)');
      const label = (submitter?.textContent || submitter?.value || "Submit")
        .replace(/\s+/g, " ")
        .trim();

      if (SKIP_FORM_BTN_REGEX.test(label)) return;
      if (submitter?.dataset?.noConfirm === "true") return;

      // Let native HTML5 validation run first if form is invalid
      if (typeof form.checkValidity === "function" && !form.checkValidity()) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const isDanger = /delete|remove|reject/i.test(label);
      rfConfirm({
        title: formatConfirmTitle(label),
        description: "Are you sure you want to submit this?",
        cancelLabel: "Cancel",
        confirmLabel: label || "Submit",
        variant: isDanger ? "danger" : "primary",
        iconType: isDanger ? "trash" : "check",
      }).then((confirmed) => {
        if (!confirmed) return;
        bypassedFormsRef.current.add(form);
        if (typeof form.requestSubmit === "function") {
          try {
            if (submitter && form.contains(submitter)) {
              form.requestSubmit(submitter);
            } else {
              form.requestSubmit();
            }
            return;
          } catch {
            // Fall back to dispatchEvent below
          }
        }
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      });
    };

    const handleButtonClickCapture = (e) => {
      if (isLoginRoute()) return;
      const btn = e.target?.closest?.("button");
      if (!btn || btn.disabled) return;
      if (btn.dataset.noConfirm === "true") return;
      // Don't intercept clicks inside any open modal or anchor link
      if (btn.closest(".rf-modal-backdrop, .fixed.inset-0, a")) return;
      // Let form submit handler handle type="submit" buttons inside forms
      const btnType = (btn.getAttribute("type") || "").toLowerCase();
      if (btn.closest("form") && (btnType === "submit" || btnType === "")) return;

      // Allow bypassed click through once
      if (bypassedButtonsRef.current.has(btn)) {
        bypassedButtonsRef.current.delete(btn);
        return;
      }

      const label = (btn.textContent || "").replace(/\s+/g, " ").trim();
      if (!label || !SUBMIT_BTN_REGEX.test(label)) return;

      e.preventDefault();
      e.stopPropagation();

      const isDanger = /delete|remove|reject/i.test(label);
      rfConfirm({
        title: formatConfirmTitle(label),
        description: "Are you sure you want to proceed with this action?",
        cancelLabel: "Cancel",
        confirmLabel: label,
        variant: isDanger ? "danger" : "primary",
        iconType: isDanger ? "trash" : "check",
      }).then((confirmed) => {
        if (!confirmed) return;
        bypassedButtonsRef.current.add(btn);
        btn.click();
      });
    };

    document.addEventListener("submit", handleFormSubmitCapture, true);
    document.addEventListener("click", handleButtonClickCapture, true);
    return () => {
      document.removeEventListener("submit", handleFormSubmitCapture, true);
      document.removeEventListener("click", handleButtonClickCapture, true);
    };
  }, []);

  // Save shortcut. Runs after the page's own key handling: a box or list that used the key
  // (e.g. a store picker filtering on "s") wins.
  useEffect(() => {
    const onKeyDown = async (e) => {
      const isS = (e.key || "").toLowerCase() === "s" && !e.altKey;
      if (!isS) return;
      const withCtrl = e.ctrlKey || e.metaKey;
      if (withCtrl) e.preventDefault(); // never the browser's "Save page as"
      if (e.repeat || (!withCtrl && e.defaultPrevented)) return;
      if (window.location.pathname === "/login" || window.location.pathname.startsWith("/login/")) return;
      if (queueLengthRef.current > 0) return; // a pop-up is already open
      if (!withCtrl && (e.shiftKey || isTypingBox(e.target))) return; // S in a box types the letter

      const btn = findSaveButton();
      if (!btn) return;
      e.preventDefault();
      const label = buttonLabel(btn);
      if (btn.disabled) {
        rfAlert(`"${label}" can't be used yet. Check the details on the page first.`);
        return;
      }
      // Buttons that ask for themselves (e.g. Initiate Transfer) just get pressed
      if (btn.dataset.confirmsItself === "true") {
        btn.click();
        return;
      }
      const isDanger = /delete|remove|reject/i.test(label);
      const ok = await rfConfirm({
        title: formatConfirmTitle(label),
        description: "Are you sure you want to proceed with this action?",
        cancelLabel: "Cancel",
        confirmLabel: label,
        variant: isDanger ? "danger" : "primary",
        iconType: isDanger ? "trash" : "check",
      });
      if (!ok || btn.disabled || !btn.isConnected) return;
      // Already confirmed: let the click and form submit through without asking again
      bypassedButtonsRef.current.add(btn);
      const form = btn.form || btn.closest("form");
      if (form && btn.type === "submit" && (typeof form.checkValidity !== "function" || form.checkValidity())) {
        bypassedFormsRef.current.add(form);
      }
      btn.click();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const current = queue[0] || null;

  const handleClose = useCallback(() => {
    if (!current) return;
    current.resolve(current.mode === "confirm" ? false : undefined);
    setQueue((prev) => prev.slice(1));
  }, [current]);

  const handleConfirm = useCallback(() => {
    if (!current) return;
    current.resolve(current.mode === "confirm" ? true : undefined);
    setQueue((prev) => prev.slice(1));
  }, [current]);

  // Support Escape key to dismiss
  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [current, handleClose]);

  if (!current) return null;

  const icon =
    current.iconType === "trash" ? (
      <Trash2 size={15} />
    ) : current.iconType === "check" ? (
      <Check size={15} />
    ) : null;

  return (
    <RootfinConfirmModal
      key={current.dialogId}
      open={true}
      onClose={handleClose}
      onConfirm={handleConfirm}
      title={current.title}
      description={current.description}
      cancelLabel={current.cancelLabel || "Cancel"}
      confirmLabel={current.confirmLabel || "OK"}
      confirmIcon={icon}
      variant={current.variant || "primary"}
      hideCancel={current.mode === "alert"}
    />
  );
};

export default RootfinConfirmModal;
