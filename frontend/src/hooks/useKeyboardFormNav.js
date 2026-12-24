import { useEffect, useRef } from "react";

const FIELD_SELECTOR = [
  'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'button[data-kb-trigger="true"]:not([disabled])',
].join(", ");

const isElementVisible = (el) => {
  if (!el || typeof el.getBoundingClientRect !== "function") return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
};

const isSkippableField = (el) => {
  if (!el) return true;
  if (el.getAttribute("data-kb-skip") === "true") return true;
  if (el.tabIndex === -1 && el.getAttribute("data-kb-trigger") !== "true") return true;
  // Skip read-only text fields unless they are explicit dropdown triggers (e.g. VendorDropdown)
  if (el.tagName === "INPUT" && el.readOnly && el.getAttribute("data-kb-trigger") !== "true") {
    return true;
  }
  return !isElementVisible(el);
};

/**
 * Returns all keyboard-navigable form fields inside the container in DOM order.
 */
export const getNavigableFields = (container) => {
  if (!container) return [];
  const candidates = Array.from(container.querySelectorAll(FIELD_SELECTOR));
  return candidates.filter((el) => !isSkippableField(el));
};

/**
 * Focuses an element and selects its text when appropriate for rapid overwrite.
 */
export const focusAndSelectField = (el) => {
  if (!el) return false;
  try {
    el.focus({ preventScroll: false });
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (
      el.tagName === "INPUT" &&
      !el.readOnly &&
      el.getAttribute("role") !== "combobox" &&
      !["date", "time", "datetime-local", "month", "week", "color", "range"].includes(el.type)
    ) {
      el.select?.();
    }
    return true;
  } catch {
    return false;
  }
};

/**
 * Moves keyboard focus to the next (+1) or previous (-1) navigable field
 * within the closest `[data-kb-form="true"]` container.
 */
export const focusNextField = (fromEl, containerOverride = null, direction = 1) => {
  const container =
    containerOverride ||
    fromEl?.closest?.('[data-kb-form="true"]') ||
    document.querySelector('[data-kb-form="true"]');

  if (!container) return false;
  const fields = getNavigableFields(container);
  if (fields.length === 0) return false;

  let currentIdx = fields.indexOf(fromEl);
  if (currentIdx === -1 && fromEl) {
    // Handle case where focus is inside a composite widget (e.g., react-select container)
    currentIdx = fields.findIndex((f) => f.contains(fromEl) || fromEl.contains(f));
  }

  if (currentIdx === -1) {
    return focusAndSelectField(direction > 0 ? fields[0] : fields[fields.length - 1]);
  }

  const nextIdx = currentIdx + direction;
  if (nextIdx >= 0 && nextIdx < fields.length) {
    return focusAndSelectField(fields[nextIdx]);
  }
  return false;
};

/**
 * Maps any list or detail route to its corresponding "create new" route
 * for the single-key `N` shortcut. Returns null if already on a /new or /edit page.
 */
const NEW_ROUTE_RULES = [
  { prefix: "/purchase/bills", target: "/purchase/bills/new" },
  { prefix: "/purchase/orders", target: "/purchase/orders/new" },
  { prefix: "/purchase/vendor-credits", target: "/purchase/vendor-credits/new" },
  { prefix: "/purchase/vendors", target: "/purchase/vendors/new" },
  { prefix: "/purchase/receives", target: "/purchase/receives/new" },
  { prefix: "/sales/invoices", target: "/sales/invoices/new" },
  { prefix: "/sales/customers", target: "/sales/customers/new" },
  { prefix: "/sales/orders", target: "/sales/orders/new" },
  { prefix: "/credit-notes", target: "/credit-notes/new" },
  { prefix: "/inventory/transfer-orders", target: "/inventory/transfer-orders/new" },
  { prefix: "/inventory/store-orders", target: "/inventory/store-orders/new" },
  { prefix: "/inventory/adjustments", target: "/inventory/adjustments/new" },
  { prefix: "/inventory/packages", target: "/inventory/packages/new" },
  { prefix: "/shoe-sales/items", target: "/shoe-sales/items/new" },
  { prefix: "/shoe-sales/item-groups", target: "/shoe-sales/item-groups/new" },
  { prefix: "/shoe-sales/price-lists", target: "/shoe-sales/price-lists/new" },
  { prefix: "/manage-users/existing-users", target: "/manage-users/add-user" },
  { prefix: "/ManageStores", target: "/manage-users/add-user" },
];

export const resolveNewRouteForPath = (pathname = "") => {
  const clean = String(pathname || "").replace(/\/+$/, "");
  if (!clean || clean.endsWith("/new") || clean.endsWith("/edit") || clean.endsWith("/add-user")) {
    return null;
  }
  for (const rule of NEW_ROUTE_RULES) {
    if (clean === rule.prefix || clean.startsWith(`${rule.prefix}/`)) {
      return rule.target;
    }
  }
  return null;
};

const isModalOpen = () => {
  if (typeof document === "undefined") return false;
  // Detect visible modal overlays (excluding hidden iframes and toasts)
  return Boolean(
    document.querySelector(
      '.rf-modal-backdrop, [data-kb-modal="true"], [role="dialog"][aria-modal="true"]'
    )
  );
};

