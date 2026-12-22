import { useState, useEffect, useRef, useMemo } from "react";
import { useEnterToSave } from "../hooks/useEnterToSave";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Search, X, Plus, Trash2, ArrowLeftRight, Package, FileText, ChevronDown } from "lucide-react";
import Head from "../components/Head";
import Header from "../components/Header";
import baseUrl from "../api/api";
import { mapLocNameToWarehouse as mapWarehouse } from "../utils/warehouseMapping";
import useSidebar from "../hooks/useSidebar";
import { getActiveStores, getUserStoreName } from "../utils/storeService";
import { rfConfirm } from "../components/RootfinModal";

const Label = ({ children, required = false }) => (
  <span className={`text-xs font-semibold uppercase tracking-[0.18em] ${required ? "text-[#ef4444]" : "text-[#64748b]"}`}>
    {children}
    {required && <span className="ml-0.5">*</span>}
  </span>
);

const Input = ({ placeholder = "", className = "", ...props }) => {
  const baseClasses = "w-full rounded-md border border-[#d7dcf5] bg-white text-sm text-[#1f2937] placeholder:text-[#9ca3af] focus:border-[#2563eb] focus:outline-none focus:ring-1 focus:ring-[#2563eb] transition-colors";
  const tableInputClasses = "h-[36px] px-[10px] py-[6px]";
  const defaultClasses = "px-3 py-2.5";

  const isTableInput = className.includes("table-input");
  const finalClasses = `${baseClasses} ${isTableInput ? tableInputClasses : defaultClasses} ${className}`;

  return (
    <input
      {...props}
      className={finalClasses}
      placeholder={placeholder}
    />
  );
};

