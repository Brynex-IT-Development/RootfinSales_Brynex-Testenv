import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useParams } from "react-router-dom";
import { Search, ChevronDown } from "lucide-react";
import Header from "../components/Header";
import baseUrl from "../api/api";
import { mapLocNameToWarehouse as mapWarehouse } from "../utils/warehouseMapping";
import useSidebar from "../hooks/useSidebar";
import { getActiveStores, getUserStoreName, isWarehouseStore } from "../utils/storeService";
import { isAdminOrSuperAdmin } from "../utils/roleUtils";

// Store picker. Keyboard: Enter moves on, ↓ or typing opens the list, ↑/↓ choose, Enter picks, Esc closes.
const WarehouseDropdown = ({ value, onChange, options, placeholder = "Select warehouse...", disabled = false, triggerRef, onEnterNext, onEnterPrev }) => {
  const buttonRef = useRef(null);
  const dropdownRef = useRef(null);
  const listRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0 });

  const updatePos = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setDropdownPos({
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
    });
  };

  const filterOptions = (term) => options.filter((opt) => opt.toLowerCase().includes(term.trim().toLowerCase()));
  const filteredOptions = filterOptions(searchTerm);

  const openList = (initialSearch = "") => {
    if (disabled) return;
    updatePos();
    setSearchTerm(initialSearch);
    const current = filterOptions(initialSearch).indexOf(value);
    setHighlight(initialSearch ? 0 : Math.max(0, current));
    setIsOpen(true);
  };

  const closeList = (refocus = true) => {
    setIsOpen(false);
    setSearchTerm("");
    if (refocus) setTimeout(() => buttonRef.current?.focus(), 0);
  };

  const pick = (option, moveOn) => {
    onChange(option);
    setIsOpen(false);
    setSearchTerm("");
    setTimeout(() => {
      if (moveOn && onEnterNext) onEnterNext();
      else buttonRef.current?.focus();
    }, 0);
  };

  const toggleDropdown = (e) => {
    if (disabled) return;
    e.stopPropagation();
    if (isOpen) closeList();
    else openList();
  };

  const handleTriggerKeyDown = (e) => {
    if (disabled || isOpen) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey) onEnterPrev?.();
      else onEnterNext?.();
    } else if (e.key === "ArrowDown" || e.key === " ") {
      e.preventDefault();
      openList();
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      onEnterPrev?.();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onEnterNext?.();
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openList(e.key);
    }
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(filteredOptions.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const option = filteredOptions[highlight];
      if (option) pick(option, !e.shiftKey);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeList();
    }
  };

  useEffect(() => {
    const handleClick = (e) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target)
      ) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    if (isOpen) {
      updatePos();
      setTimeout(updatePos, 0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const follow = () => updatePos();
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [isOpen]);

  // Keep the highlighted store in view
  useEffect(() => {
    if (!isOpen) return;
    listRef.current?.children[highlight]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, highlight]);

  const selectedLabel = value || placeholder;

  const dropdownPortal = isOpen && !disabled ? (
    <div
      ref={dropdownRef}
      style={{
        position: "fixed",
        top: dropdownPos.top,
        left: dropdownPos.left,
        width: dropdownPos.width,
        zIndex: 999999,
      }}
    >
      <div className="rounded-lg border border-gray-200 bg-white shadow-xl max-h-60 overflow-y-auto">
        <div className="flex items-center gap-2 p-2 border-b border-gray-100">
          <Search size={14} className="text-gray-400 ml-1" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setHighlight(0);
            }}
            onKeyDown={handleSearchKeyDown}
            onFocus={(e) => {
              const end = e.target.value.length;
              e.target.setSelectionRange(end, end);
            }}
            onBlur={(e) => {
              const next = e.relatedTarget;
              if (next && (dropdownRef.current?.contains(next) || next === buttonRef.current)) return;
              setIsOpen(false);
              setSearchTerm("");
            }}
            placeholder="Search stores..."
            data-store-search
            className="flex-1 rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-800 placeholder:text-gray-400 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
            onClick={(e) => e.stopPropagation()}
            autoFocus
          />
        </div>
        <div className="py-1" ref={listRef} role="listbox">
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2 text-sm text-gray-500">No stores found</div>
          ) : (
            filteredOptions.map((option, index) => (
              <div
                key={option}
                role="option"
                aria-selected={value === option}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(option, false)}
                className={`px-3.5 py-2 text-sm cursor-pointer transition-colors ${
                  index === highlight
                    ? "bg-[#FFF1EC] text-[#C2410C] font-semibold"
                    : value === option
                    ? "text-[#212121] font-semibold"
                    : "text-gray-800 hover:bg-gray-50"
                }`}
              >
                {option}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="relative w-full">
        <button
          type="button"
          ref={(el) => {
            buttonRef.current = el;
            if (triggerRef) triggerRef.current = el;
          }}
          onClick={toggleDropdown}
          onKeyDown={handleTriggerKeyDown}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className={`w-full h-[42px] rounded-[10px] border bg-white text-left text-[13px] transition-colors pl-3.5 pr-2.5 flex items-center justify-between focus:outline-none focus:border-[#F2572B] focus:ring-2 focus:ring-[#F2572B]/15 ${
            disabled
              ? "cursor-not-allowed bg-[#FAFAFA] border-[#E5E5E5] opacity-70"
              : isOpen
              ? "cursor-pointer border-[#F2572B] ring-2 ring-[#F2572B]/15"
              : "cursor-pointer border-[#E5E5E5] hover:border-[#D4D4D8]"
          }`}
        >
          <span className={`truncate pr-2 ${!value ? "text-[#A1A1AA]" : "text-[#212121] font-medium"}`}>
            {selectedLabel}
          </span>
          <span className="flex items-center pl-2.5 border-l border-[#E5E5E5] h-[22px] shrink-0">
            <ChevronDown size={15} className={`text-[#525252] transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
          </span>
        </button>
      </div>
      {typeof document !== "undefined" && document.body && createPortal(dropdownPortal, document.body)}
    </>
  );
};

const REQUIREMENT_MAX = 2000;

const StoreOrderCreate = () => {
  const isSidebarOpen = useSidebar();
  const { id } = useParams();
  const navigate = useNavigate();
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
  const isEditMode = !!id;
  
  // Get user info
  const userStr = localStorage.getItem("rootfinuser");
  const user = userStr ? JSON.parse(userStr) : null;
  const userId = user?.email || user?._id || user?.id || "";
  const userRole = (user?.role || "").toLowerCase().trim();
  const userPower = (user?.power || "").toLowerCase().trim();
  const userLocCode = user?.locCode || "";
  // Role-based admins (super_admin/admin) have no `power` field, so check the role too.
  const isAdmin = isAdminOrSuperAdmin(user) || userPower === "admin" || userPower === "super_admin";
  const isWarehouseUser = !isAdmin && (
    userPower === "warehouse" || userRole === "warehouse_admin" || (Boolean(userLocCode) && isWarehouseStore(userLocCode))
  );
  const isStoreUser = !isAdmin && !isWarehouseUser;
  
  // Get user's location name and warehouse
  const userLocName = getUserStoreName(user);
  const userWarehouse = mapWarehouse(userLocName);
  
  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [orderNumber, setOrderNumber] = useState("");
  const [orderNumberLoading, setOrderNumberLoading] = useState(false);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  // The store's requirement, typed as notes (saved in the order's `reason` field)
  const [requirement, setRequirement] = useState("");
  const [requirementMissing, setRequirementMissing] = useState(false);
  // Older orders were made with items; they stay on the order and are shown read-only
  const [legacyItems, setLegacyItems] = useState([]);
  const requirementRef = useRef(null);
  const orderNumberRef = useRef(null);
  const dateRef = useRef(null);
  const storeButtonRef = useRef(null);
  const cancelButtonRef = useRef(null);
  const draftButtonRef = useRef(null);
  const submitButtonRef = useRef(null);
  // Branch stores (non-warehouse) from the backend store list
  const branchStoreNames = getActiveStores().filter((st) => st.storeType !== "warehouse").map((st) => st.locName).filter(Boolean);
  // Store users order for their own store (read-only); others start with the first branch.
  const [storeWarehouse, setStoreWarehouse] = useState(() =>
    (isStoreUser && userWarehouse) ? userWarehouse : (branchStoreNames[0] || "")
  );
  
  // For store users, only show their own warehouse as option
  const availableWarehouseOptions = isStoreUser && userWarehouse 
    ? [userWarehouse] 
    : branchStoreNames;
  
  // Fetch next order number when creating a new order (not in edit mode)
  useEffect(() => {
    const fetchNextOrderNumber = async () => {
      // Only fetch if not in edit mode and order number is not set
      if (isEditMode || orderNumber) return;
      
      try {
        setOrderNumberLoading(true);
        const response = await fetch(`${API_URL}/api/inventory/store-orders/next-number`);
        if (!response.ok) {
          throw new Error("Failed to fetch next order number");
        }
        const data = await response.json();
        if (data.orderNumber) {
          setOrderNumber(data.orderNumber);
        }
      } catch (error) {
        console.error("Error fetching next order number:", error);
        // Fallback to default format if API fails
        setOrderNumber("SO-00001");
      } finally {
        setOrderNumberLoading(false);
      }
    };

    fetchNextOrderNumber();
  }, [isEditMode, API_URL, orderNumber]);

  // Store users always order for their own store (read-only for them). Previously this
  // only ran when the field was empty, but it starts as the first branch ("Store 1"), so a
  // store 2 user's order showed — and was saved for — Store 1.
  useEffect(() => {
    if (!isEditMode && isStoreUser && userWarehouse && storeWarehouse !== userWarehouse) {
      setStoreWarehouse(userWarehouse);
    }
  }, [isEditMode, isStoreUser, userWarehouse, storeWarehouse]);
  
  // Load store order data if in edit mode
  useEffect(() => {
    if (isEditMode && id) {
      const loadStoreOrder = async () => {
        setLoading(true);
        try {
          const response = await fetch(`${API_URL}/api/inventory/store-orders/${id}`);
          if (!response.ok) throw new Error("Failed to load store order");
          const data = await response.json();
          
          setOrderNumber(data.orderNumber || "");
          if (data.date) setDate(new Date(data.date).toISOString().split('T')[0]);
          setRequirement(data.reason || "");
          setStoreWarehouse(data.storeWarehouse || "");
          setLegacyItems(Array.isArray(data.items) ? data.items : []);
        } catch (error) {
          console.error("Error loading store order:", error);
          alert("Failed to load store order");
          navigate("/inventory/store-orders");
        } finally {
          setLoading(false);
        }
      };
      loadStoreOrder();
    }
  }, [isEditMode, id, API_URL, navigate]);

  // The cursor starts in the requirement box
  useEffect(() => {
    if (!loading) requirementRef.current?.focus({ preventScroll: true });
  }, [loading]);
  
  const focusRequirement = () => focusField(requirementRef.current);

  // Handle save (supports status: "draft" or "pending")
  const handleSave = async (statusToSave = "pending") => {
    if (saving) return;
    if (!date || !storeWarehouse) {
      alert("Please fill in all required fields");
      return;
    }

    const notes = requirement.trim();
    if (!notes && legacyItems.length === 0) {
      setRequirementMissing(true);
      focusRequirement();
      return;
    }
    
    setSaving(true);
    try {
      const orderData = {
        orderNumber: orderNumber || undefined, // Backend will auto-generate if not provided
        date: date ? new Date(date).toISOString() : new Date().toISOString(),
        reason: notes,
        storeWarehouse,
        status: statusToSave,
        userId,
        locCode: userLocCode || "",
      };
      
      const url = isEditMode 
        ? `${API_URL}/api/inventory/store-orders/${id}`
        : `${API_URL}/api/inventory/store-orders`;
      const method = isEditMode ? "PUT" : "POST";
      
      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(orderData),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to save store order");
      }
      
      await response.json();
      const statusLabel = statusToSave === "draft" ? "Draft" : "Pending";
      alert(`Store order ${isEditMode ? "updated" : "created"} successfully as ${statusLabel}`);
      navigate("/inventory/store-orders");
    } catch (error) {
      console.error("Error saving store order:", error);
      alert(error.message || "Failed to save store order. Please try again.");
    } finally {
      setSaving(false);
    }
  };
  
  // ── Keyboard: Enter / ↓ go to the next field, Shift+Enter / ↑ go back ──
  // Order: order no. → date → store (when it can change) → requirement → Submit
  const fieldOrder = () => [
    orderNumberRef.current && !orderNumberRef.current.disabled ? orderNumberRef.current : null,
    dateRef.current,
    storeButtonRef.current && !storeButtonRef.current.disabled ? storeButtonRef.current : null,
    requirementRef.current,
    submitButtonRef.current,
  ].filter(Boolean);

  const focusField = (el) => {
    if (!el) return;
    el.focus();
    if (el === requirementRef.current) {
      const end = el.value.length;
      el.setSelectionRange(end, end);
    } else if (el.tagName === "INPUT" && el.type === "text") {
      el.select();
    }
  };

  const moveFrom = (el, step) => {
    const list = fieldOrder();
    const index = list.indexOf(el);
    if (index === -1) return;
    const next = list[index + step];
    if (next) focusField(next);
  };

  // Single-line fields (order number, date): Enter / Shift+Enter. The order number also takes
  // ↑/↓, and ←/→ (always when it is read-only, at the start/end of the text when editing it).
  const handleFieldKeyDown = (e) => {
    const el = e.target;
    if (e.key === "Enter") {
      e.preventDefault();
      moveFrom(el, e.shiftKey ? -1 : 1);
      return;
    }
    if (el.type === "date") return; // arrows change the day / month / year
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveFrom(el, e.key === "ArrowUp" ? -1 : 1);
      return;
    }
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const { value, selectionStart, selectionEnd } = el;
      const noSelection = selectionStart === selectionEnd;
      const atEdge = e.key === "ArrowRight" ? selectionEnd === value.length : selectionStart === 0;
      if (el.readOnly || (noSelection && atEdge)) {
        e.preventDefault();
        moveFrom(el, e.key === "ArrowLeft" ? -1 : 1);
      }
    }
  };

  // Requirement box: Enter is a new line. Enter on an empty last line, or ↓ on the last line,
  // goes to Submit; ↑ on the first line or Shift+Enter goes back; Ctrl+Enter saves.
  const handleRequirementKeyDown = (e) => {
    const box = e.target;
    const { value, selectionStart, selectionEnd } = box;
    const noSelection = selectionStart === selectionEnd;

    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSave("pending");
      return;
    }
    if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      moveFrom(box, -1);
      return;
    }
    if (e.key === "Enter") {
      if (!value.trim()) {
        e.preventDefault();
        setRequirementMissing(true);
        return;
      }
      const atEnd = noSelection && selectionStart === value.length;
      if (atEnd && /\n[ \t]*$/.test(value)) {
        e.preventDefault();
        setRequirement(value.replace(/\s+$/, ""));
        submitButtonRef.current?.focus();
      }
      return;
    }
    if (e.key === "ArrowUp" && noSelection && !value.slice(0, selectionStart).includes("\n")) {
      e.preventDefault();
      moveFrom(box, -1);
      return;
    }
    if (e.key === "ArrowDown" && noSelection && !value.slice(selectionEnd).includes("\n")) {
      e.preventDefault();
      submitButtonRef.current?.focus();
    }
  };

  // Header buttons: ←/→ between them, ↑ or Shift+Enter back to the requirement
  const handleButtonKeyDown = (e) => {
    const buttons = [cancelButtonRef.current, draftButtonRef.current, submitButtonRef.current].filter(
      (b) => b && !b.disabled
    );
    const index = buttons.indexOf(e.currentTarget);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = buttons[index + (e.key === "ArrowRight" ? 1 : -1)];
      next?.focus();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown" || (e.key === "Enter" && e.shiftKey)) {
      e.preventDefault();
      focusField(requirementRef.current);
    }
  };
  
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFA]">
        <Header title={isEditMode ? "Edit Store Order" : "Add New Store Order"} />
        <div className={`transition-all duration-300 p-8 min-h-screen flex items-center justify-center ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
          <div className="text-[#7A7A7A] font-medium text-[13px]">Loading store order...</div>
        </div>
      </div>
    );
  }
  
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#212121]">
      <Header title={isEditMode ? "Edit Store Order" : "Add New Store Order"} />
      <div className={`transition-all duration-300 ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
        {/* Clean Page Title Header */}
        <div className="bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[18px] font-semibold text-[#212121]">
            {isEditMode ? "Edit Store Order" : "Add New Store Order"}
          </h1>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              ref={cancelButtonRef}
              type="button"
              onKeyDown={handleButtonKeyDown}
              onClick={() => navigate("/inventory/store-orders")}
              disabled={saving}
              className="rf-btn-cancel !h-[38px] !px-4 !text-[13px] disabled:opacity-50"
            >
              Cancel
            </button>
            {!isEditMode && (
              <button
                ref={draftButtonRef}
                type="button"
                onKeyDown={handleButtonKeyDown}
                onClick={() => handleSave("draft")}
                disabled={saving || !date || !storeWarehouse}
                className="h-[38px] px-4 border border-[#E5E5E5] text-[#212121] hover:bg-[#FAFAFA] rounded-[10px] text-[13px] font-medium transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer bg-white"
              >
                <span>Save as Draft</span>
              </button>
            )}
            <button
              ref={submitButtonRef}
              type="button"
              onKeyDown={handleButtonKeyDown}
              onClick={() => handleSave("pending")}
              disabled={saving || !date || !storeWarehouse}
              className="rf-btn-primary !h-[38px] !px-5 !text-[13px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{saving ? "Saving..." : isEditMode ? "Update Order" : "Submit Order"}</span>
            </button>
          </div>
        </div>
        <div className="p-5 md:p-6 space-y-5">

          <div className="bg-white rounded-[16px] p-6 border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
              {/* Order Number */}
              <div>
                <label className="rf-field-label">
                  Order Number <span className="text-[#EF4444]">*</span>
                </label>
                <div className="flex items-center h-[42px] border border-[#E5E5E5] rounded-[10px] pl-3.5 pr-1.5 bg-white focus-within:ring-2 focus-within:ring-[#F2572B]/15 focus-within:border-[#F2572B] transition-colors">
                  <input
                    ref={orderNumberRef}
                    type="text"
                    onKeyDown={handleFieldKeyDown}
                    value={orderNumberLoading ? "Generating..." : orderNumber}
                    onChange={(e) => {
                      if (!isEditMode) return;
                      setOrderNumber(e.target.value);
                    }}
                    placeholder={orderNumberLoading ? "Generating..." : "SO-00001"}
                    readOnly={!isEditMode}
                    disabled={orderNumberLoading}
                    className={`flex-1 h-full text-[13px] font-medium text-[#212121] placeholder:text-[#A1A1AA] border-0 outline-none bg-transparent min-w-0 ${
                      orderNumberLoading ? "opacity-50" : ""
                    }`}
                  />
                  <span className="h-[28px] px-3 rounded-[7px] text-[12px] font-semibold text-[#F2572B] bg-[#FDE3D9] inline-flex items-center justify-center shrink-0">
                    Auto
                  </span>
                </div>
              </div>

              {/* Date */}
              <div>
                <label className="rf-field-label">
                  Date <span className="text-[#EF4444]">*</span>
                </label>
                <input
                  ref={dateRef}
                  type="date"
                  value={date}
                  onKeyDown={handleFieldKeyDown}
                  onChange={(e) => setDate(e.target.value)}
                  className="rf-input !h-[42px] cursor-pointer"
                />
              </div>

              {/* Store / Warehouse */}
              <div>
                <label className="rf-field-label">
                  Store <span className="text-[#EF4444]">*</span>
                </label>
                <WarehouseDropdown
                  value={storeWarehouse}
                  onChange={(value) => setStoreWarehouse(value)}
                  options={availableWarehouseOptions}
                  placeholder="Select Store"
                  disabled={isStoreUser}
                  triggerRef={storeButtonRef}
                  onEnterNext={() => moveFrom(storeButtonRef.current, 1)}
                  onEnterPrev={() => moveFrom(storeButtonRef.current, -1)}
                />
              </div>

              {/* Destination Warehouse */}
              <div>
                <label className="rf-field-label">Order From</label>
                <div className="w-full h-[42px] rounded-[10px] border border-[#E5E5E5] bg-[#FAFAFA] px-3.5 flex items-center text-[13px] font-medium text-[#212121] cursor-not-allowed">
                  Warehouse
                </div>
              </div>
            </div>

            {/* Requirement */}
            <div>
              <div className="flex items-end justify-between mb-1.5">
                <label htmlFor="store-order-requirement" className="rf-field-label !mb-0">
                  Requirement <span className="text-[#EF4444]">*</span>
                </label>
                <span className={`text-[11px] tabular-nums ${requirement.length >= REQUIREMENT_MAX ? "text-[#DC2626]" : "text-[#A1A1AA]"}`}>
                  {requirement.length}/{REQUIREMENT_MAX}
                </span>
              </div>
              <textarea
                id="store-order-requirement"
                ref={requirementRef}
                rows={12}
                value={requirement}
                onChange={(e) => {
                  setRequirement(e.target.value);
                  if (requirementMissing) setRequirementMissing(false);
                }}
                onKeyDown={handleRequirementKeyDown}
                placeholder="Type what the store needs"
                maxLength={REQUIREMENT_MAX}
                aria-invalid={requirementMissing || undefined}
                className={`w-full rounded-[10px] border bg-white p-4 text-[14px] leading-6 text-[#212121] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 resize-y min-h-[220px] transition-colors ${
                  requirementMissing
                    ? "border-[#EF4444] bg-[#FEF2F2] focus:border-[#EF4444] focus:ring-[#EF4444]/15"
                    : "border-[#E5E5E5] focus:border-[#F2572B] focus:ring-[#F2572B]/15"
                }`}
              />
              {requirementMissing && (
                <p className="mt-1 text-[12px] font-medium text-[#DC2626]">Type what the store needs</p>
              )}
            </div>
          </div>

          {/* Items on older orders (made before notes) — kept as they were */}
          {legacyItems.length > 0 && (
            <div className="bg-white rounded-[12px] border border-[#E5E5E5] overflow-hidden">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="bg-[#1B1B1B] text-white text-[11px] font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Item</th>
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4 text-right">Quantity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0]">
                  {legacyItems.map((item, index) => (
                    <tr key={item._id || index}>
                      <td className="py-3 px-4 font-medium text-[#1B1B1B]">{item.itemName || "-"}</td>
                      <td className="py-3 px-4 text-[#525252]">{item.itemSku || "-"}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{item.quantity || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StoreOrderCreate;