const isTypingElement = (el, { allowNonAlphaInputs = false } = {}) => {
  if (!el) return false;
  const tag = (el.tagName || "").toUpperCase();
  if (el.isContentEditable) return true;
  if (tag === "TEXTAREA") return true;
  if (tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (el.type || "text").toLowerCase();
    if (["checkbox", "radio", "button", "submit", "reset"].includes(type)) return false;
    if (allowNonAlphaInputs && ["number", "date", "time", "datetime-local", "month", "week"].includes(type)) {
      return false;
    }
    if (el.readOnly && el.getAttribute("data-kb-trigger") !== "true") return false;
    return true;
  }
  return false;
};

/**
 * Rapid keyboard navigation for high-volume billing/invoicing forms:
 * - Enter: move to next field (Shift+Enter: previous field)
 * - Esc: blur current field (so user can immediately tap S to save)
 * - Ctrl+S / Cmd+S / Alt+S: save immediately from anywhere in the form
 * - S (single key when not typing in a text field): save immediately
 * - Alt+D: save as draft (when onSaveDraft is supplied)
 * - Alt+N: add a new line item row (when onAddRow is supplied)
 */
export const useKeyboardFormNav = ({
  containerRef,
  onSave,
  onSaveDraft,
  onAddRow,
  enabled = true,
  autoFocusFirst = true,
} = {}) => {
  const callbacksRef = useRef({ onSave, onSaveDraft, onAddRow });
  callbacksRef.current = { onSave, onSaveDraft, onAddRow };

  // Auto-focus the primary entry field when the form opens
  useEffect(() => {
    if (!enabled || !autoFocusFirst) return;
    const timer = setTimeout(() => {
      const container = containerRef?.current;
      if (!container) return;
      const preferred = container.querySelector('[data-kb-autofocus="true"]');
      if (preferred && !isSkippableField(preferred)) {
        focusAndSelectField(preferred);
        return;
      }
      const fields = getNavigableFields(container);
      if (fields.length > 0) {
        focusAndSelectField(fields[0]);
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [containerRef, enabled, autoFocusFirst]);

  // Enter / Shift+Enter field-to-field navigation inside form container
  useEffect(() => {
    if (!enabled) return;
    const container = containerRef?.current;
    if (!container) return;

    const handleContainerKeyDown = (e) => {
      if (e.defaultPrevented || isModalOpen()) return;
      const target = e.target;
      if (!target) return;

      // Escape inside a regular input blurs it so user can immediately press S to save
      if (e.key === "Escape") {
        // Don't interfere if a dropdown menu is currently open
        if (
          document.querySelector('[data-kb-dropdown-menu="true"]') ||
          document.querySelector(".rf-select__menu")
        ) {
          return;
        }
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") {
          target.blur();
        }
        return;
      }

      if (e.key !== "Enter") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // Let custom Enter handlers (e.g. MRP print+next row, barcode scan, dropdown portals) handle themselves
      if (
        target.getAttribute?.("data-kb-custom-enter") === "true" ||
        target.closest?.('[data-kb-dropdown-menu="true"]') ||
        target.closest?.(".rf-select")
      ) {
        return;
      }

      // Let normal buttons click on Enter unless tagged as a dropdown trigger
      if (target.tagName === "BUTTON" && target.getAttribute("data-kb-trigger") !== "true") {
        return;
      }

      // Allow multi-line typing in textareas unless explicitly opted in
      if (target.tagName === "TEXTAREA" && target.getAttribute("data-kb-enter-next") !== "true") {
        return;
      }

      e.preventDefault();
      focusNextField(target, container, e.shiftKey ? -1 : 1);
    };

    container.addEventListener("keydown", handleContainerKeyDown);
    return () => container.removeEventListener("keydown", handleContainerKeyDown);
  }, [containerRef, enabled]);

  // Global save / draft / add-row keyboard shortcuts
  useEffect(() => {
    if (!enabled) return;

    const handleWindowKeyDown = (e) => {
      if (e.defaultPrevented || isModalOpen()) return;
      if (
        document.querySelector('[data-kb-dropdown-menu="true"]') ||
        document.querySelector(".rf-select__menu")
      ) {
        return;
      }

      const key = (e.key || "").toLowerCase();

      // Ctrl+S / Cmd+S / Alt+S -> Save from anywhere
      if (key === "s" && (e.ctrlKey || e.metaKey || e.altKey)) {
        if (callbacksRef.current.onSave) {
          e.preventDefault();
          e.stopPropagation();
          callbacksRef.current.onSave();
        }
        return;
      }

      // Single-key "S" -> Save immediately when not typing letters in a text field
      if (key === "s" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        if (!isTypingElement(document.activeElement, { allowNonAlphaInputs: true }) && callbacksRef.current.onSave) {
          e.preventDefault();
          e.stopPropagation();
          callbacksRef.current.onSave();
        }
        return;
      }

      // Alt+D -> Save as Draft
      if (key === "d" && e.altKey && !e.ctrlKey && !e.metaKey) {
        if (callbacksRef.current.onSaveDraft) {
          e.preventDefault();
          e.stopPropagation();
          callbacksRef.current.onSaveDraft();
        }
        return;
      }

      // Alt+N -> Add new line item row
      if (key === "n" && e.altKey && !e.ctrlKey && !e.metaKey) {
        if (callbacksRef.current.onAddRow) {
          e.preventDefault();
          e.stopPropagation();
          callbacksRef.current.onAddRow();
        }
      }
    };

    window.addEventListener("keydown", handleWindowKeyDown);
    return () => window.removeEventListener("keydown", handleWindowKeyDown);
  }, [enabled]);
};

export default useKeyboardFormNav;
