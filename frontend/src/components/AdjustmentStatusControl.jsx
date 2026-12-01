/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import baseUrl from "../api/api";

const STATUSES = [
  { value: "draft", label: "Draft", pill: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]" },
  { value: "adjusted", label: "Adjusted", pill: "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]" },
];

const confirmChange = async (next) => {
  const options = next === "adjusted"
    ? {
        title: "Mark as Adjusted?",
        description: "The quantities in this adjustment will be applied to stock.",
        confirmLabel: "Mark as Adjusted",
      }
    : {
        title: "Revert to Draft?",
        description: "The stock changes made by this adjustment will be reversed.",
        confirmLabel: "Revert to Draft",
      };
  if (typeof window.rfConfirm === "function") {
    return window.rfConfirm({ ...options, cancelLabel: "Cancel", variant: "primary", iconType: "check" });
  }
  return window.confirm(`${options.title}\n${options.description}`);
};

const notify = (message) => {
  if (typeof window.rfAlert === "function") window.rfAlert(message);
  else window.alert(message);
};

/**
 * Status of an inventory adjustment (Draft / Adjusted) with a menu to change it.
 * Draft -> Adjusted applies the quantities to stock; Adjusted -> Draft reverses them
 * (the backend does both and refuses a change that would make stock negative).
 */
const AdjustmentStatusControl = ({ adjustmentId, status, onChanged, size = "md" }) => {
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const current = STATUSES.find((s) => s.value === status) || STATUSES[0];

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (menuRef.current?.contains(e.target) || buttonRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    const onScroll = () => setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const toggle = (e) => {
    e.stopPropagation();
    if (saving) return;
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const MENU_HEIGHT = 96;
      const openUp = window.innerHeight - rect.bottom < MENU_HEIGHT + 12;
      setPos({
        top: openUp ? rect.top - MENU_HEIGHT - 4 : rect.bottom + 4,
        left: Math.min(rect.left, window.innerWidth - 200),
      });
    }
    setOpen((o) => !o);
  };

  const choose = async (next, e) => {
    e.stopPropagation();
    setOpen(false);
    if (next === current.value) return;
    if (!(await confirmChange(next))) return;
    setSaving(true);
    try {
      const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
      const response = await fetch(`${API_URL}/api/inventory/adjustments/${adjustmentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        notify(data?.message || "Could not change the status. Please try again.");
        return;
      }
      onChanged?.(data || { status: next });
    } catch (error) {
      console.error("Status change failed:", error);
      notify("Could not change the status. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const sizeClass = size === "sm" ? "h-[26px] px-2 text-[11px]" : "h-[38px] px-3 text-[13px]";

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-no-confirm="true"
        onClick={toggle}
        disabled={saving}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Change status"
        className={`inline-flex items-center gap-1.5 rounded-[8px] border font-semibold cursor-pointer transition-colors disabled:cursor-wait ${current.pill} ${sizeClass}`}
      >
        {saving ? <Loader2 size={12} className="animate-spin" /> : null}
        <span>{size === "sm" ? current.label.toUpperCase() : `Status: ${current.label}`}</span>
        <ChevronDown size={size === "sm" ? 12 : 14} />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[100000] w-[190px] rounded-[10px] border border-[#E5E5E5] bg-white py-1 shadow-xl"
          style={{ top: pos.top, left: pos.left }}
        >
          {STATUSES.map((s) => (
            <button
              key={s.value}
              type="button"
              role="menuitemradio"
              aria-checked={s.value === current.value}
              data-no-confirm="true"
              onClick={(e) => choose(s.value, e)}
              className="flex w-full items-center justify-between px-3.5 py-2 text-left text-[13px] text-[#212121] hover:bg-[#FAFAFA] cursor-pointer"
            >
              <span>{s.value === current.value ? s.label : (s.value === "adjusted" ? "Mark as Adjusted" : "Revert to Draft")}</span>
              {s.value === current.value && <Check size={14} className="text-[#F2572B]" />}
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  );
};

export default AdjustmentStatusControl;