// Keyboard: the box takes focus like a field. Enter moves on (Shift+Enter / ↑ / ← go back,
// → moves on); ↓, Space or a letter opens the list; in the list ↑/↓ choose, Enter picks, Esc closes.
const WarehouseDropdown = ({ value, onChange, options, placeholder = "Select warehouse...", triggerRef, onEnterNext, onEnterPrev }) => {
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
    const dropdownHeight = 250;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUpward = spaceBelow < dropdownHeight && spaceAbove > spaceBelow;

    setDropdownPos({
      top: openUpward ? Math.max(8, rect.top - dropdownHeight - 4) : rect.bottom + 4,
      left: rect.left,
      width: rect.width,
    });
  };

  const filterOptions = (term) => options.filter((opt) => opt.toLowerCase().includes(term.trim().toLowerCase()));
  const filteredOptions = filterOptions(searchTerm);

  const openList = (initialSearch = "") => {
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
    onChange({ target: { value: option } });
    setIsOpen(false);
    setSearchTerm("");
    setTimeout(() => {
      if (moveOn && onEnterNext) onEnterNext();
      else buttonRef.current?.focus();
    }, 0);
  };

  const toggleDropdown = (e) => {
    e.stopPropagation();
    if (isOpen) closeList();
    else openList();
  };

  const handleTriggerKeyDown = (e) => {
    if (isOpen) return;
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

  // Keep the highlighted option in view
  useEffect(() => {
    if (!isOpen) return;
    listRef.current?.children[highlight]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, highlight]);

  const selectedLabel = value || placeholder;

  const dropdownPortal = isOpen ? (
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
      <div className="rounded-[10px] shadow-xl bg-white border border-[#E5E5E5] overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[#F0F0F0] px-3 py-2 bg-[#FAFAFA]">
          <Search size={13} className="text-[#7A7A7A]" />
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
            placeholder="Search..."
            data-warehouse-search
            className="h-7 w-full border-none bg-transparent text-[13px] text-[#212121] outline-none placeholder:text-[#A1A1AA]"
            onClick={(e) => e.stopPropagation()}
            autoFocus
          />
        </div>
        <div ref={listRef} role="listbox" className="py-1 max-h-[220px] overflow-y-auto rf-select__menu-list" style={{ scrollbarWidth: 'thin' }}>
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2.5 text-[12px] text-[#7A7A7A] text-center">No options found</div>
          ) : (
            filteredOptions.map((option, index) => {
              const isSelected = option === value;
              return (
                <div
                  key={option}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlight(index)}
                  onClick={(e) => {
                    e.stopPropagation();
                    pick(option, false);
                  }}
                  className={`px-3.5 py-2 text-[13px] cursor-pointer transition-colors ${
                    index === highlight
                      ? "bg-[#FDE3D9] text-[#C2410C] font-semibold"
                      : isSelected
                      ? "text-[#F2572B] font-semibold"
                      : "text-[#212121]"
                  }`}
                >
                  {option}
                </div>
              );
            })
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
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className={`w-full h-[42px] rounded-[10px] border bg-white text-left text-[13px] transition-colors cursor-pointer pl-3.5 pr-2.5 flex items-center justify-between focus:outline-none focus:border-[#F2572B] focus:ring-2 focus:ring-[#F2572B]/15 ${
            isOpen ? "border-[#F2572B] ring-2 ring-[#F2572B]/15" : "border-[#E5E5E5] hover:border-[#D4D4D8]"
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

// Shared helper to get stock on hand for an item or item group in a specific warehouse
const getStockOnHand = (item, warehouse) => {
  if (!item || !warehouse) return 0;

  // Normalize warehouse names for matching
  const normalizedWarehouse = mapWarehouse(warehouse);
  const warehouseLower = (normalizedWarehouse || warehouse || "").toLowerCase().trim();
  const warehouseBase = warehouseLower.replace(/\s*branch\s*$/i, "").trim();

  // 1. Direct warehouseStocks array (standalone item or item group)
  if (item.warehouseStocks && Array.isArray(item.warehouseStocks) && item.warehouseStocks.length > 0) {
    let totalStock = 0;
    let found = false;
    for (const ws of item.warehouseStocks) {
      if (!ws.warehouse) continue;
      const wsWarehouseRaw = ws.warehouse.toString().trim();
      const normalizedWs = mapWarehouse(wsWarehouseRaw);
      const wsWarehouse = (normalizedWs || wsWarehouseRaw || "").toLowerCase().trim();
      const wsBase = wsWarehouse.replace(/\s*branch\s*$/i, "").trim();

      let matches = false;
      if (wsWarehouse === warehouseLower) {
        matches = true;
      } else if (wsBase && warehouseBase && wsBase === warehouseBase) {
        matches = true;
      } else if (
        (wsWarehouse.includes(warehouseLower) || warehouseLower.includes(wsWarehouse)) &&
        !(warehouseLower === "warehouse" && wsWarehouse !== "warehouse") &&
        !(wsWarehouse === "warehouse" && warehouseLower !== "warehouse")
      ) {
        matches = true;
      }

      if (matches) {
        totalStock += (parseFloat(ws.stockOnHand) || 0);
        found = true;
      }
    }
    if (found) return totalStock;
  }

  // 2. Item group with itemsList or items array
  const variants = Array.isArray(item.itemsList) ? item.itemsList : (Array.isArray(item.items) ? item.items : []);
  if (variants.length > 0) {
    let groupTotal = 0;
    for (const variant of variants) {
      if (variant.warehouseStocks && Array.isArray(variant.warehouseStocks)) {
        for (const ws of variant.warehouseStocks) {
          if (!ws.warehouse) continue;
          const wsWarehouseRaw = ws.warehouse.toString().trim();
          const normalizedWs = mapWarehouse(wsWarehouseRaw);
          const wsWarehouse = (normalizedWs || wsWarehouseRaw || "").toLowerCase().trim();
          const wsBase = wsWarehouse.replace(/\s*branch\s*$/i, "").trim();

          let matches = false;
          if (wsWarehouse === warehouseLower) {
            matches = true;
          } else if (wsBase && warehouseBase && wsBase === warehouseBase) {
            matches = true;
          } else if (
            (wsWarehouse.includes(warehouseLower) || warehouseLower.includes(wsWarehouse)) &&
            !(warehouseLower === "warehouse" && wsWarehouse !== "warehouse") &&
            !(wsWarehouse === "warehouse" && warehouseLower !== "warehouse")
          ) {
            matches = true;
          }

          if (matches) {
            groupTotal += (parseFloat(ws.stockOnHand) || 0);
          }
        }
      }
    }
    return groupTotal;
  }

  return 0;
};

// Helper to check if an item is already selected in another row
const isItemAlreadySelected = (item, selectedList = []) => {
  if (!item || !selectedList || selectedList.length === 0) return false;

  const itemId = item._id || item.id || item.itemId;
  const itemSku = (item.sku || item.itemSku || "").trim().toLowerCase();
  const itemName = (item.itemName || item.name || "").trim().toLowerCase();
  const itemGroupId = item.itemGroupId;

  return selectedList.some((selected) => {
    if (!selected) return false;
    const selId = selected._id || selected.id || selected.itemId;
    const selSku = (selected.sku || selected.itemSku || "").trim().toLowerCase();
    const selName = (selected.itemName || selected.name || "").trim().toLowerCase();
    const selGroupId = selected.itemGroupId;

    // Match by ID if both have valid ID
    if (itemId && selId && String(itemId) === String(selId)) {
      return true;
    }
    // Match by SKU if both have non-empty SKU
    if (itemSku && selSku && itemSku === selSku) {
      return true;
    }
    // Match by group and item name if same group
    if (itemGroupId && selGroupId && String(itemGroupId) === String(selGroupId) && itemName && selName && itemName === selName) {
      return true;
    }
    // Match by item name if neither has groupId and neither has SKU
    if (!itemGroupId && !selGroupId && !itemSku && !selSku && itemName && selName && itemName === selName) {
      return true;
    }

    return false;
  });
};

// ItemDropdown Component - filters items by warehouse (same logic as SalesInvoiceCreate)
const ItemDropdown = ({
  rowId,
  value,
  onChange,
  sourceWarehouse,
  destinationWarehouse,
  onSourceStockFetched,
  onDestStockFetched,
  isStoreUser = false,
  userWarehouse = "",
  onFocusChange,
  isEditMode = false,
  orderId = null,
  requestedHint = "",
  requestedGroupId = null,
  selectedItems = [],
  inputRef,
  registerApi,
  onNavigate,
}) => {
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
  const buttonRef = useRef(null);
  const dropdownRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [dropdownPos, setDropdownPos] = useState({
    top: 0,
    left: 0,
    width: 0,
  });
  const [displayedCount, setDisplayedCount] = useState(20); // Show 20 items initially
  const ITEMS_PER_PAGE = 20;

  // Barcode scanning state
  const [inputValue, setInputValue] = useState("");
  const [isProcessingBarcode, setIsProcessingBarcode] = useState(false);
  const autoSelectTimerRef = useRef(null);
  // Keyboard: highlighted row in the list, and key times to tell a scanner from typing
  const [highlight, setHighlight] = useState(0);
  const listRef = useRef(null);
  const keyTimesRef = useRef([]);

  // Filter items by warehouse (for transfer orders, show ALL items regardless of stock)
  const filterItemsByWarehouse = (itemsList, targetWarehouse) => {
    if (!targetWarehouse) return itemsList;

    const targetWarehouseLower = targetWarehouse.toLowerCase().trim();

    // If "Warehouse" is selected (main warehouse view), show ALL items - NO FILTERING
    // This shows combined stock from all warehouses
    if (targetWarehouseLower === "warehouse") {
      console.log("🏢 Warehouse selected - showing ALL items without filtering (combined stock)");
      console.log(`   Total items to show: ${itemsList.length}`);
      return itemsList; // Return all items without any filtering
    }

    // For specific branches/stores, show ALL items that exist in that warehouse
    // (regardless of stock availability - users might want to transfer zero-stock items)
    const filtered = itemsList.filter(item => {
      if (item.warehouseStocks && Array.isArray(item.warehouseStocks) && item.warehouseStocks.length > 0) {
        const hasMatch = item.warehouseStocks.some(ws => {
          if (!ws.warehouse) return false;
          const stockWarehouseRaw = (ws.warehouse || "").toString().trim();
          const stockWarehouse = stockWarehouseRaw.toLowerCase().trim();

          // For store users - NEVER show warehouse stock (confidential)
          if (isStoreUser && (stockWarehouse === "warehouse" || stockWarehouse.includes("warehouse"))) {
            return false;
          }

          if (stockWarehouse === targetWarehouseLower) return true;

          const stockBase = stockWarehouse.replace(/\s*branch\s*$/i, "").trim();
          const targetBase = targetWarehouseLower.replace(/\s*branch\s*$/i, "").trim();
          if (stockBase && targetBase && stockBase === targetBase) return true;

          if (stockWarehouse.includes(targetWarehouseLower) || targetWarehouseLower.includes(stockWarehouse)) return true;
          return false;
        });
        if (hasMatch) return true;
      }
      return false;
    });

    console.log(`🔍 Filtered items for "${targetWarehouse}": ${filtered.length} items`);
    return filtered;
  };

  // Fetch items only (fetch all active items and filter client-side)
  useEffect(() => {
    const fetchItems = async () => {
      setLoading(true);
      try {
        const response = await fetch(`${API_URL}/api/shoe-sales/items?page=1&limit=10000`);
        if (!response.ok) throw new Error("Failed to fetch items");
        const data = await response.json();

        let itemsList = [];
        if (Array.isArray(data)) {
          itemsList = data;
        } else if (data.items && Array.isArray(data.items)) {
          itemsList = data.items;
        } else if (data.data && Array.isArray(data.data)) {
          itemsList = data.data;
        }

        const activeItems = itemsList
          .filter((i) => i?.isActive !== false && String(i?.isActive).toLowerCase() !== "false")
          .map((item) => ({
            _id: item._id || item.id,
            id: item._id || item.id,
            itemName: item.itemName || item.name || "",
            sku: item.sku || "",
            size: item.size || "",
            costPrice: item.costPrice || 0,
            sellingPrice: item.sellingPrice || 0,
            warehouseStocks: item.warehouseStocks || [],
            itemGroupId: item.itemGroupId || null,
            groupName: item.itemGroupName || item.groupName || null,
            isFromGroup: !!item.isFromGroup,
            isGroup: false,
            isActive: true,
          }));

        console.log(`📦 Fetched ${activeItems.length} active items`);

        // Filter by warehouse if source warehouse is selected
        const filteredItems = sourceWarehouse ? filterItemsByWarehouse(activeItems, sourceWarehouse) : [];
        console.log(`🏢 Items after warehouse filter (${sourceWarehouse || 'none'}): ${filteredItems.length}`);

        setItems(filteredItems);
      } catch (error) {
        console.error("Error fetching items:", error);
        setItems([]);
      } finally {
        setLoading(false);
      }
    };
    fetchItems();
  }, [sourceWarehouse, API_URL]);



  useEffect(() => {
    console.log(`🔄 ItemDropdown: value changed:`, value);
    if (value) {
      if (typeof value === 'object' && value !== null) {
        console.log(`   Setting selectedItem to object:`, value);
        setSelectedItem(value);
      } else if (items.length > 0) {
        const item = items.find((i) => i._id === value || i.itemName === value);
        console.log(`   Found item by ID/name:`, item);
        setSelectedItem(item || null);
      } else {
        console.log(`   Items not loaded yet, clearing selectedItem`);
        setSelectedItem(null);
      }
    } else {
      console.log(`   Value is empty, clearing selectedItem`);
      setSelectedItem(null);
    }
  }, [value, items]);

  // Store callbacks in refs to avoid infinite loops
  const onSourceStockFetchedRef = useRef(onSourceStockFetched);
  const onDestStockFetchedRef = useRef(onDestStockFetched);
  useEffect(() => {
    onSourceStockFetchedRef.current = onSourceStockFetched;
    onDestStockFetchedRef.current = onDestStockFetched;
  }, [onSourceStockFetched, onDestStockFetched]);

  // Track previous values to prevent duplicate fetches
  const prevItemRef = useRef(null);
  const prevSourceWarehouseRef = useRef(null);
  const prevDestWarehouseRef = useRef(null);

  // Fetch stock for both warehouses when item or warehouses change
  useEffect(() => {
    const itemKey = selectedItem
      ? (selectedItem.isFromGroup
        ? `${selectedItem.itemGroupId}-${selectedItem.itemName}-${selectedItem.sku || ''}`
        : selectedItem._id)
      : null;

    if (!selectedItem) {
      console.log(`⚠️ No item selected, skipping stock fetch`);
      prevItemRef.current = itemKey;
      prevSourceWarehouseRef.current = sourceWarehouse;
      prevDestWarehouseRef.current = destinationWarehouse;
      return;
    }

    if (!sourceWarehouse || !destinationWarehouse) {
      console.log(`⚠️ Warehouses not selected (source: "${sourceWarehouse}", dest: "${destinationWarehouse}"), skipping stock fetch`);
      prevItemRef.current = itemKey;
      prevSourceWarehouseRef.current = sourceWarehouse;
      prevDestWarehouseRef.current = destinationWarehouse;
      return;
    }

    console.log(`🔄 Triggering stock fetch for item "${selectedItem.itemName}" (source: "${sourceWarehouse}", dest: "${destinationWarehouse}")`);

    // Skip if nothing changed
    if (itemKey === prevItemRef.current &&
      sourceWarehouse === prevSourceWarehouseRef.current &&
      destinationWarehouse === prevDestWarehouseRef.current) {
      return;
    }

    prevItemRef.current = itemKey;
    prevSourceWarehouseRef.current = sourceWarehouse;
    prevDestWarehouseRef.current = destinationWarehouse;

    const fetchStock = async (warehouse, callback) => {
      if (!warehouse) {
        console.warn(`⚠️ No warehouse provided for stock fetch`);
        if (callback) callback(0);
        return;
      }

      const localStock = getStockOnHand(selectedItem, warehouse);

      try {
        const params = new URLSearchParams({ warehouse });

        if (selectedItem.isGroup) {
          params.append('itemGroupId', selectedItem.itemGroupId || selectedItem._id);
          params.append('isGroup', 'true');
        } else if (selectedItem.isFromGroup) {
          params.append('itemGroupId', selectedItem.itemGroupId);
          params.append('itemName', selectedItem.itemName);
          if (selectedItem.sku) params.append('itemSku', selectedItem.sku);
        } else {
          params.append('itemId', selectedItem._id);
        }

        // Exclude current order ID when in edit mode to avoid counting its own draft quantity
        if (isEditMode && orderId) {
          params.append('excludeOrderId', orderId);
        }

        const fullUrl = `${API_URL}/api/inventory/transfer-orders/stock/item?${params}`;
        console.log(`\n📡 Fetching stock for "${selectedItem.itemName}" in warehouse "${warehouse}"`);
        console.log(`   URL: ${fullUrl}`);

        const response = await fetch(fullUrl);
        console.log(`   Response status: ${response.status} ${response.statusText}`);

        if (response.ok) {
          const stockData = await response.json();
          console.log(`✅ Stock data received:`, stockData);

          if (stockData && stockData.success) {
            if (callback) callback(stockData);
          } else {
            console.log(`⚠️ API returned success: false for "${selectedItem.itemName}", falling back to local stock: ${localStock}`);
            if (callback) callback({ success: true, stockOnHand: localStock, currentQuantity: localStock, availableStock: localStock });
          }
        } else {
          console.error(`❌ Failed to fetch stock (${response.status}), falling back to local stock: ${localStock}`);
          if (callback) {
            callback({ success: true, stockOnHand: localStock, currentQuantity: localStock, availableStock: localStock });
          }
        }
      } catch (error) {
        console.error("❌ Error fetching stock:", error);
        if (callback) callback({ success: true, stockOnHand: localStock, currentQuantity: localStock, availableStock: localStock });
      }
    };

    // Fetch stock for both warehouses
    console.log(`🚀 About to fetch stock - callbacks:`, {
      onSourceStockFetched: !!onSourceStockFetchedRef.current,
      onDestStockFetched: !!onDestStockFetchedRef.current
    });

    fetchStock(sourceWarehouse, onSourceStockFetchedRef.current);
    fetchStock(destinationWarehouse, onDestStockFetchedRef.current);
  }, [selectedItem, sourceWarehouse, destinationWarehouse, API_URL, isEditMode, orderId]);

  const updatePos = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const dropdownMaxHeight = 380;
    const spaceBelow = viewportHeight - rect.bottom - 16;
    const spaceAbove = rect.top - 16;

    const dropdownWidth = Math.max(rect.width, 420);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - dropdownWidth - 16));

    // Open upward if space below is too small and there is more space above
    const openUpward = spaceBelow < 320 && spaceAbove > spaceBelow;
    const availableHeight = openUpward ? spaceAbove : spaceBelow;
    const computedMaxHeight = Math.max(160, Math.min(dropdownMaxHeight, availableHeight));

    const top = openUpward
      ? Math.max(8, rect.top - computedMaxHeight - 4)
      : rect.bottom + 4;

    setDropdownPos({
      top: top,
      left: left,
      width: dropdownWidth,
      maxHeight: computedMaxHeight,
      openUpward: openUpward,
    });
  };

  const toggleDropdown = (e) => {
    e.stopPropagation();
    if (!isOpen) updatePos();
    setIsOpen((p) => !p);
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

  const isMatchRequested = (item) => {
    if (!requestedHint && !requestedGroupId) return false;
    if (requestedGroupId && item.itemGroupId && String(item.itemGroupId) === String(requestedGroupId)) return true;
    if (requestedHint) {
      const hintLower = requestedHint.toLowerCase().trim();
      const groupName = (item.groupName || "").toLowerCase().trim();
      const itemName = (item.itemName || "").toLowerCase().trim();
      if (groupName && (groupName === hintLower || groupName.includes(hintLower) || hintLower.includes(groupName))) return true;
      if (itemName && (itemName.includes(hintLower) || hintLower.includes(itemName))) return true;
    }
    return false;
  };

  const filteredItems = useMemo(() => {
    let result = items;

    // Filter out items already selected in other rows
    if (selectedItems && selectedItems.length > 0) {
      result = result.filter(item => !isItemAlreadySelected(item, selectedItems));
    }

    if (searchTerm && searchTerm.trim() !== "") {
      const searchLower = searchTerm.toLowerCase().trim();
      result = result.filter((item) => {
        const itemName = (item?.itemName || "").toLowerCase();
        const sku = (item?.sku || "").toLowerCase();
        const groupName = (item?.groupName || "").toLowerCase();

        return itemName.includes(searchLower) ||
          sku.includes(searchLower) ||
          groupName.includes(searchLower);
      });
    }

    // If requestedHint/groupId is present, sort matching items to the very top
    if (requestedHint || requestedGroupId) {
      const matching = [];
      const others = [];
      result.forEach(item => {
        if (isMatchRequested(item)) {
          matching.push(item);
        } else {
          others.push(item);
        }
      });
      return [...matching, ...others];
    }

    return result;
  }, [items, searchTerm, requestedHint, requestedGroupId, selectedItems]);

  // A scanner types a whole code in one burst (a few ms per key); people type far slower
  const noteKey = (e) => {
    if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
    const now = performance.now();
    const times = keyTimesRef.current;
    if (times.length && now - times[times.length - 1] > 300) times.length = 0;
    times.push(now);
  };
  const typedByScanner = () => {
    const times = keyTimesRef.current;
    if (times.length < 3) return false;
    return (times[times.length - 1] - times[0]) / (times.length - 1) <= 40;
  };

  // meta.moveOn: move the cursor on after the pick (default: only when the cursor is in this picker)
  // meta.scanned: the item came from a barcode scan
  const handleSelectItem = (item, meta = {}) => {
    const active = document.activeElement;
    const hadFocus = active === buttonRef.current || !!dropdownRef.current?.contains(active);
    const scanned = meta.scanned ?? typedByScanner();
    keyTimesRef.current = [];
    if (autoSelectTimerRef.current) {
      clearTimeout(autoSelectTimerRef.current);
      autoSelectTimerRef.current = null;
    }
    setSelectedItem(item);
    onChange(item, { moveOn: meta.moveOn ?? hadFocus, scanned });
    setIsOpen(false);
    setSearchTerm("");
    setInputValue("");
  };

  const closeList = () => {
    setIsOpen(false);
    setSearchTerm("");
    setInputValue("");
    keyTimesRef.current = [];
    setTimeout(() => buttonRef.current?.focus(), 0);
  };

  const openListWith = (text) => {
    updatePos();
    setInputValue(text);
    setSearchTerm(text);
    setIsOpen(true);
  };

  // Enter while the list is open: an exact SKU (scanned code) first, else the highlighted item,
  // else look the code up on the server
  const pickFromList = async () => {
    if (isProcessingBarcode) return;
    const code = (searchTerm || inputValue).trim();
    const scanned = typedByScanner();
    if (code.length >= 3) {
      const exact = items.find((item) => item.sku && item.sku.toLowerCase() === code.toLowerCase());
      if (exact) {
        if (isItemAlreadySelected(exact, selectedItems)) {
          alert(`Item "${exact.itemName}" (${exact.sku}) is already selected in another row.`);
          closeList();
          return;
        }
        handleSelectItem(exact, { scanned });
        return;
      }
    }
    const option = filteredItems[highlight];
    if (option) {
      handleSelectItem(option, { scanned });
      return;
    }
    if (code.length >= 3) {
      setIsProcessingBarcode(true);
      await handleBarcodeScanned(code, scanned);
      setTimeout(() => setIsProcessingBarcode(false), 300);
    }
  };

  const moveHighlight = (step) => {
    if (!filteredItems.length) return;
    const next = Math.max(0, Math.min(filteredItems.length - 1, highlight + step));
    if (next >= displayedCount) setDisplayedCount((count) => count + ITEMS_PER_PAGE);
    setHighlight(next);
  };

  // Keys while the list is open (in the row box or the list's search box)
  const handleListKeyDown = (e) => {
    noteKey(e);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveHighlight(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      pickFromList();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeList();
    } else if (e.key === "Tab") {
      e.preventDefault();
      closeList();
    }
  };

  // Used by the page: a code scanned into a quantity box is sent to the next empty row
  const pickByCode = (raw) => {
    const code = String(raw || "").trim();
    if (!code) return;
    const exact = items.find((item) => item.sku && item.sku.toLowerCase() === code.toLowerCase());
    if (exact) {
      if (isItemAlreadySelected(exact, selectedItems)) {
        alert(`Item "${exact.itemName}" (${exact.sku}) is already selected in another row.`);
        return;
      }
      handleSelectItem(exact, { scanned: true, moveOn: true });
    } else if (items.length === 0) {
      handleBarcodeScanned(code, true);
    } else {
      openListWith(code);
    }
  };

  useEffect(() => {
    if (!registerApi) return;
    registerApi({ pickByCode });
    return () => registerApi(null);
  });

  // Auto-select when only one item matches (for barcode scanning)
  useEffect(() => {
    // Only auto-select if:
    // 1. Dropdown is open
    // 2. There's a search term (user typed/scanned something)
    // 3. Exactly 1 filtered item
    // 4. Not already processing
    if (isOpen && searchTerm && searchTerm.length >= 3 && filteredItems.length === 1 && !isProcessingBarcode) {
      console.log(`🎯 AUTO-SELECT: Only 1 item matches "${searchTerm}"`);
      console.log(`   Item:`, filteredItems[0]);

      // Auto-select after 300ms to ensure user finished typing
      const timer = setTimeout(() => {
        console.log(`✅ AUTO-SELECTING single match:`, filteredItems[0]);
        setIsProcessingBarcode(true);
        handleSelectItem(filteredItems[0]);
        setTimeout(() => setIsProcessingBarcode(false), 300);
      }, 300);

      return () => clearTimeout(timer);
    }
  }, [isOpen, searchTerm, filteredItems, isProcessingBarcode]);

  // Reset pagination and the highlight when the search changes or the list opens
  useEffect(() => {
    setDisplayedCount(ITEMS_PER_PAGE);
    setHighlight(0);
  }, [searchTerm, isOpen]);

  // Keep the highlighted item in view
  useEffect(() => {
    if (!isOpen) return;
    listRef.current?.querySelector(`[data-item-index="${highlight}"]`)?.scrollIntoView({ block: "nearest" });
  }, [isOpen, highlight]);

  // Debug: Log when filteredItems or displayedCount changes
  useEffect(() => {
    console.log(`📊 Dropdown state: displayedCount=${displayedCount}, filteredItems=${filteredItems.length}, showLoadMore=${displayedCount < filteredItems.length}`);
  }, [displayedCount, filteredItems.length]);

  const dropdownPortal = isOpen ? (
    <div
      ref={dropdownRef}
      style={{
        position: "fixed",
        top: `${dropdownPos.top}px`,
        left: `${dropdownPos.left}px`,
        width: `${dropdownPos.width}px`,
        maxHeight: `${dropdownPos.maxHeight || 380}px`,
        zIndex: 999999,
      }}
    >
      <div
        className="rounded-lg shadow-2xl bg-white border border-[#e5e7eb] flex flex-col overflow-hidden"
        style={{ width: '100%', maxHeight: `${dropdownPos.maxHeight || 380}px` }}
      >
        {/* Search input */}
        <div className="flex items-center gap-2 border-b border-[#e5e7eb] px-3 py-2 bg-white">
          <Search size={16} className="text-[#9ca3af]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleListKeyDown}
            onFocus={(e) => {
              const end = e.target.value.length;
              e.target.setSelectionRange(end, end);
            }}
            onBlur={(e) => {
              // Close when the cursor moves to another box (clicks outside are handled on mousedown)
              const next = e.relatedTarget;
              if (!next || next === buttonRef.current || dropdownRef.current?.contains(next)) return;
              setIsOpen(false);
              setSearchTerm("");
              setInputValue("");
            }}
            placeholder={requestedHint ? `Search in "${requestedHint}" or all items...` : "Search items..."}
            data-item-search
            className="h-8 w-full border-none bg-transparent text-sm text-[#111827] outline-none placeholder:text-[#9ca3af]"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            autoFocus
          />
        </div>

        {/* Store Order Request Hint banner inside dropdown */}
        {requestedHint && !searchTerm && (
          <div className="px-3 py-1.5 bg-[#FEF3EE] border-b border-[#FCCAB9] text-[11px] font-semibold text-[#D9431A] flex items-center justify-between">
            <span>Requested Group: <strong>{requestedHint}</strong></span>
            <span className="text-[10px] text-[#F2572B] bg-white px-1.5 py-0.5 rounded border border-[#FCCAB9]">Items listed first</span>
          </div>
        )}

        {/* List of items */}
        <div
          ref={listRef}
          className="py-1 overflow-y-auto overflow-x-hidden flex-1"
          style={{
            scrollbarWidth: 'thin',
            scrollbarColor: '#d1d5db #f9fafb'
          }}
        >
          {loading ? (
            <div className="px-3 py-6 text-center text-sm text-[#6b7280]">Loading items...</div>
          ) : filteredItems.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-[#6b7280]">
              {searchTerm
                ? "No matches found"
                : sourceWarehouse
                  ? `No items available in ${sourceWarehouse}`
                  : "No items available"}
            </div>
          ) : (
            <>
              {/* Render paginated items */}
              {filteredItems.slice(0, displayedCount).map((item, index) => {
                try {
                  const isSelected = selectedItem && (
                    (selectedItem._id && selectedItem._id === item._id) ||
                    (selectedItem.itemName && selectedItem.itemName === item.itemName && selectedItem.sku === item.sku)
                  );
                  const isMatchReq = isMatchRequested(item);
                  // For store users, show stock from their warehouse (or source warehouse if selected)
                  // For admin, show stock from source warehouse
                  const displayWarehouse = (isStoreUser && userWarehouse) ? userWarehouse : (sourceWarehouse || "");
                  const stockOnHand = getStockOnHand(item, displayWarehouse);

                  return (
                    <div
                      key={item._id || item.sku || item.itemName || Math.random()}
                      data-item-index={index}
                      aria-selected={index === highlight}
                      onMouseEnter={() => setHighlight(index)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleSelectItem(item, { scanned: false });
                      }}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleSelectItem(item, { scanned: false });
                      }}
                      className={`px-3 py-2.5 cursor-pointer transition-colors border-b border-[#f3f4f6] last:border-b-0 ${index === highlight
                        ? "bg-[#FDE3D9]"
                        : isSelected
                        ? "bg-[#eff6ff] text-[#1e40af]"
                        : isMatchReq
                          ? "bg-[#FEF3EE]"
                          : ""
                        }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className={`font-medium text-sm ${isSelected ? "text-[#1e40af]" : "text-[#111827]"}`}>
                            {item.itemName || "Unnamed Item"}
                          </div>
                          <div className={`text-xs mt-1 flex items-center gap-1.5 flex-wrap ${isSelected ? "text-[#1e40af]" : "text-[#64748b]"}`}>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${isSelected ? "bg-blue-200 text-blue-800" : "bg-blue-100 text-blue-700"}`}>
                              ITEM
                            </span>
                            {item.groupName && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider bg-purple-100 text-purple-700">
                                {item.groupName}
                              </span>
                            )}
                            {item.size ? <span>• Size: {item.size}</span> : null}
                            {item.sku ? <span>• SKU: {item.sku}</span> : null}
                          </div>
                        </div>
                        <div className="flex flex-col items-end shrink-0">
                          <div className={`text-[10px] uppercase tracking-wider ${isSelected ? "text-[#3b82f6]" : "text-[#9ca3af]"}`}>
                            Current Stock
                          </div>
                          {Number(stockOnHand) > 0 ? (
                            <div className={`text-sm font-semibold mt-0.5 ${isSelected ? "text-[#1e40af]" : "text-[#059669]"}`}>
                              {(Number(stockOnHand) || 0).toFixed(2)} pcs
                            </div>
                          ) : (
                            <div className={`text-sm font-semibold mt-0.5 ${isSelected ? "text-[#dc2626]" : "text-[#dc2626]"}`}>
                              0.00 pcs
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                } catch (error) {
                  console.error("Error rendering item:", error, item);
                  return (
                    <div
                      key={item._id || item.itemName || Math.random()}
                      className="px-3 py-2.5 text-red-500 text-sm"
                    >
                      Error loading item: {item.itemName || "Unknown"}
                    </div>
                  );
                }
              })}

            </>
          )}
        </div>

        {/* Sticky Load More Button - Always visible at bottom */}
        {!loading && filteredItems.length > 0 && displayedCount < filteredItems.length && (
          <div className="sticky bottom-0 px-3 py-2 border-t border-[#e5e7eb] text-center bg-white">
            <button
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                console.log(`📄 Load More clicked: ${displayedCount} → ${displayedCount + ITEMS_PER_PAGE} of ${filteredItems.length}`);
                setDisplayedCount(prev => prev + ITEMS_PER_PAGE);
              }}
              onClick={(e) => {
                e.stopPropagation();
                console.log(`📄 Load More clicked: ${displayedCount} → ${displayedCount + ITEMS_PER_PAGE} of ${filteredItems.length}`);
                setDisplayedCount(prev => prev + ITEMS_PER_PAGE);
              }}
              className="w-full px-3 py-2 text-xs font-medium text-[#2563eb] hover:bg-[#f3f4f6] rounded transition-colors"
            >
              Load More ({displayedCount} of {filteredItems.length})
            </button>
          </div>
        )}

        {/* Items count info - Sticky at bottom when all loaded */}
        {!loading && displayedCount >= filteredItems.length && filteredItems.length > 0 && (
          <div className="sticky bottom-0 px-3 py-1.5 border-t border-[#e5e7eb] text-center text-[10px] text-[#6b7280] bg-white">
            Showing all {filteredItems.length} items
          </div>
        )}
      </div>
    </div>
  ) : null;

  // Handle barcode input in the text field
  const handleInputChange = (e) => {
    const value = e.target.value;
    setInputValue(value);

    // Clear any existing auto-select timer
    if (autoSelectTimerRef.current) {
      clearTimeout(autoSelectTimerRef.current);
    }

    // If user is typing normally, show dropdown with search
    if (value.length > 0) {
      setSearchTerm(value);
      setIsOpen(true);

      // Auto-select after 500ms of no input (barcode scanner finishes typing)
      // Increased to 500ms to ensure scanner has finished
      if (value.length >= 3) { // Reduced minimum length to 3
        autoSelectTimerRef.current = setTimeout(() => {
          console.log(`⏱️ ========== AUTO-SELECT TIMER FIRED ==========`);
          console.log(`   Input value: "${value}"`);
          console.log(`   Available items count:`, items.length);
          console.log(`   Items sample:`, items.slice(0, 3).map(i => ({ sku: i.sku, name: i.itemName })));

          // Try exact SKU match first
          const exactMatch = items.find(item =>
            item.sku && item.sku.toLowerCase() === value.toLowerCase()
          );

          if (exactMatch) {
            if (isItemAlreadySelected(exactMatch, selectedItems)) {
              alert(`Item "${exactMatch.itemName}" (${exactMatch.sku}) is already selected in another row.`);
              setInputValue("");
              setSearchTerm("");
              setIsOpen(false);
              return;
            }
            console.log(`✅ ========== EXACT SKU MATCH FOUND ==========`);
            console.log(`   Item:`, exactMatch);
            setIsProcessingBarcode(true);
            // Use handleSelectItem for consistent behavior
            handleSelectItem(exactMatch);
            setTimeout(() => setIsProcessingBarcode(false), 300);
            return;
          }

          console.log(`   No exact SKU match, trying filtered search...`);

          // If no exact match, try first filtered item (which already excludes selectedItems)
          if (filteredItems.length > 0) {
            console.log(`✅ ========== FIRST FILTERED MATCH FOUND ==========`);
            console.log(`   Item:`, filteredItems[0]);
            setIsProcessingBarcode(true);
            // Use handleSelectItem for consistent behavior
            handleSelectItem(filteredItems[0]);
            setTimeout(() => setIsProcessingBarcode(false), 300);
          } else {
            console.log(`❌ ========== NO MATCHES FOUND ==========`);
            console.log(`   Search value: "${value}"`);
          }
        }, 500); // Increased to 500ms
      }
    } else {
      setIsOpen(false);
    }
  };

  // Keys in the row's item box. With the list open: ↑/↓ choose, Enter picks, Esc closes.
  // With it closed: Enter opens the list on an empty row (never moves on without an item) and
  // goes to the quantity once an item is chosen; ↑/↓ and Shift+Enter move between rows, and
  // typing over a chosen item opens the list to change it.
  const handleKeyDown = (e) => {
    if (isOpen) {
      handleListKeyDown(e);
      return;
    }
    noteKey(e);
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      if (selectedItem) onNavigate?.("qty");
      else if (inputValue.trim().length >= 3) pickFromList();
      else openListWith(inputValue);
    } else if (e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey)) {
      e.preventDefault();
      onNavigate?.("up");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onNavigate?.("down");
    } else if (selectedItem && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openListWith(e.key);
    }
  };

  // Handle barcode scanning for this specific row
  const handleBarcodeScanned = async (scannedSku, scanned = false) => {
    console.log(`🔍 Processing scanned SKU in row ${rowId}: "${scannedSku}"`);

    try {
      const itemsResponse = await fetch(`${API_URL}/api/shoe-sales/items?page=1&limit=10000`);
      if (itemsResponse.ok) {
        const data = await itemsResponse.json();
        const itemsList = Array.isArray(data) ? data : (data.items || data.data || []);
        const foundItem = itemsList.find(item =>
          (item.sku && item.sku.toLowerCase() === scannedSku.toLowerCase()) ||
          (item.itemName && item.itemName.toLowerCase().includes(scannedSku.toLowerCase())) ||
          (item.name && item.name.toLowerCase().includes(scannedSku.toLowerCase()))
        );
        if (foundItem) {
          if (isItemAlreadySelected(foundItem, selectedItems)) {
            alert(`Item "${foundItem.itemName || foundItem.name}" (${foundItem.sku}) is already selected in another row.`);
            setInputValue("");
            setSearchTerm("");
            setIsOpen(false);
            return;
          }
          const itemObj = {
            _id: foundItem._id || foundItem.id,
            id: foundItem._id || foundItem.id,
            itemName: foundItem.itemName || foundItem.name,
            sku: foundItem.sku || "",
            size: foundItem.size || "",
            itemGroupId: foundItem.itemGroupId || null,
            groupName: foundItem.itemGroupName || foundItem.groupName || null,
            isFromGroup: !!foundItem.isFromGroup,
            isGroup: false,
            warehouseStocks: foundItem.warehouseStocks || [],
          };

          // Populate the row (handleItemSelect), close the list and clear the box
          handleSelectItem(itemObj, { scanned });
          return;
        }
      }

      // Item not found
      console.log(`❌ Item not found for SKU: "${scannedSku}"`);
      alert(`Item with SKU "${scannedSku}" not found`);
      setInputValue("");
      setSearchTerm("");
    } catch (error) {
      console.error("Error searching for item:", error);
      alert("Error searching for item. Please try again.");
      setInputValue("");
      setSearchTerm("");
    }
  };

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (autoSelectTimerRef.current) {
        clearTimeout(autoSelectTimerRef.current);
      }
    };
  }, []);

  return (
    <>
      <div className="relative w-full overflow-visible m-0 p-0">
        <input
          ref={(el) => {
            buttonRef.current = el;
            inputRef?.(el);
          }}
          onClick={toggleDropdown}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            console.log(`🎯 Input FOCUSED`);
            onFocusChange && onFocusChange(true);
          }}
          onBlur={(e) => {
            console.log(`👋 Input BLURRED, value: "${inputValue}"`);

            // Small delay to allow click events to fire first
            setTimeout(() => {
              // If there's a value, no item selected yet, and dropdown is open, try to auto-select
              if (!selectedItem && inputValue && inputValue.length >= 3 && isOpen) {
                console.log(`🔍 Blur auto-select triggered for: "${inputValue}"`);

                // Try exact SKU match
                const exactMatch = items.find(item =>
                  item.sku && item.sku.toLowerCase() === inputValue.toLowerCase()
                );

                if (exactMatch) {
                  if (!isItemAlreadySelected(exactMatch, selectedItems)) {
                    console.log(`✅ BLUR - Exact match found:`, exactMatch);
                    handleSelectItem(exactMatch);
                  } else {
                    alert(`Item "${exactMatch.itemName}" (${exactMatch.sku}) is already selected in another row.`);
                    setInputValue("");
                    setSearchTerm("");
                    setIsOpen(false);
                  }
                } else if (filteredItems && filteredItems.length > 0) {
                  console.log(`✅ BLUR - First filtered match:`, filteredItems[0]);
                  handleSelectItem(filteredItems[0]);
                }
              }

              onFocusChange && onFocusChange(false);
            }, 150);
          }}
          type="text"
          placeholder="Type or scan to select an item"
          value={selectedItem ? selectedItem.itemName : inputValue}
          data-handle-enter="true"
          className="rf-input !h-[40px] bg-white cursor-text"
        />
      </div>
      {typeof document !== "undefined" && document.body && createPortal(dropdownPortal, document.body)}
    </>
  );
};

const TransferOrderCreate = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isSidebarOpen = useSidebar();
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
  const isEditMode = !!id;

  // Get user info
  const userStr = localStorage.getItem("rootfinuser");
  const user = userStr ? JSON.parse(userStr) : null;
  const userId = user?.email || user?._id || user?.id || "";
  const isAdmin = user?.power === "admin";
  const userLocCode = user?.locCode || "";

  // Fallback locations mapping
  const fallbackLocations = [];

  // Get user's location name and warehouse
  let userLocName = "";
  if (user?.locCode) {
    const location = fallbackLocations.find(loc => loc.locCode === user.locCode || loc.locCode === String(user.locCode));
    if (location) {
      userLocName = location.locName;
    }
  }
  if (!userLocName) {
    userLocName = getUserStoreName(user);
  }
  const userWarehouse = mapWarehouse(userLocName);

  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [transferOrderNumber, setTransferOrderNumber] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [sourceWarehouse, setSourceWarehouse] = useState("");
  const [destinationWarehouse, setDestinationWarehouse] = useState("");
  const [tableRows, setTableRows] = useState([{
    id: 1,
    item: null,
    itemId: null,
    itemGroupId: null,
    itemName: "",
    itemSku: "",
    sourceQuantity: 0,
    sourceInTransit: 0,
    sourceDraft: 0,
    sourceTotal: 0,
    destQuantity: 0,
    quantity: "",
    requestedGroupName: "",
    requestedQuantity: ""
  }]);
  const [storeOrderPrefillInfo, setStoreOrderPrefillInfo] = useState(null);
  const [isItemInputFocused, setIsItemInputFocused] = useState(false);

  // Bulk Add Items states
  const [showBulkAddModal, setShowBulkAddModal] = useState(false);
  const [bulkScanInput, setBulkScanInput] = useState("");
  const [bulkScannedItems, setBulkScannedItems] = useState([]); // Array of {item, quantity, sku}
  const [bulkItems, setBulkItems] = useState([]); // All items for bulk add modal
  const [bulkItemsLoading, setBulkItemsLoading] = useState(false);
  const bulkScanInputRef = useRef(null);
  const bulkScanBufferRef = useRef("");
  const bulkScanTimeoutRef = useRef(null);

  // Keyboard navigation
  const orderNumberRef = useRef(null);
  const dateRef = useRef(null);
  const sourceButtonRef = useRef(null);
  const destButtonRef = useRef(null);
  const descriptionRef = useRef(null);
  const cancelButtonRef = useRef(null);
  const draftButtonRef = useRef(null);
  const completeButtonRef = useRef(null);
  const initiateButtonRef = useRef(null);
  const itemInputsRef = useRef({}); // row id -> item box
  const qtyInputsRef = useRef({}); // row id -> quantity box
  const pickerApisRef = useRef({}); // row id -> { pickByCode }
  const pendingFocusRef = useRef(null); // { rowId, field: "item" | "qty", code? } applied after render
  const [focusTick, setFocusTick] = useState(0);
  const qtyBurstRef = useRef({ rowId: null, times: [], text: "", before: "" });

  // Warehouse options come from the backend store list
  const warehouseOptions = getActiveStores().map((st) => st.locName).filter(Boolean);

  // Set default source warehouse for store users
  useEffect(() => {
    if (!isEditMode && !isAdmin && userWarehouse) {
      setSourceWarehouse(userWarehouse);
      console.log(`📍 Auto-setting source warehouse to user's warehouse: "${userWarehouse}"`);
    }
  }, [isEditMode, isAdmin, userWarehouse]);

  // Check for pre-filled data from Store Order (Accept button)
  useEffect(() => {
    if (!isEditMode) {
      const prefillData = sessionStorage.getItem('transferOrderPrefill');
      if (prefillData) {
        try {
          const data = JSON.parse(prefillData);
          console.log('📋 Pre-filling transfer order from store order:', data);

          // Set warehouses first
          const srcWarehouse = data.sourceWarehouse || "Warehouse";
          const destWarehouse = data.destinationWarehouse || "";

          setSourceWarehouse(srcWarehouse);
          setDestinationWarehouse(destWarehouse);
          setReason(data.reason || "");

          const requestedList = (data.requestedItems && data.requestedItems.length > 0)
            ? data.requestedItems
            : (data.items && data.items.length > 0 ? data.items : []);

          if (data.storeOrderNumber || requestedList.length > 0) {
            setStoreOrderPrefillInfo({
              orderNumber: data.storeOrderNumber || "",
              storeOrderId: data.storeOrderId || "",
              requestedItems: requestedList,
              requirementNotes: (data.requirementNotes || "").trim(),
            });
          }

          // Populate rows with requested items/group hints so user can manually select the specific item
          setTimeout(() => {
            if (requestedList.length > 0) {
              setTableRows(requestedList.map((req, idx) => ({
                id: idx + 1,
                item: null,
                itemId: null,
                itemGroupId: req.itemGroupId || null,
                itemName: "",
                itemSku: "",
                requestedGroupName: req.itemName || "",
                requestedQuantity: req.quantity || "",
                sourceQuantity: 0,
                destQuantity: 0,
                sourceTotal: 0,
                quantity: req.quantity ? req.quantity.toString() : "",
              })));
            } else {
              setTableRows([{
                id: 1,
                item: null,
                itemId: null,
                itemGroupId: null,
                itemName: "",
                itemSku: "",
                requestedGroupName: "",
                requestedQuantity: "",
                sourceQuantity: 0,
                destQuantity: 0,
                sourceTotal: 0,
                quantity: "",
              }]);
            }
          }, 100);

          // Clear the session storage after using it
          sessionStorage.removeItem('transferOrderPrefill');
        } catch (error) {
          console.error('Error parsing prefill data:', error);
          sessionStorage.removeItem('transferOrderPrefill');
        }
      }
    }
  }, [isEditMode]);

  // Load transfer order data if in edit mode
  useEffect(() => {
    if (isEditMode && id) {
      const loadTransferOrder = async () => {
        setLoading(true);
        try {
          const response = await fetch(`${API_URL}/api/inventory/transfer-orders/${id}`);
          if (!response.ok) throw new Error("Failed to load transfer order");
          const data = await response.json();

          setTransferOrderNumber(data.transferOrderNumber || "");
          if (data.date) setDate(new Date(data.date).toISOString().split('T')[0]);
          setReason(data.reason || "");
          setSourceWarehouse(data.sourceWarehouse || "");
          setDestinationWarehouse(data.destinationWarehouse || "");

          if (data.items && Array.isArray(data.items)) {
            const rows = data.items.map((item, index) => ({
              id: index + 1,
              item: {
                _id: item.itemId || item.itemGroupId,
                id: item.itemId || item.itemGroupId,
                itemName: item.itemName,
                sku: item.itemSku || "",
                itemGroupId: item.itemGroupId,
                isFromGroup: !!item.itemGroupId,
                isGroup: !item.itemId || item.itemId === item.itemGroupId,
              },
              itemId: item.itemId,
              itemGroupId: item.itemGroupId,
              itemName: item.itemName,
              itemSku: item.itemSku || "",
              sourceQuantity: item.sourceQuantity || 0,
              destQuantity: item.destQuantity || 0,
              quantity: item.quantity?.toString() || "",
            }));
            setTableRows(rows.length > 0 ? rows : [{ id: 1, item: null, itemId: null, itemGroupId: null, itemName: "", itemSku: "", sourceQuantity: 0, destQuantity: 0, quantity: "" }]);
          }
        } catch (error) {
          console.error("Error loading transfer order:", error);
          alert("Failed to load transfer order");
          navigate("/inventory/transfer-orders");
        } finally {
          setLoading(false);
        }
      };
      loadTransferOrder();
    }
  }, [isEditMode, id, API_URL, navigate]);

  // Clear selected items when source warehouse changes (only in create mode when user actually modifies source warehouse)
  const prevSourceWarehouseStateRef = useRef(sourceWarehouse);
  useEffect(() => {
    if (!isEditMode && prevSourceWarehouseStateRef.current && prevSourceWarehouseStateRef.current !== sourceWarehouse) {
      // Reset all table rows to clear selected items
      setTableRows([{
        id: 1,
        item: null,
        itemId: null,
        itemGroupId: null,
        itemName: "",
        itemSku: "",
        sourceQuantity: 0,
        destQuantity: 0,
        quantity: ""
      }]);
    }
    prevSourceWarehouseStateRef.current = sourceWarehouse;
  }, [sourceWarehouse, isEditMode]);

  // Recalculate stock for existing rows when source or destination warehouse changes
  useEffect(() => {
    if (tableRows.length > 0 && (sourceWarehouse || destinationWarehouse)) {
      setTableRows(prevRows =>
        prevRows.map(row => {
          if (!row.item) return row;
          const srcStock = sourceWarehouse ? getStockOnHand(row.item, sourceWarehouse) : row.sourceQuantity;
          const dstStock = destinationWarehouse ? getStockOnHand(row.item, destinationWarehouse) : row.destQuantity;
          return {
            ...row,
            sourceQuantity: srcStock !== undefined ? srcStock : row.sourceQuantity,
            destQuantity: dstStock !== undefined ? dstStock : row.destQuantity,
            sourceTotal: srcStock !== undefined ? srcStock : row.sourceTotal,
          };
        })
      );
    }
  }, [sourceWarehouse, destinationWarehouse]);

  // Handle item selection. meta.moveOn: move the cursor on (to the quantity, or after a scan
  // to the next empty row so the next item can be scanned straight away)
  const handleItemSelect = (rowId, item, meta = {}) => {
    console.log(`🎯 handleItemSelect called for row ${rowId} with item:`, item);
    if (!item) return;

    // Check if this item is already selected in another row
    const otherRows = tableRows.filter(r => r.id !== rowId);
    const isDuplicate = otherRows.some(r => isItemAlreadySelected(item, [{
      _id: r.itemId || r.item?._id || r.item?.id,
      id: r.itemId || r.item?._id || r.item?.id,
      itemId: r.itemId || r.item?._id || r.item?.id,
      sku: r.itemSku || r.item?.sku,
      itemSku: r.itemSku || r.item?.sku,
      itemName: r.itemName || r.item?.itemName,
      name: r.itemName || r.item?.itemName,
      itemGroupId: r.itemGroupId || r.item?.itemGroupId,
    }]));

    if (isDuplicate) {
      alert(`Item "${item.itemName || item.name}" (${item.sku || ''}) is already selected in another row.`);
      if (meta.moveOn) focusItemBox(rowId);
      return;
    }

    if (meta.moveOn) {
      if (meta.scanned) goToNextEmptyRow(rowId);
      else queueFocus({ rowId, field: "qty" });
    }

    const srcStock = sourceWarehouse ? getStockOnHand(item, sourceWarehouse) : 0;
    const dstStock = destinationWarehouse ? getStockOnHand(item, destinationWarehouse) : 0;

    setTableRows(rows => {
      const updated = rows.map(row => {
        if (row.id === rowId) {
          console.log(`   ✅ Updating row ${rowId} with item:`, item, `srcStock: ${srcStock}, dstStock: ${dstStock}`);
          const defaultQty = row.quantity && parseFloat(row.quantity) > 0 
            ? row.quantity 
            : (row.requestedQuantity && parseFloat(row.requestedQuantity) > 0 ? row.requestedQuantity.toString() : "1");
          return {
            ...row,
            item: item,
            itemId: item._id || item.id,
            itemGroupId: item.itemGroupId || null,
            itemName: item.itemName || "",
            itemSku: item.sku || "",
            sourceQuantity: srcStock,
            destQuantity: dstStock,
            sourceTotal: srcStock,
            quantity: defaultQty,
          };
        }
        return row;
      });
      console.log(`   📊 Updated rows after item select:`, updated.map(r => ({ id: r.id, itemName: r.itemName, item: r.item, srcQty: r.sourceQuantity, dstQty: r.destQuantity, qty: r.quantity })));
      return updated;
    });
  };

  // Handle source stock fetched
  const handleSourceStockFetched = (rowId) => (stockData) => {
    setTableRows(rows => {
      const updated = rows.map(row => {
        if (row.id === rowId) {
          const availableQty = (stockData && stockData.success && (stockData.stockOnHand !== undefined || stockData.currentQuantity !== undefined))
            ? (stockData.stockOnHand ?? stockData.currentQuantity ?? 0)
            : (row.item && sourceWarehouse ? getStockOnHand(row.item, sourceWarehouse) : (stockData?.stockOnHand ?? stockData?.currentQuantity ?? 0));

          console.log(`📦 Source stock fetched for row ${rowId}: ${availableQty}`);
          return {
            ...row,
            sourceQuantity: availableQty,
            sourceInTransit: 0,
            sourceDraft: 0,
            sourceTotal: availableQty,
          };
        }
        return row;
      });
      return updated;
    });
  };

  // Handle destination stock fetched
  const handleDestStockFetched = (rowId) => (stockData) => {
    setTableRows(rows => {
      const updated = rows.map(row => {
        if (row.id === rowId) {
          const availableQty = (stockData && stockData.success && (stockData.currentQuantity !== undefined || stockData.availableStock !== undefined || stockData.stockOnHand !== undefined))
            ? (stockData.currentQuantity ?? stockData.availableStock ?? stockData.stockOnHand ?? 0)
            : (row.item && destinationWarehouse ? getStockOnHand(row.item, destinationWarehouse) : (stockData?.currentQuantity ?? stockData?.availableStock ?? 0));

          console.log(`📦 Destination stock fetched for row ${rowId}: ${availableQty}`);
          return {
            ...row,
            destQuantity: availableQty,
          };
        }
        return row;
      });
      return updated;
    });
  };

  // Handle quantity change
  const handleQuantityChange = (rowId, value) => {
    const numValue = parseFloat(value) || 0;
    setTableRows(rows =>
      rows.map(row => {
        if (row.id === rowId) {
          return {
            ...row,
            quantity: value,
          };
        }
        return row;
      })
    );
  };

  // Handle add row
  const handleAddRow = () => {
    const newId = Math.max(...tableRows.map(r => r.id), 0) + 1;
    setTableRows([...tableRows, {
      id: newId,
      item: null,
      itemId: null,
      itemGroupId: null,
      itemName: "",
      itemSku: "",
      sourceQuantity: 0,
      destQuantity: 0,
      quantity: ""
    }]);
  };

  // Handle remove row
  const handleRemoveRow = (rowId) => {
    if (tableRows.length > 1) {
      setTableRows(tableRows.filter(row => row.id !== rowId));
    }
  };

  // ── Keyboard navigation ──
  // Order: order no. → date → source (admin) → destination → description → item rows → Initiate
  const blankRow = (rowId) => ({
    id: rowId,
    item: null,
    itemId: null,
    itemGroupId: null,
    itemName: "",
    itemSku: "",
    sourceQuantity: 0,
    destQuantity: 0,
    quantity: ""
  });

  // Focus a row's box once it has rendered (rows can be added in the same step)
  const queueFocus = (target) => {
    pendingFocusRef.current = target;
    setFocusTick((tick) => tick + 1);
  };

  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    const el = pending.field === "qty" ? qtyInputsRef.current[pending.rowId] : itemInputsRef.current[pending.rowId];
    if (!el) return;
    pendingFocusRef.current = null;
    el.focus();
    if (pending.field === "qty") el.select();
    if (pending.code) pickerApisRef.current[pending.rowId]?.pickByCode(pending.code);
  }, [tableRows, focusTick]);

  const focusItemBox = (rowId) => itemInputsRef.current[rowId]?.focus();

  const focusQtyBox = (rowId) => {
    const el = qtyInputsRef.current[rowId];
    if (!el) return;
    el.focus();
    el.select();
  };

  // The next row below with no item, or a new row; `code` is a barcode to look up there
  const goToNextEmptyRow = (rowId, code) => {
    setTableRows((rows) => {
      const index = rows.findIndex((row) => row.id === rowId);
      const target = rows.slice(index + 1).find((row) => !row.item);
      if (target) {
        pendingFocusRef.current = { rowId: target.id, field: "item", code };
        return rows;
      }
      const newId = Math.max(...rows.map((row) => row.id), 0) + 1;
      pendingFocusRef.current = { rowId: newId, field: "item", code };
      return [...rows, blankRow(newId)];
    });
    setFocusTick((tick) => tick + 1);
  };

  // Initiate Transfer, or Save as Draft while Initiate can't be used yet
  const focusSubmit = () => {
    const target = [initiateButtonRef.current, draftButtonRef.current].find((b) => b && !b.disabled);
    target?.focus();
  };

  const fieldOrder = () => [
    orderNumberRef.current,
    dateRef.current,
    isAdmin ? sourceButtonRef.current : null,
    destButtonRef.current,
    descriptionRef.current,
    itemInputsRef.current[tableRows[0]?.id],
  ].filter(Boolean);

  const focusField = (el) => {
    if (!el) return;
    el.focus();
    if (el.tagName === "TEXTAREA") {
      const end = el.value.length;
      el.setSelectionRange(end, end);
    } else if (el.tagName === "INPUT" && el.type === "text" && el !== itemInputsRef.current[tableRows[0]?.id]) {
      el.select();
    }
  };

  const moveFrom = (el, step) => {
    const list = fieldOrder();
    const index = list.indexOf(el);
    if (index === -1) return;
    focusField(list[index + step]);
  };

  // Order number: Enter / ↓ / → (at the end) move on; an empty number is filled first, like Auto
  const handleOrderNumberKeyDown = (e) => {
    const el = e.target;
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      if (e.key === "Enter" && e.shiftKey) return;
      if (!transferOrderNumber.trim()) setTransferOrderNumber(`TO-${Math.floor(Math.random() * 9000 + 1000)}`);
      moveFrom(el, 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
    } else if (e.key === "ArrowRight") {
      const { value, selectionStart, selectionEnd } = el;
      if (selectionStart === selectionEnd && selectionEnd === value.length) {
        e.preventDefault();
        moveFrom(el, 1);
      }
    }
  };

  // Date: Enter / Shift+Enter (the arrow keys still change the day, month or year)
  const handleDateKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      moveFrom(e.target, e.shiftKey ? -1 : 1);
    }
  };

  // Description: Enter is a new line. Enter on an empty box or an empty last line, or ↓ on the
  // last line, goes to the items; ↑ on the first line or Shift+Enter goes back.
  const handleDescriptionKeyDown = (e) => {
    const box = e.target;
    const { value, selectionStart, selectionEnd } = box;
    const noSelection = selectionStart === selectionEnd;
    if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      moveFrom(box, -1);
    } else if (e.key === "Enter") {
      if (!value.trim()) {
        e.preventDefault();
        if (value) setReason("");
        moveFrom(box, 1);
      } else if (noSelection && selectionStart === value.length && /\n[ \t]*$/.test(value)) {
        e.preventDefault();
        setReason(value.replace(/\s+$/, ""));
        moveFrom(box, 1);
      }
    } else if (e.key === "ArrowUp" && noSelection && !value.slice(0, selectionStart).includes("\n")) {
      e.preventDefault();
      moveFrom(box, -1);
    } else if (e.key === "ArrowDown" && noSelection && !value.slice(selectionEnd).includes("\n")) {
      e.preventDefault();
      moveFrom(box, 1);
    }
  };

  // From a row's item box (list closed)
  const handleItemNavigate = (rowId, direction) => {
    const index = tableRows.findIndex((row) => row.id === rowId);
    const prev = tableRows[index - 1];
    const next = tableRows[index + 1];
    if (direction === "qty") focusQtyBox(rowId);
    else if (direction === "up") prev ? focusItemBox(prev.id) : focusField(descriptionRef.current);
    else if (direction === "down") next ? focusItemBox(next.id) : focusSubmit();
  };

  // Quantity: Enter goes to the next empty row (a new one if needed), Shift+Enter back to the item,
  // ↑/↓ to the quantity above / below. A barcode scanned in here by mistake is put back and the
  // item is added on the next empty row instead.
  const handleQtyKeyDown = (e, row) => {
    const burst = qtyBurstRef.current;
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = performance.now();
      const last = burst.times[burst.times.length - 1];
      if (burst.rowId !== row.id || last === undefined || now - last > 100) {
        qtyBurstRef.current = { rowId: row.id, times: [now], text: e.key, before: row.quantity };
      } else {
        burst.times.push(now);
        burst.text += e.key;
      }
      return;
    }

    const index = tableRows.findIndex((r) => r.id === row.id);
    if (e.key === "Enter") {
      e.preventDefault();
      const now = performance.now();
      const { times, text, before } = burst;
      const scanned = burst.rowId === row.id && text.length >= 4 && now - times[times.length - 1] < 100 &&
        (times[times.length - 1] - times[0]) / (times.length - 1) <= 40;
      qtyBurstRef.current = { rowId: null, times: [], text: "", before: "" };
      if (scanned) {
        handleQuantityChange(row.id, before ?? "");
        goToNextEmptyRow(row.id, text);
      } else if (e.shiftKey || !row.item) {
        focusItemBox(row.id);
      } else {
        goToNextEmptyRow(row.id);
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = tableRows[index + 1];
      next ? focusQtyBox(next.id) : focusSubmit();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = tableRows[index - 1];
      prev ? focusQtyBox(prev.id) : focusField(descriptionRef.current);
    }
  };

  // Initiate / Complete pressed from the keyboard (Enter or Space) ask first, so a stray Enter
  // can't move stock. Mouse clicks go straight through as before.
  const handleTransferButton = async (e, status) => {
    const lines = tableRows.filter((row) => row.itemName && parseFloat(row.quantity) > 0);
    if (e.detail === 0 && lines.length > 0) {
      const units = lines.reduce((sum, row) => sum + (parseFloat(row.quantity) || 0), 0);
      const complete = status === "transferred";
      const ok = await rfConfirm({
        title: complete ? "Complete transfer?" : "Initiate transfer?",
        description: `${lines.length} item${lines.length === 1 ? "" : "s"} (${units} unit${units === 1 ? "" : "s"}) from ${sourceWarehouse || "—"} to ${destinationWarehouse || "—"}.`,
        confirmLabel: complete ? "Complete Transfer" : "Initiate Transfer",
        variant: "primary",
      });
      if (!ok) return;
    }
    handleSave(status);
  };

  // Header buttons: ←/→ between them; ↑, ↓ or Shift+Enter back to the last row
  const handleButtonKeyDown = (e) => {
    const buttons = [cancelButtonRef.current, draftButtonRef.current, completeButtonRef.current, initiateButtonRef.current]
      .filter((b) => b && !b.disabled);
    const index = buttons.indexOf(e.currentTarget);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      buttons[index + (e.key === "ArrowRight" ? 1 : -1)]?.focus();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown" || (e.key === "Enter" && e.shiftKey)) {
      e.preventDefault();
      focusItemBox(tableRows[tableRows.length - 1]?.id);
    }
  };

  // The cursor starts in the order number (or the first item when the number is already there)
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => {
      const active = document.activeElement;
      if (active && active !== document.body) return;
      if (!orderNumberRef.current?.value) focusField(orderNumberRef.current);
      else focusItemBox(tableRows[0]?.id);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // Bulk Add Items functions
  const fetchBulkItems = async () => {
    setBulkItemsLoading(true);
    try {
      const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
      const response = await fetch(`${API_URL}/api/shoe-sales/items?page=1&limit=10000`);
      if (!response.ok) throw new Error("Failed to fetch items");
      const data = await response.json();

      let itemsList = [];
      if (Array.isArray(data)) {
        itemsList = data;
      } else if (data.items && Array.isArray(data.items)) {
        itemsList = data.items;
      }

      // Filter active items
      const activeItems = itemsList.filter((i) => i?.isActive !== false && String(i?.isActive).toLowerCase() !== "false");

      // Filter by source warehouse if selected
      const filteredItems = sourceWarehouse ? filterItemsByWarehouse(activeItems, sourceWarehouse) : activeItems;

      setBulkItems(filteredItems);
    } catch (error) {
      console.error("Error fetching bulk items:", error);
      setBulkItems([]);
    } finally {
      setBulkItemsLoading(false);
    }
  };

  const filterItemsByWarehouse = (itemsList, targetWarehouse) => {
    if (!targetWarehouse) return itemsList;

    const targetWarehouseLower = targetWarehouse.toLowerCase().trim();

    // Show all items if no specific warehouse selected
    if (targetWarehouseLower === "warehouse") {
      return itemsList;
    }

    // For specific warehouses, show items from that warehouse (including out of stock)
    return itemsList.filter(item => {
      if (!item.warehouseStocks || !Array.isArray(item.warehouseStocks) || item.warehouseStocks.length === 0) {
        return false;
      }

      return item.warehouseStocks.some(ws => {
        if (!ws.warehouse) return false;
        const stockWarehouse = (ws.warehouse || "").toString().toLowerCase().trim();
        const targetLower = targetWarehouseLower.toLowerCase().trim();

        return stockWarehouse === targetLower ||
          stockWarehouse.includes(targetLower) ||
          targetLower.includes(stockWarehouse);
      });
    });
  };

  const handleBulkAddClose = () => {
    setShowBulkAddModal(false);
    setBulkScannedItems([]);
    setBulkScanInput("");
    bulkScanBufferRef.current = "";
  };

  const handleBulkScanKeyDown = async (e) => {
    if (bulkScanTimeoutRef.current) {
      clearTimeout(bulkScanTimeoutRef.current);
    }

    const char = e.key;

    if (char === "Enter") {
      e.preventDefault();
      const scannedCode = bulkScanBufferRef.current.trim();

      if (scannedCode.length > 0) {
        await processBulkScan(scannedCode);
        bulkScanBufferRef.current = "";
        setBulkScanInput("");
      }
      return;
    }

    if (char.length > 1) {
      return;
    }

    bulkScanBufferRef.current += char;
    setBulkScanInput(bulkScanBufferRef.current);

    bulkScanTimeoutRef.current = setTimeout(() => {
      bulkScanBufferRef.current = "";
    }, 100);
  };

  const processBulkScan = async (scannedCode) => {
    console.log(`📱 Bulk scan: "${scannedCode}"`);

    try {
      if (bulkItems.length === 0) {
        console.log("⚠️ No items loaded yet");
        alert("Items are still loading. Please wait.");
        return;
      }

      const foundItem = bulkItems.find(item =>
        item.sku && item.sku.toLowerCase() === scannedCode.toLowerCase()
      );

      if (foundItem) {
        console.log(`✅ Found item:`, foundItem);

        // Get available stock for this item using standard helper
        const availableStock = sourceWarehouse ? getStockOnHand(foundItem, sourceWarehouse) : 0;

        console.log(`📊 Available stock for ${foundItem.itemName}: ${availableStock}`);

        if (availableStock <= 0) {
          alert(`❌ No stock available for "${foundItem.itemName}" in ${sourceWarehouse || "selected warehouse"}.`);
          return;
        }

        setBulkScannedItems(prev => {
          const existingIndex = prev.findIndex(i => 
            (i.item._id && foundItem._id && String(i.item._id) === String(foundItem._id)) ||
            (i.item.sku && foundItem.sku && i.item.sku.toLowerCase() === foundItem.sku.toLowerCase())
          );

          if (existingIndex >= 0) {
            const currentQuantity = prev[existingIndex].quantity;
            if (currentQuantity >= availableStock) {
              alert(`❌ Cannot add more. Only ${availableStock} pcs available for "${foundItem.itemName}".`);
              return prev;
            }

            return prev.map((item, idx) => {
              if (idx === existingIndex) {
                return {
                  ...item,
                  quantity: Math.min(availableStock, (item.quantity || 0) + 1)
                };
              }
              return item;
            });
          } else {
            console.log(`➕ Added new item ${foundItem.itemName}`);
            return [...prev, {
              item: foundItem,
              quantity: 1,
              sku: foundItem.sku
            }];
          }
        });
      } else {
        console.log(`❌ Item not found for SKU: "${scannedCode}"`);
        alert(`Item with SKU "${scannedCode}" not found`);
      }
    } catch (error) {
      console.error("Error processing bulk scan:", error);
      alert("Error finding item. Please try again.");
    }
  };

  const handleBulkAddItems = () => {
    if (bulkScannedItems.length === 0) {
      alert("Please scan at least one item");
      return;
    }

    // Keep existing non-empty rows
    const existingRows = [...tableRows.filter(row => row.itemName && row.itemName.trim() !== "")];

    // For each bulk scanned item, check if it already exists in existingRows
    const rowsToAdd = [];

    bulkScannedItems.forEach((scanned) => {
      const existingIdx = existingRows.findIndex(row =>
        (row.itemId && scanned.item._id && String(row.itemId) === String(scanned.item._id)) ||
        (row.itemSku && scanned.item.sku && row.itemSku.toLowerCase() === scanned.item.sku.toLowerCase()) ||
        (row.itemName && scanned.item.itemName && row.itemName.toLowerCase() === scanned.item.itemName.toLowerCase())
      );

      if (existingIdx >= 0) {
        // Merge quantity
        const existingQty = parseFloat(existingRows[existingIdx].quantity) || 0;
        const newQty = existingQty + scanned.quantity;
        existingRows[existingIdx] = {
          ...existingRows[existingIdx],
          quantity: newQty.toString(),
        };
      } else {
        rowsToAdd.push({
          item: scanned.item,
          itemId: scanned.item._id,
          itemGroupId: scanned.item.itemGroupId || null,
          itemName: scanned.item.itemName,
          itemSku: scanned.item.sku,
          sourceQuantity: sourceWarehouse ? getStockOnHand(scanned.item, sourceWarehouse) : 0,
          destQuantity: destinationWarehouse ? getStockOnHand(scanned.item, destinationWarehouse) : 0,
          quantity: scanned.quantity.toString()
        });
      }
    });

    let currentMaxId = existingRows.reduce((max, r) => Math.max(max, r.id || 0), 0);
    const newRows = rowsToAdd.map(row => {
      currentMaxId += 1;
      return {
        ...row,
        id: currentMaxId,
      };
    });

    const finalRows = [...existingRows, ...newRows];
    setTableRows(finalRows.length > 0 ? finalRows : [{
      id: 1,
      item: null,
      itemId: null,
      itemGroupId: null,
      itemName: "",
      itemSku: "",
      sourceQuantity: 0,
      destQuantity: 0,
      quantity: ""
    }]);
    handleBulkAddClose();
  };

  // Barcode scanning functions

  // Check if any item has transfer quantity exceeding source stock (including aggregated totals across rows)
  const hasInsufficientStock = () => {
    const itemTotals = {};
    for (const row of tableRows) {
      if (!row.itemName || !row.quantity) continue;
      const transferQty = parseFloat(row.quantity) || 0;
      const sourceStock = parseFloat(row.sourceQuantity) || 0;
      if (transferQty <= 0) continue;

      const key = (row.itemId || row.itemSku || row.itemName).toString().toLowerCase();
      if (!itemTotals[key]) {
        itemTotals[key] = {
          transferQty: 0,
          sourceStock: sourceStock,
          itemName: row.itemName,
        };
      }
      itemTotals[key].transferQty += transferQty;
      if (itemTotals[key].transferQty > itemTotals[key].sourceStock) {
        return true;
      }
    }
    return false;
  };

  // Handle save
  const handleSave = async (status = "draft") => {
    if (!transferOrderNumber || !date || !sourceWarehouse || !destinationWarehouse) {
      alert("Please fill in all required fields");
      return;
    }

    if (sourceWarehouse === destinationWarehouse) {
      alert("Source and destination warehouses cannot be the same");
      return;
    }

    if (tableRows.length === 0 || !tableRows.some(row => row.itemName && parseFloat(row.quantity) > 0)) {
      alert("Please add at least one item with quantity");
      return;
    }

    // Check for duplicate items across rows
    const seenItems = new Map();
    for (const row of tableRows) {
      if (row.itemName && parseFloat(row.quantity) > 0) {
        const itemKey = (row.itemId || row.itemSku || row.itemName).toString().toLowerCase();
        if (seenItems.has(itemKey)) {
          alert(`Duplicate item "${row.itemName}" found in transfer order. Please combine the quantities into a single row.`);
          return;
        }
        seenItems.set(itemKey, row.itemName);
      }
    }

    if (hasInsufficientStock()) {
      alert("Transfer quantity exceeds available stock in source warehouse for one or more items.");
      return;
    }

    setSaving(true);
    try {
      const items = tableRows
        .filter(row => row.itemName && parseFloat(row.quantity) > 0)
        .map(row => ({
          itemId: row.itemId,
          itemGroupId: row.itemGroupId,
          itemName: row.itemName,
          itemSku: row.itemSku,
          quantity: parseFloat(row.quantity) || 0,
          sourceQuantity: row.sourceQuantity || 0,
          destQuantity: row.destQuantity || 0,
          mrp: row.item?.mrp !== undefined && row.item?.mrp !== null && String(row.item.mrp).trim() !== ""
            ? (parseFloat(row.item.mrp) || 0)
            : (row.mrp !== undefined && row.mrp !== null && String(row.mrp).trim() !== "" ? (parseFloat(row.mrp) || 0) : 0),
        }));

      const transferData = {
        transferOrderNumber,
        date: date ? new Date(date).toISOString() : new Date().toISOString(),
        reason,
        sourceWarehouse,
        destinationWarehouse,
        items,
        status,
        userId,
      };

      const url = isEditMode
        ? `${API_URL}/api/inventory/transfer-orders/${id}`
        : `${API_URL}/api/inventory/transfer-orders`;
      const method = isEditMode ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(transferData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to save transfer order");
      }

      const statusLabel = status === "draft" ? "Draft" : status === "in_transit" ? "In Transit" : "Transferred";
      alert(`Transfer order ${isEditMode ? "updated" : "saved"} successfully as ${statusLabel}`);
      navigate("/inventory/transfer-orders");
    } catch (error) {
      console.error("Error saving transfer order:", error);
      alert(error.message || "Failed to save transfer order. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Enter key to save transfer order - DISABLED to allow barcode scanning
  // Users can click the save buttons instead
  // useEnterToSave(() => handleSave("transferred"), saving, { disabled: isItemInputFocused });

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFA]">
        <Header title={isEditMode ? "Edit Transfer Order" : "New Transfer Order"} />
        <div className={`transition-all duration-300 p-6 min-h-screen flex items-center justify-center ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
          <div className="text-[#7A7A7A] text-[13px]">Loading transfer order...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#212121]">
      <Header title={isEditMode ? "Edit Transfer Order" : "New Transfer Order"} />
      <div className={`transition-all duration-300 ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
        {/* Clean Page Title Header */}
        <div className="bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[18px] font-semibold text-[#212121]">
            {isEditMode ? "Edit Transfer Order" : "New Transfer Order"}
          </h1>
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Cancel */}
            <button
              ref={cancelButtonRef}
              type="button"
              onKeyDown={handleButtonKeyDown}
              onClick={() => navigate("/inventory/transfer-orders")}
              disabled={saving}
              className="rf-btn-cancel !h-[38px] !px-4 !text-[13px] disabled:opacity-50"
            >
              Cancel
            </button>
            {/* Save as Draft */}
            <button
              ref={draftButtonRef}
              type="button"
              onKeyDown={handleButtonKeyDown}
              onClick={() => handleSave("draft")}
              disabled={saving}
              className="h-[38px] px-4 rounded-[10px] border border-[#E5E5E5] bg-white hover:bg-[#FAFAFA] text-[#212121] text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <FileText size={15} className="text-[#F2572B]" />
              <span>Save as Draft</span>
            </button>
            {/* Complete Transfer (admin only) */}
            {isAdmin && (
              <button
                ref={completeButtonRef}
                type="button"
                onKeyDown={handleButtonKeyDown}
                onClick={(e) => handleTransferButton(e, "transferred")}
                data-confirms-itself="true"
                disabled={saving || !transferOrderNumber || !date || !sourceWarehouse || !destinationWarehouse || hasInsufficientStock()}
                className="h-[38px] px-4 rounded-[10px] border border-[#E5E5E5] bg-white hover:bg-[#FAFAFA] text-[#212121] text-[13px] font-medium disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                title={hasInsufficientStock() ? "Transfer quantity exceeds source stock" : ""}
              >
                Complete Transfer
              </button>
            )}
            {/* Initiate Transfer */}
            <button
              ref={initiateButtonRef}
              type="button"
              onKeyDown={handleButtonKeyDown}
              onClick={(e) => handleTransferButton(e, "in_transit")}
              data-confirms-itself="true"
              disabled={saving || !transferOrderNumber || !date || !sourceWarehouse || !destinationWarehouse || hasInsufficientStock()}
              className="rf-btn-primary !h-[38px] !px-5 !text-[13px] disabled:opacity-50 disabled:cursor-not-allowed"
              title={hasInsufficientStock() ? "Transfer quantity exceeds source stock" : ""}
            >
              {saving ? "Saving…" : "Initiate Transfer"}
            </button>
          </div>
        </div>
        <div className="p-5 md:p-6">

          {/* ── Form card ── */}
          <div className="bg-white border border-[#E5E5E5] rounded-[16px] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-6 mb-5">

            {/* Row 1: Transfer Order # + Date */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-5">
              {/* Transfer Order Number */}
              <div>
                <label className="rf-field-label">
                  Transfer Order Number <span className="text-[#EF4444]">*</span>
                </label>
                <div className="flex items-center h-[42px] border border-[#E5E5E5] rounded-[10px] pl-3.5 pr-1.5 bg-white focus-within:ring-2 focus-within:ring-[#F2572B]/15 focus-within:border-[#F2572B] transition-colors">
                  <input
                    ref={orderNumberRef}
                    value={transferOrderNumber}
                    onKeyDown={handleOrderNumberKeyDown}
                    onChange={(e) => setTransferOrderNumber(e.target.value)}
                    placeholder="Enter order reference"
                    className="flex-1 h-full text-[13px] text-[#212121] placeholder:text-[#A1A1AA] border-0 outline-none bg-transparent min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => setTransferOrderNumber(`TO-${Math.floor(Math.random() * 9000 + 1000)}`)}
                    className="h-[30px] px-3.5 rounded-[7px] text-[12px] font-semibold text-white bg-[#F2572B] hover:bg-[#D9431A] transition-colors shrink-0 cursor-pointer"
                  >
                    Auto
                  </button>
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
                  onKeyDown={handleDateKeyDown}
                  onChange={(e) => setDate(e.target.value)}
                  className="rf-input !h-[42px] cursor-pointer"
                />
              </div>
            </div>

            {/* Row 2: Source Warehouse + Swap + Destination Warehouse */}
            <div className="grid grid-cols-1 md:grid-cols-[1fr_44px_1fr] items-end gap-3 mb-5">
              {/* Source Warehouse */}
              <div>
                <label className="rf-field-label">
                  Source Warehouse <span className="text-[#EF4444]">*</span>
                </label>
                {!isAdmin ? (
                  <div className="h-[42px] flex items-center px-3.5 border border-[#E5E5E5] rounded-[10px] bg-[#FAFAFA] text-[13px] font-medium text-[#212121]">
                    {sourceWarehouse || "—"}
                  </div>
                ) : (
                  <WarehouseDropdown
                    value={sourceWarehouse}
                    onChange={(e) => setSourceWarehouse(e.target.value)}
                    options={warehouseOptions}
                    placeholder="Select Source Warehouse"
                    triggerRef={sourceButtonRef}
                    onEnterNext={() => moveFrom(sourceButtonRef.current, 1)}
                    onEnterPrev={() => moveFrom(sourceButtonRef.current, -1)}
                  />
                )}
              </div>

              {/* Swap button */}
              <div className="flex items-end justify-center pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSourceWarehouse(destinationWarehouse);
                    setDestinationWarehouse(sourceWarehouse);
                  }}
                  title="Swap warehouses"
                  className="w-[38px] h-[38px] flex items-center justify-center rounded-[10px] bg-[#F2572B] hover:bg-[#D9431A] text-white cursor-pointer transition-colors shadow-xs"
                >
                  <ArrowLeftRight size={15} strokeWidth={2.2} />
                </button>
              </div>

              {/* Destination Warehouse */}
              <div>
                <label className="rf-field-label">
                  Destination Warehouse <span className="text-[#EF4444]">*</span>
                </label>
                <WarehouseDropdown
                  value={destinationWarehouse}
                  onChange={(e) => setDestinationWarehouse(e.target.value)}
                  options={warehouseOptions}
                  placeholder="Select Destination Warehouse"
                  triggerRef={destButtonRef}
                  onEnterNext={() => moveFrom(destButtonRef.current, 1)}
                  onEnterPrev={() => moveFrom(destButtonRef.current, -1)}
                />
              </div>
            </div>

            {/* Row 3: Description */}
            <div>
              <label className="rf-field-label">Description</label>
              <textarea
                ref={descriptionRef}
                rows={4}
                value={reason}
                onKeyDown={handleDescriptionKeyDown}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Describe the transfer reason"
                maxLength={500}
                className="w-full border border-[#E5E5E5] rounded-[10px] p-3.5 text-[13px] text-[#212121] placeholder:text-[#A1A1AA] resize-none focus:outline-none focus:ring-2 focus:ring-[#F2572B]/15 focus:border-[#F2572B] transition-colors"
              />
              <div className="text-right text-[11px] text-[#7A7A7A] mt-1">Maximum 500 characters</div>
            </div>
          </div>

          {/* ── Store Order Request Banner ── */}
          {storeOrderPrefillInfo && (storeOrderPrefillInfo.requirementNotes || (storeOrderPrefillInfo.requestedItems || []).length > 0) && (
            <div className="mb-5 rounded-[12px] border border-[#FCCAB9] bg-[#FEF3EE] p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[10px] bg-[#F2572B] text-white flex items-center justify-center shrink-0">
                  <Package size={18} />
                </div>
                <div className="text-[12px] font-bold uppercase tracking-wider text-[#F2572B]">
                  Store Order {storeOrderPrefillInfo.orderNumber ? `#${storeOrderPrefillInfo.orderNumber}` : ''} {storeOrderPrefillInfo.requirementNotes ? "Requirement" : "Requested Groups"}
                </div>
              </div>
              {storeOrderPrefillInfo.requirementNotes && (
                <p className="rounded-[10px] bg-white border border-[#F9D3C4] p-3.5 text-[13px] leading-6 text-[#212121] whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
                  {storeOrderPrefillInfo.requirementNotes}
                </p>
              )}
              {(storeOrderPrefillInfo.requestedItems || []).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {storeOrderPrefillInfo.requestedItems.map((req, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium bg-white text-[#B23614] border border-[#F9A88E]">
                      <span className="font-semibold">{req.itemName || "Item Group"}</span>
                      <span className="text-[#F2572B] bg-[#FDE3D9] px-1.5 py-0.5 rounded font-bold">Qty: {req.quantity || 1}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Item table card ── */}
          <div className="bg-white border border-[#E5E5E5] rounded-[12px] shadow-[0_1px_2px_rgba(0,0,0,0.02)] overflow-hidden">
            <div className="overflow-x-auto">
              <div className="min-w-[860px]">
                {/* Table header */}
                <div className="bg-[#1B1B1B] text-white grid grid-cols-[44px_1fr_290px_240px_54px] items-center px-4 py-3.5 gap-3">
                  <div className="flex justify-center">
                    <input type="checkbox" className="h-4 w-4 rounded-[4px] border-gray-500 accent-[#F2572B] cursor-pointer" />
                  </div>
                  <div className="text-[11px] font-semibold tracking-wider text-white uppercase">ITEM DETAILS</div>
                  <div className="text-[11px] font-semibold tracking-wider text-white uppercase">CURRENT AVAILABLE</div>
                  <div className="text-[11px] font-semibold tracking-wider text-white uppercase">TRANSFER QUANTITY</div>
                  <div />
                </div>

                {/* Table rows */}
                {tableRows.map((row) => {
                  const transferQty = parseFloat(row.quantity) || 0;
                  const sourceStock = parseFloat(row.sourceQuantity) || 0;
                  const exceedsStock = transferQty > 0 && transferQty > sourceStock;

                  return (
                    <div key={row.id} className="grid grid-cols-[44px_1fr_290px_240px_54px] items-center px-4 py-3.5 gap-3 border-t border-[#F0F0F0] hover:bg-[#FAFAFA]/70 transition-colors">
                      {/* Checkbox */}
                      <div className="flex justify-center">
                        <input type="checkbox" className="h-4 w-4 rounded-[4px] border-[#D4D4D8] accent-[#F2572B] cursor-pointer" />
                      </div>

                      {/* Item dropdown */}
                      <div>
                        <ItemDropdown
                          rowId={row.id}
                          value={row.item}
                          onChange={(item, meta) => handleItemSelect(row.id, item, meta)}
                          inputRef={(el) => {
                            if (el) itemInputsRef.current[row.id] = el;
                            else delete itemInputsRef.current[row.id];
                          }}
                          registerApi={(api) => {
                            if (api) pickerApisRef.current[row.id] = api;
                            else delete pickerApisRef.current[row.id];
                          }}
                          onNavigate={(direction) => handleItemNavigate(row.id, direction)}
                          sourceWarehouse={sourceWarehouse}
                          destinationWarehouse={destinationWarehouse}
                          onSourceStockFetched={handleSourceStockFetched(row.id)}
                          onDestStockFetched={handleDestStockFetched(row.id)}
                          isStoreUser={!isAdmin}
                          userWarehouse={userWarehouse}
                          onFocusChange={setIsItemInputFocused}
                          isEditMode={isEditMode}
                          orderId={id}
                          requestedHint={row.requestedGroupName}
                          requestedGroupId={row.itemGroupId}
                          selectedItems={tableRows
                            .filter(r => r.id !== row.id && (r.itemId || r.itemName || r.itemSku || r.item))
                            .map(r => ({
                              _id: r.itemId || r.item?._id || r.item?.id,
                              id: r.itemId || r.item?._id || r.item?.id,
                              itemId: r.itemId || r.item?._id || r.item?.id,
                              sku: r.itemSku || r.item?.sku,
                              itemSku: r.itemSku || r.item?.sku,
                              itemName: r.itemName || r.item?.itemName,
                              name: r.itemName || r.item?.itemName,
                              itemGroupId: r.itemGroupId || r.item?.itemGroupId,
                            }))}
                        />
                        {row.requestedGroupName && !row.item && (
                          <div className="mt-1.5 items-center gap-1.5 text-[11px] text-[#B23614] font-medium bg-[#FDE3D9] px-2.5 py-0.5 rounded-[6px] inline-flex">
                            <span>Requested: <strong>{row.requestedGroupName}</strong></span>
                            {row.requestedQuantity && <span className="text-[#F2572B] font-bold">({row.requestedQuantity} pcs)</span>}
                          </div>
                        )}
                      </div>

                      {/* Stock availability (2 boxed mini cards matching screenshot) */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-[8px] border border-[#EBEBEB] bg-white px-3 py-1.5">
                          <div className="text-[9px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                            SOURCE STOCK
                          </div>
                          <div className={`text-[13px] font-semibold mt-0.5 tabular-nums ${row.sourceQuantity === 0 ? 'text-[#EF4444]' : 'text-[#1B1B1B]'}`}>
                            {Math.round(row.sourceQuantity)} Units
                          </div>
                        </div>
                        <div className="rounded-[8px] border border-[#EBEBEB] bg-white px-3 py-1.5">
                          <div className="text-[9px] font-semibold uppercase tracking-wider text-[#8A8A8A]">
                            DESTINATION STOCK
                          </div>
                          <div className="text-[13px] font-semibold text-[#1B1B1B] mt-0.5 tabular-nums">
                            {Math.round(row.destQuantity)} Units
                          </div>
                        </div>
                      </div>

                      {/* Transfer quantity */}
                      <div>
                        <div className="flex items-center gap-2">
                          <input
                            ref={(el) => {
                              if (el) qtyInputsRef.current[row.id] = el;
                              else delete qtyInputsRef.current[row.id];
                            }}
                            type="number"
                            value={row.quantity}
                            onKeyDown={(e) => handleQtyKeyDown(e, row)}
                            onChange={(e) => handleQuantityChange(row.id, e.target.value)}
                            placeholder="0"
                            min="0"
                            step="1"
                            className={`rf-input !h-[40px] flex-1 text-center font-medium tabular-nums ${
                              exceedsStock ? '!border-[#EF4444] !bg-[#FEF2F2] !text-[#EF4444]' : ''
                            }`}
                          />
                          <span className={`text-[12px] font-medium shrink-0 ${exceedsStock ? 'text-[#EF4444]' : 'text-[#7A7A7A]'}`}>
                            Units
                          </span>
                        </div>
                        {exceedsStock && (
                          <p className="text-[10px] text-[#EF4444] mt-1">Exceeds stock ({Math.round(sourceStock)} avail.)</p>
                        )}
                      </div>

                      {/* Delete */}
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          className="w-[36px] h-[36px] flex items-center justify-center rounded-[8px] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA]/60 text-[#EF4444] transition-colors cursor-pointer"
                          title="Delete Row"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Add row / Bulk Add */}
            <div className="flex flex-wrap items-center gap-3 px-4 py-3.5 border-t border-[#F0F0F0] bg-white">
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1.5 h-[38px] px-4 text-[13px] font-medium text-[#212121] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-[10px] transition-colors cursor-pointer"
              >
                <Plus size={14} className="text-[#525252]" />
                <span>New Row</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!sourceWarehouse) { alert("Please select a source warehouse first"); return; }
                  setShowBulkAddModal(true);
                  fetchBulkItems();
                }}
                className="inline-flex items-center gap-1.5 h-[38px] px-4 text-[13px] font-medium text-[#212121] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-[10px] transition-colors cursor-pointer"
              >
                <Plus size={14} className="text-[#525252]" />
                <span>Bulk Add Items</span>
              </button>
            </div>
          </div>

        </div>
      </div>

      {/* Bulk Add Modal */}
      {showBulkAddModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] px-4">
          <div className="relative w-full max-w-5xl rounded-[16px] bg-white shadow-2xl border border-[#E5E5E5] max-h-[90vh] overflow-hidden flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E5E5E5] px-6 py-4 bg-white">
              <h2 className="text-[16px] font-semibold text-[#1B1B1B]">Add Items in Bulk</h2>
              <button
                onClick={handleBulkAddClose}
                className="text-[#7A7A7A] hover:text-[#1B1B1B] hover:bg-[#F4F4F5] p-1.5 rounded-[8px] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content - Two Column Layout */}
            <div className="flex-1 overflow-hidden flex">
              {/* Left Column - Items List */}
              <div className="flex-1 flex flex-col border-r border-[#E5E5E5]">
                {/* Search/Scan Input */}
                <div className="border-b border-[#E5E5E5] p-4 bg-[#FAFAFA]">
                  <input
                    ref={bulkScanInputRef}
                    type="text"
                    value={bulkScanInput}
                    onKeyDown={handleBulkScanKeyDown}
                    placeholder="Type to search or scan the barcode of the item"
                    className="rf-input !h-[42px] bg-white"
                    autoFocus
                  />
                </div>

                {/* Items List */}
                <div className="flex-1 overflow-y-auto">
                  {bulkItemsLoading ? (
                    <div className="text-center py-8 text-[13px] text-[#7A7A7A]">Loading items...</div>
                  ) : bulkItems.length === 0 ? (
                    <div className="text-center py-8 text-[13px] text-[#7A7A7A]">No items available in {sourceWarehouse}</div>
                  ) : (
                    <div className="p-3 space-y-2">
                      {bulkItems.map((item) => {
                        const isSelected = bulkScannedItems.some(s => 
                          (s.item._id && item._id && String(s.item._id) === String(item._id)) ||
                          (s.item.sku && item.sku && s.item.sku.toLowerCase() === item.sku.toLowerCase())
                        );

                        // Calculate available stock
                        const availableStock = sourceWarehouse ? getStockOnHand(item, sourceWarehouse) : 0;
                        const isOutOfStock = availableStock <= 0;

                        return (
                          <div
                            key={item._id}
                            onClick={() => !isOutOfStock && processBulkScan(item.sku)}
                            className={`p-3 rounded-[10px] border transition-all ${isOutOfStock
                              ? 'border-[#FECACA] bg-[#FEF2F2] cursor-not-allowed opacity-75'
                              : isSelected
                                ? 'border-[#F2572B] bg-[#FDE3D9]/60 cursor-pointer'
                                : 'border-[#E5E5E5] bg-white hover:border-[#F2572B] hover:bg-[#FEF3EE] cursor-pointer'
                              }`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1 min-w-0">
                                <div className={`font-medium text-[13px] ${isOutOfStock
                                  ? 'text-[#DC2626]'
                                  : isSelected
                                    ? 'text-[#B23614]'
                                    : 'text-[#1B1B1B]'
                                  }`}>
                                  {item.itemName}
                                </div>
                                <div className="text-[11px] text-[#7A7A7A] mt-0.5">
                                  SKU: {item.sku || 'N/A'}
                                </div>
                              </div>
                              <div className="text-right ml-2 flex-shrink-0">
                                <div className="text-[11px] text-[#7A7A7A]">Stock on Hand</div>
                                {isOutOfStock ? (
                                  <div className="text-[13px] font-semibold text-[#EF4444]">
                                    No Stock
                                  </div>
                                ) : (
                                  <div className="text-[13px] font-semibold text-[#16A34A]">
                                    {availableStock.toFixed(2)} pcs
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column - Selected Items */}
              <div className="w-80 flex flex-col bg-[#FAFAFA]">
                {/* Header */}
                <div className="border-b border-[#E5E5E5] px-4 py-3 bg-white">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[13px] font-semibold text-[#1B1B1B]">Selected Items</span>
                    <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-2 bg-[#FDE3D9] text-[12px] font-semibold text-[#F2572B] rounded-full">
                      {bulkScannedItems.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] text-[#7A7A7A]">Total Quantity</span>
                    <span className="text-[13px] font-semibold text-[#1B1B1B]">{bulkScannedItems.reduce((sum, item) => sum + item.quantity, 0)}</span>
                  </div>
                </div>

                {/* Selected Items List */}
                <div className="flex-1 overflow-y-auto p-3">
                  {bulkScannedItems.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-center">
                      <div>
                        <div className="text-[13px] text-[#7A7A7A]">No items selected yet</div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {bulkScannedItems.map((scanned, idx) => {
                        const maxStock = sourceWarehouse ? getStockOnHand(scanned.item, sourceWarehouse) : (scanned.quantity || 1);

                        return (
                          <div key={idx} className="bg-white border border-[#E5E5E5] rounded-[10px] p-3">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-[13px] text-[#1B1B1B] truncate">
                                  {scanned.item.itemName}
                                </div>
                                <div className="text-[11px] text-[#7A7A7A] mt-0.5">
                                  SKU: {scanned.item.sku || 'N/A'} • <span className="text-[#16A34A] font-medium">Max: {maxStock} pcs</span>
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  setBulkScannedItems(prev => prev.filter((_, i) => i !== idx));
                                }}
                                className="text-[#EF4444] hover:bg-[#FEF2F2] p-1 rounded-[6px] transition-colors flex-shrink-0 cursor-pointer"
                              >
                                <X size={15} />
                              </button>
                            </div>

                            {/* Quantity Controls */}
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkScannedItems(prev =>
                                    prev.map((item, i) => {
                                      if (i === idx && item.quantity > 1) {
                                        return { ...item, quantity: item.quantity - 1 };
                                      }
                                      return item;
                                    })
                                  );
                                }}
                                className="w-7 h-7 rounded-[6px] border border-[#E5E5E5] flex items-center justify-center text-[#525252] hover:bg-[#F4F4F5] transition-colors text-sm disabled:opacity-40 cursor-pointer"
                                disabled={scanned.quantity <= 1}
                              >
                                −
                              </button>
                              <input
                                type="number"
                                value={scanned.quantity}
                                onChange={(e) => {
                                  const rawVal = parseInt(e.target.value) || 1;
                                  const limit = maxStock > 0 ? maxStock : 1;
                                  if (rawVal > limit) {
                                    alert(`❌ Cannot enter more than available stock (${limit} pcs).`);
                                  }
                                  const qty = Math.min(limit, Math.max(1, rawVal));
                                  setBulkScannedItems(prev =>
                                    prev.map((item, i) => {
                                      if (i === idx) {
                                        return { ...item, quantity: qty };
                                      }
                                      return item;
                                    })
                                  );
                                }}
                                className="w-12 h-7 text-center text-[13px] border border-[#E5E5E5] rounded-[6px] focus:border-[#F2572B] focus:outline-none focus:ring-2 focus:ring-[#F2572B]/15"
                                min="1"
                                max={maxStock}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkScannedItems(prev => {
                                    const currentItem = prev[idx];
                                    if (!currentItem) return prev;
                                    const max = sourceWarehouse ? getStockOnHand(currentItem.item, sourceWarehouse) : (currentItem.quantity || 1);
                                    if (currentItem.quantity >= max) {
                                      alert(`❌ Cannot add more. Only ${max} pcs available for "${currentItem.item.itemName}".`);
                                      return prev;
                                    }
                                    return prev.map((item, i) => {
                                      if (i === idx) {
                                        return {
                                          ...item,
                                          quantity: Math.min(max, (item.quantity || 0) + 1)
                                        };
                                      }
                                      return item;
                                    });
                                  });
                                }}
                                className="w-7 h-7 rounded-[6px] border border-[#E5E5E5] flex items-center justify-center text-[#525252] hover:bg-[#F4F4F5] transition-colors text-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                disabled={scanned.quantity >= maxStock}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="border-t border-[#E5E5E5] bg-white px-6 py-4 flex items-center justify-end gap-2.5">
              <button
                onClick={handleBulkAddClose}
                className="rf-btn-cancel !h-[38px] !px-4 !text-[13px]"
              >
                Cancel
              </button>
              <button
                onClick={handleBulkAddItems}
                disabled={bulkScannedItems.length === 0}
                className="rf-btn-primary !h-[38px] !px-5 !text-[13px] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Add Items
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default TransferOrderCreate;
