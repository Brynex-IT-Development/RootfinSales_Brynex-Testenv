import { useState, useEffect, useRef } from "react";
import { useKeyboardFormNav } from "../hooks/useKeyboardFormNav";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Search, ChevronLeft, Plus, ChevronDown, Trash2, RefreshCw, Calendar, FileText } from "lucide-react";
import baseUrl from "../api/api";
import { mapLocNameToWarehouse as mapWarehouse } from "../utils/warehouseMapping";
import useSidebar from "../hooks/useSidebar";
import Header from "../components/Header";
import { getActiveStores, getUserStoreName, isSameStore } from "../utils/storeService";
import { isAdminOrSuperAdmin } from "../utils/roleUtils";

// Every item an adjustment can use: standalone items plus all item-group variants
// (/api/shoe-sales/items returns both). Loaded once and shared by all rows for a minute.
let adjustmentItemsCache = { promise: null, at: 0 };
const loadAdjustmentItems = (apiUrl) => {
  const fresh = adjustmentItemsCache.promise && Date.now() - adjustmentItemsCache.at < 60000;
  if (!fresh) {
    const params = new URLSearchParams({ page: "1", limit: "10000", isAdmin: "true" });
    adjustmentItemsCache = {
      at: Date.now(),
      promise: fetch(`${apiUrl}/api/shoe-sales/items?${params}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
        .then((data) => {
          const list = Array.isArray(data) ? data : (data.items || []);
          const seen = new Set();
          return list
            .filter((item) => item && item.isActive !== false)
            .map((item) => ({ ...item, groupName: item.groupName || item.itemGroupName || "" }))
            .filter((item) => {
              const key = String(item._id || `${item.itemGroupId || ""}:${item.sku || item.itemName}`);
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
        })
        .catch((error) => {
          adjustmentItemsCache = { promise: null, at: 0 };
          throw error;
        }),
    };
  }
  return adjustmentItemsCache.promise;
};

const ITEM_RENDER_STEP = 50;

// Compact Custom Dropdown Component
const CompactDropdown = ({ value, onChange, options, placeholder = "Select...", required = false }) => {
  const buttonRef = useRef(null);
  const dropdownRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0 });

  const updatePos = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setDropdownPos({
      top: rect.bottom + 2,
      left: rect.left,
      width: rect.width,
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

  const filteredOptions = options.filter((opt) =>
    opt.toLowerCase().includes(searchTerm.toLowerCase())
  );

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
      <div className="rounded-[10px] shadow-xl bg-white border border-[#E5E5E5] overflow-hidden animate-in fade-in duration-100">
        <div className="flex items-center gap-2 border-b border-[#F0F0F0] px-3 py-2 bg-[#FAFAFA]">
          <Search size={13} className="text-[#7A7A7A]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search..."
            className="h-7 w-full border-none bg-transparent text-[13px] text-[#212121] outline-none placeholder:text-[#A1A1AA]"
            onClick={(e) => e.stopPropagation()}
            autoFocus
          />
        </div>
        <div className="py-1 max-h-[220px] overflow-y-auto rf-select__menu-list" style={{ scrollbarWidth: "thin" }}>
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2.5 text-[12px] text-[#7A7A7A] text-center">No options found</div>
          ) : (
            filteredOptions.map((option) => {
              const isSelected = option === value;
              return (
                <div
                  key={option}
                  onClick={() => {
                    onChange({ target: { value: option } });
                    setIsOpen(false);
                    setSearchTerm("");
                  }}
                  className={`px-3.5 py-2 text-[13px] cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-[#F2572B] text-white font-medium"
                      : "text-[#212121] hover:bg-[#FDE3D9] hover:text-[#F2572B]"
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
        <div
          ref={buttonRef}
          onClick={toggleDropdown}
          className={`w-full h-[40px] rounded-[10px] border bg-white text-[13px] transition-colors cursor-pointer pl-3.5 pr-2.5 flex items-center justify-between ${
            isOpen ? "border-[#F2572B] ring-2 ring-[#F2572B]/15" : "border-[#E5E5E5] hover:border-[#D4D4D8]"
          }`}
        >
          <span className={`truncate pr-2 ${!value ? "text-[#A1A1AA]" : "text-[#212121] font-medium"}`}>
            {selectedLabel}
          </span>
          <div className="flex items-center pl-2.5 border-l border-[#E5E5E5] h-[22px] shrink-0">
            <ChevronDown size={15} className={`text-[#525252] transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
          </div>
        </div>
      </div>
      {typeof document !== "undefined" && document.body && createPortal(dropdownPortal, document.body)}
    </>
  );
};

// ItemDropdown Component
const ItemDropdown = ({ value, onChange, warehouse, onStockFetched }) => {
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
  const buttonRef = useRef(null);
  const dropdownRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0, maxHeight: 300 });
  const [visibleCount, setVisibleCount] = useState(ITEM_RENDER_STEP);

  // Load all items (standalone + item-group variants). Previously only the first 100,
  // filtered to items already stocked in the selected store, and item-group variants were
  // never added because the groups list returns `items` as a count, not an array.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadAdjustmentItems(API_URL)
      .then((list) => { if (!cancelled) setItems(list); })
      .catch((error) => {
        console.error("Error fetching items:", error);
        if (!cancelled) setItems([]);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [API_URL]);

  useEffect(() => {
    if (value) {
      if (typeof value === "object" && value !== null) {
        setSelectedItem(value);
      } else if (items.length > 0) {
        const item = items.find((i) => i._id === value || i.itemName === value || i.name === value);
        setSelectedItem(item || null);
      }
    } else {
      setSelectedItem(null);
    }
  }, [value, items]);

  const onStockFetchedRef = useRef(onStockFetched);
  useEffect(() => {
    onStockFetchedRef.current = onStockFetched;
  }, [onStockFetched]);

  const prevItemRef = useRef(null);
  const prevWarehouseRef = useRef(null);

  useEffect(() => {
    const itemKey = selectedItem 
      ? (selectedItem.isFromGroup 
          ? `${selectedItem.itemGroupId}-${selectedItem.itemName || selectedItem.name}-${selectedItem.sku || ""}`
          : selectedItem._id)
      : null;
    
    if (!selectedItem || !warehouse) {
      prevItemRef.current = itemKey;
      prevWarehouseRef.current = warehouse;
      return;
    }
    
    if (itemKey === prevItemRef.current && warehouse === prevWarehouseRef.current) {
      return;
    }
    
    prevItemRef.current = itemKey;
    prevWarehouseRef.current = warehouse;
    
    const fetchStock = async () => {
      try {
        const params = new URLSearchParams({
          warehouse: warehouse,
        });
        
        if (selectedItem.isFromGroup) {
          params.append("itemGroupId", selectedItem.itemGroupId);
          params.append("itemName", selectedItem.itemName || selectedItem.name);
          if (selectedItem.sku) params.append("itemSku", selectedItem.sku);
        } else {
          params.append("itemId", selectedItem._id);
        }
        
        const response = await fetch(`${API_URL}/api/inventory/adjustments/stock/item?${params}`);
        if (response.ok) {
          const stockData = await response.json();
          let availableStock = 0;
          
          if (stockData.warehouseStocks && Array.isArray(stockData.warehouseStocks)) {
            // Exact store match ("Store 1" must not pick up "Store 10")
            availableStock = stockData.warehouseStocks
              .filter((ws) => ws?.warehouse && isSameStore(ws.warehouse, warehouse))
              .reduce((sum, ws) => sum + (parseFloat(ws.stockOnHand) || 0), 0);
          }
          
          if (onStockFetchedRef.current) {
            onStockFetchedRef.current(availableStock);
          }
        }
      } catch (error) {
        console.error("Error fetching stock:", error);
      }
    };
    
    fetchStock();
  }, [selectedItem, warehouse, API_URL]);

  // Below the field when there is room, otherwise above it; list height capped to the space.
  const updatePos = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const GAP = 2;
    const MARGIN = 12;
    const SEARCH_BAR = 46;
    const spaceBelow = window.innerHeight - rect.bottom - GAP - MARGIN;
    const spaceAbove = rect.top - GAP - MARGIN;
    const openUp = spaceBelow < 260 && spaceAbove > spaceBelow;
    const available = openUp ? spaceAbove : spaceBelow;
    const width = Math.min(Math.max(rect.width, 360), window.innerWidth - 2 * MARGIN);
    setDropdownPos({
      top: openUp ? undefined : rect.bottom + GAP,
      bottom: openUp ? window.innerHeight - rect.top + GAP : undefined,
      left: Math.max(MARGIN, Math.min(rect.left, window.innerWidth - width - MARGIN)),
      width,
      maxHeight: Math.max(120, Math.min(360, available - SEARCH_BAR)),
    });
  };

  const toggleDropdown = (e) => {
    e.stopPropagation();
    if (!isOpen) updatePos();
    setIsOpen((p) => !p);
  };

  useEffect(() => {
    setVisibleCount(ITEM_RENDER_STEP);
  }, [searchTerm, isOpen]);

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

  const handleSelectItem = (item) => {
    setSelectedItem(item);
    onChange(item);
    setIsOpen(false);
    setSearchTerm("");
  };

  const filteredItems = items.filter((item) => {
    const searchLower = searchTerm.toLowerCase().trim();
    if (!searchLower) return true;
    const itemName = (item.itemName || item.name || "").toLowerCase();
    const sku = (item.sku || "").toLowerCase();
    const groupName = (item.groupName || "").toLowerCase();
    return itemName.includes(searchLower) || sku.includes(searchLower) || groupName.includes(searchLower);
  });
  const shownItems = filteredItems.slice(0, visibleCount);

  // Render the list in steps of 50 as the user scrolls (thousands of items stay fast)
  const handleListScroll = (e) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40 && visibleCount < filteredItems.length) {
      setVisibleCount((count) => count + ITEM_RENDER_STEP);
    }
  };

  const dropdownPortal = isOpen ? (
    <div
      ref={dropdownRef}
      style={{
        position: "fixed",
        top: dropdownPos.top,
        bottom: dropdownPos.bottom,
        left: dropdownPos.left,
        width: dropdownPos.width,
        zIndex: 999999,
      }}
    >
      <div className="rounded-[10px] shadow-xl bg-white border border-[#E5E5E5] overflow-hidden animate-in fade-in duration-100">
        <div className="flex items-center gap-2 border-b border-[#F0F0F0] px-3 py-2 bg-[#FAFAFA]">
          <Search size={13} className="text-[#7A7A7A]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Type or search item..."
            className="h-7 w-full border-none bg-transparent text-[13px] text-[#212121] outline-none placeholder:text-[#A1A1AA]"
            onClick={(e) => e.stopPropagation()}
            autoFocus
          />
        </div>
        <div
          className="py-1 overflow-y-auto rf-select__menu-list"
          style={{ scrollbarWidth: "thin", maxHeight: dropdownPos.maxHeight }}
          onScroll={handleListScroll}
        >
          {loading ? (
            <div className="px-4 py-6 text-center text-[12px] text-[#7A7A7A]">Loading items...</div>
          ) : filteredItems.length === 0 ? (
            <div className="px-4 py-6 text-center text-[12px] text-[#7A7A7A]">
              {searchTerm ? "No matching items found" : "No items available"}
            </div>
          ) : (
            shownItems.map((item) => {
              const isSelected = (typeof value === "object" && value?._id === item._id) || 
                                 (typeof value === "string" && value === (item.itemName || item.name || item._id));
              
              return (
                <div
                  key={item._id}
                  onClick={() => handleSelectItem(item)}
                  className={`px-3.5 py-2.5 cursor-pointer transition-colors border-b border-[#F4F4F5] flex items-center justify-between ${
                    isSelected ? "bg-[#FDE3D9] text-[#B23614]" : "hover:bg-[#FAFAFA] text-[#212121]"
                  }`}
                >
                  <div>
                    <div className="font-semibold text-[13px] text-[#1B1B1B]">
                      {item.itemName || item.name || "Unnamed Item"}
                    </div>
                    <div className="text-[11px] text-[#7A7A7A] mt-0.5">
                      {item.isFromGroup && <span className="text-[#F2572B] font-medium">[{item.groupName}] </span>}
                      SKU: {item.sku || "—"}
                    </div>
                  </div>
                  {item.costPrice !== undefined && (
                    <div className="text-[12px] font-semibold text-[#525252]">
                      ₹{parseFloat(item.costPrice || 0).toFixed(2)}
                    </div>
                  )}
                </div>
              );
            })
          )}
          {!loading && filteredItems.length > shownItems.length && (
            <div className="px-3.5 py-2 text-center text-[11px] text-[#7A7A7A]">
              Showing {shownItems.length} of {filteredItems.length} items — scroll for more or type to search
            </div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="relative w-full">
        <input
          ref={buttonRef}
          onClick={toggleDropdown}
          type="text"
          readOnly
          placeholder="Type or click to select an item"
          value={selectedItem ? (selectedItem.itemName || selectedItem.name || "") : ""}
          className="rf-input !h-[40px] cursor-pointer bg-white"
        />
      </div>
      {typeof document !== "undefined" && document.body && createPortal(dropdownPortal, document.body)}
    </>
  );
};

const InventoryAdjustmentCreate = () => {
  const navigate = useNavigate();
  const isSidebarOpen = useSidebar();
  const formContainerRef = useRef(null);
  const { id } = useParams();
  const isEditMode = !!id;
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
  
  const userStr = localStorage.getItem("rootfinuser");
  const user = userStr ? JSON.parse(userStr) : null;
  const userId = user?.email || user?._id || user?.id || "";
  // Role-based admins (super_admin/admin) have no `power` field, so check the role too
  const isAdmin = isAdminOrSuperAdmin(user) || (user?.power || "").toLowerCase() === "admin";
  
  const fallbackLocations = [];
  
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
  
  const mapLocNameToWarehouse = (locName) => {
    if (!locName) return "";
    return mapWarehouse(locName);
  };
  
  const userWarehouse = mapLocNameToWarehouse(userLocName);
  
  const [adjustmentType, setAdjustmentType] = useState("quantity");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [referenceNumberLoading, setReferenceNumberLoading] = useState(false);
  const [date, setDate] = useState(() => {
    const today = new Date();
    const day = String(today.getDate()).padStart(2, "0");
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const year = today.getFullYear();
    return `${year}-${month}-${day}`;
  });
  const [account, setAccount] = useState("Cost of Goods Sold");
  const [reason, setReason] = useState("");
  const [branch, setBranch] = useState("");
  const [warehouse, setWarehouse] = useState(() => {
    if (!isAdmin && userWarehouse) {
      return userWarehouse;
    }
    return "Warehouse";
  });
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditMode);
  
  const [tableRows, setTableRows] = useState([
    {
      id: 1,
      item: null,
      itemId: null,
      itemGroupId: null,
      itemName: "",
      itemSku: "",
      currentQuantity: 0,
      currentValue: 0,
      quantityAdjusted: "",
      newQuantity: "",
      unitCost: "",
      valueAdjusted: "",
      newValue: "",
    },
  ]);
  
  const accountOptions = [
    "Cost of Goods Sold",
    "Inventory Write-Offs",
    "Inventory Adjustments",
    "Expense",
    "Other Expenses",
  ];
  
  const reasonOptions = [
    "Stock Taking",
    "Damage",
    "Loss",
    "Theft",
    "Sales Return",
    "Inventory Revaluation",
    "Other",
  ];
  
  // Store options come from the backend store list
  const warehouseOptions = getActiveStores().map((st) => st.locName).filter(Boolean);
  const branchOptions = warehouseOptions;

  const handleRegenerateReferenceNumber = async () => {
    setReferenceNumberLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/inventory/adjustments/next-ref`);
      if (response.ok) {
        const data = await response.json();
        setReferenceNumber(data.referenceNumber || `IA-${String(Math.floor(1000 + Math.random() * 9000)).padStart(5, "0")}`);
      } else {
        setReferenceNumber(`IA-${String(Math.floor(1000 + Math.random() * 9000)).padStart(5, "0")}`);
      }
    } catch (error) {
      console.error("Error generating reference number:", error);
      setReferenceNumber(`IA-${String(Math.floor(1000 + Math.random() * 9000)).padStart(5, "0")}`);
    } finally {
      setReferenceNumberLoading(false);
    }
  };

  useEffect(() => {
    if (!isEditMode && !referenceNumber) {
      handleRegenerateReferenceNumber();
    }
  }, [isEditMode]);

  useEffect(() => {
    if (isEditMode && id && id !== "undefined") {
      const loadAdjustment = async () => {
        setLoading(true);
        try {
          const response = await fetch(`${API_URL}/api/inventory/adjustments/${id}`);
          if (!response.ok) throw new Error("Failed to load adjustment");
          const data = await response.json();
          
          setAdjustmentType(data.adjustmentType || "quantity");
          setReferenceNumber(data.referenceNumber || "");
          setDate(data.date ? new Date(data.date).toISOString().split("T")[0] : date);
          setAccount(data.account || "Cost of Goods Sold");
          setReason(data.reason || "");
          setBranch(data.branch || "");
          setWarehouse(data.warehouse || "Warehouse");
          setDescription(data.description || "");
          
          if (data.items && Array.isArray(data.items)) {
            const rows = data.items.map((item, index) => {
              const originalQuantity = item.currentQuantity || 0;
              const quantityAdjusted = parseFloat(item.quantityAdjusted) || 0;
              const calculatedNewQuantity = originalQuantity + quantityAdjusted;
              
              return {
                id: index + 1,
                item: { _id: item.itemId, itemName: item.itemName },
                itemId: item.itemId,
                itemGroupId: item.itemGroupId,
                itemName: item.itemName,
                itemSku: item.itemSku || "",
                currentQuantity: originalQuantity,
                currentValue: item.currentValue || 0,
                quantityAdjusted: item.quantityAdjusted?.toString() || "",
                newQuantity: calculatedNewQuantity.toString(),
                unitCost: item.unitCost?.toString() || "",
                valueAdjusted: item.valueAdjusted?.toString() || "",
                newValue: item.newValue?.toString() || "",
              };
            });
            setTableRows(rows.length > 0 ? rows : [{ id: 1, item: null, itemId: null, itemGroupId: null, itemName: "", itemSku: "", currentQuantity: 0, currentValue: 0, quantityAdjusted: "", newQuantity: "", unitCost: "", valueAdjusted: "", newValue: "" }]);
          }
        } catch (error) {
          console.error("Error loading adjustment:", error);
          alert("Failed to load adjustment");
          navigate("/inventory/adjustments");
        } finally {
          setLoading(false);
        }
      };
      loadAdjustment();
    }
  }, [isEditMode, id, API_URL, navigate, date]);

  const handleItemSelect = (rowId, selectedItem) => {
    if (!selectedItem) {
      setTableRows(rows => rows.map(row => {
        if (row.id === rowId) {
          return {
            ...row,
            item: null,
            itemId: null,
            itemGroupId: null,
            itemName: "",
            itemSku: "",
            currentQuantity: 0,
            currentValue: 0,
            quantityAdjusted: "",
            newQuantity: "",
            unitCost: "",
            valueAdjusted: "",
            newValue: "",
          };
        }
        return row;
      }));
      return;
    }
    
    setTableRows(rows => rows.map(row => {
      if (row.id === rowId) {
        return {
          ...row,
          item: selectedItem,
          itemId: selectedItem.isFromGroup ? null : selectedItem._id,
          itemGroupId: selectedItem.itemGroupId || null,
          itemName: selectedItem.itemName || selectedItem.name || "",
          itemSku: selectedItem.sku || "",
          unitCost: selectedItem.costPrice ? String(selectedItem.costPrice) : "",
        };
      }
      return row;
    }));
  };

  const handleStockFetched = (rowId) => (stock) => {
    setTableRows(rows => rows.map(row => {
      if (row.id === rowId) {
        const currentQty = stock;
        const unitCostNum = parseFloat(row.unitCost) || 0;
        const currentVal = currentQty * unitCostNum;
        
        let newQty = row.newQuantity;
        let qtyAdj = row.quantityAdjusted;
        
        if (qtyAdj !== "" && qtyAdj !== undefined) {
          const adj = parseFloat(qtyAdj) || 0;
          newQty = (currentQty + adj).toString();
        } else if (newQty !== "" && newQty !== undefined) {
          const nQty = parseFloat(newQty) || 0;
          qtyAdj = (nQty - currentQty).toString();
        }
        
        return {
          ...row,
          currentQuantity: currentQty,
          currentValue: currentVal,
          newQuantity: newQty,
          quantityAdjusted: qtyAdj,
        };
      }
      return row;
    }));
  };

  const handleQuantityAdjustedChange = (rowId, value) => {
    setTableRows(rows => rows.map(row => {
      if (row.id === rowId) {
        const adj = parseFloat(value) || 0;
        const newQty = (row.currentQuantity + adj).toFixed(2);
        return {
          ...row,
          quantityAdjusted: value,
          newQuantity: value === "" ? "" : newQty,
        };
      }
      return row;
    }));
  };

  const handleNewQuantityChange = (rowId, value) => {
    setTableRows(rows => rows.map(row => {
      if (row.id === rowId) {
        const nQty = parseFloat(value) || 0;
        const adj = (nQty - row.currentQuantity).toFixed(2);
        const uCost = parseFloat(row.unitCost) || 0;
        const nVal = (nQty * uCost).toFixed(2);
        const valAdj = ((nQty - row.currentQuantity) * uCost).toFixed(2);
        
        return {
          ...row,
          newQuantity: value,
          quantityAdjusted: value === "" ? "" : adj,
          newValue: value === "" ? "" : nVal,
          valueAdjusted: value === "" ? "" : valAdj,
        };
      }
      return row;
    }));
  };

  const handleUnitCostChange = (rowId, value) => {
    setTableRows(rows => rows.map(row => {
      if (row.id === rowId) {
        const uCost = parseFloat(value) || 0;
        const nQty = parseFloat(row.newQuantity) || row.currentQuantity || 0;
        const nVal = (nQty * uCost).toFixed(2);
        const valAdj = ((nQty - row.currentQuantity) * uCost).toFixed(2);
        
        return {
          ...row,
          unitCost: value,
          newValue: nVal,
          valueAdjusted: valAdj,
        };
      }
      return row;
    }));
  };

  const handleAddRow = () => {
    setTableRows(rows => [
      ...rows,
      {
        id: Date.now(),
        item: null,
        itemId: null,
        itemGroupId: null,
        itemName: "",
        itemSku: "",
        currentQuantity: 0,
        currentValue: 0,
        quantityAdjusted: "",
        newQuantity: "",
        unitCost: "",
        valueAdjusted: "",
        newValue: "",
      },
    ]);
  };

  const handleDeleteRow = (rowId) => {
    if (tableRows.length <= 1) {
      setTableRows([{
        id: Date.now(),
        item: null,
        itemId: null,
        itemGroupId: null,
        itemName: "",
        itemSku: "",
        currentQuantity: 0,
        currentValue: 0,
        quantityAdjusted: "",
        newQuantity: "",
        unitCost: "",
        valueAdjusted: "",
        newValue: "",
      }]);
      return;
    }
    setTableRows(rows => rows.filter(row => row.id !== rowId));
  };

  const handleSave = async (status = "draft") => {
    if (!date || !warehouse || !account || !reason) {
      alert("Please fill in all required fields (Date, Warehouse, Account, Reason)");
      return;
    }
    
    if (tableRows.length === 0 || !tableRows.some(row => row.itemName)) {
      alert("Please add at least one item");
      return;
    }
    
    setSaving(true);
    try {
      const items = tableRows
        .filter(row => row.itemName)
        .map(row => ({
          itemId: row.itemId,
          itemGroupId: row.itemGroupId,
          itemName: row.itemName,
          itemSku: row.itemSku,
          currentQuantity: row.currentQuantity,
          currentValue: row.currentValue,
          quantityAdjusted: adjustmentType === "quantity" ? parseFloat(row.quantityAdjusted) || 0 : 0,
          newQuantity: parseFloat(row.newQuantity) || row.currentQuantity,
          unitCost: adjustmentType === "value" ? parseFloat(row.unitCost) || 0 : 0,
          valueAdjusted: adjustmentType === "value" ? parseFloat(row.valueAdjusted) || 0 : 0,
          newValue: adjustmentType === "value" ? parseFloat(row.newValue) || 0 : row.currentValue,
        }));
      
      const adjustmentData = {
        adjustmentType,
        referenceNumber,
        date: date ? new Date(date).toISOString() : new Date().toISOString(),
        account,
        reason,
        branch,
        warehouse,
        description,
        items: items.filter(item => item.itemName),
        status,
        userId,
      };
      
      const url = isEditMode 
        ? `${API_URL}/api/inventory/adjustments/${id}`
        : `${API_URL}/api/inventory/adjustments`;
      const method = isEditMode ? "PUT" : "POST";
      
      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(adjustmentData),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to save adjustment");
      }
      
      const savedAdjustment = await response.json();
      
      if (status === "adjusted") {
        const itemIds = items.filter(item => item.itemId).map(item => item.itemId);
        const itemNames = items.filter(item => item.itemName).map(item => item.itemName);
        
        window.dispatchEvent(new CustomEvent("stockUpdated", {
          detail: {
            itemIds,
            items: itemNames,
            warehouse,
            source: "inventory-adjustment",
            adjustmentId: savedAdjustment.id || savedAdjustment._id,
          }
        }));
      }
      
      alert(`Adjustment ${isEditMode ? "updated" : "saved"} successfully as ${status === "draft" ? "Draft" : "Adjusted"}`);
      navigate("/inventory/adjustments");
    } catch (error) {
      console.error("Error saving adjustment:", error);
      alert(error.message || "Failed to save adjustment. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  useKeyboardFormNav({
    containerRef: formContainerRef,
    onSave: () => handleSave("adjusted"),
    onSaveDraft: () => handleSave("draft"),
    enabled: !saving && !loading,
    autoFocusFirst: !isEditMode,
  });
  
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFA]">
        <Header title={isEditMode ? "Edit Adjustment" : "New Adjustment"} />
        <div className={`transition-all duration-300 p-8 min-h-screen flex items-center justify-center ${isSidebarOpen ? "ml-[240px]" : "ml-0"}`}>
          <div className="text-[#7A7A7A] text-[13px] flex items-center gap-2">
            <RefreshCw size={16} className="animate-spin text-[#F2572B]" />
            <span>Loading adjustment...</span>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <div ref={formContainerRef} data-kb-form="true" className="min-h-screen bg-[#FAFAFA] text-[#212121]">
      <Header title={isEditMode ? "Edit Adjustment" : "New Adjustment"} />
      <div className={`inventory-adjustment-wrapper transition-all duration-300 ${isSidebarOpen ? "ml-[240px]" : "ml-0"}`}>
        {/* Clean Page Title Header */}
        <div className="bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-4">
          <h1 className="text-[18px] font-semibold text-[#212121]">
            {isEditMode ? "Edit Adjustment" : "New Adjustment"}
          </h1>
        </div>
        <div className="p-5 md:p-6">
          {/* Top Header Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <button
                type="button"
                onClick={() => navigate("/inventory/adjustments")}
                className="h-[40px] px-4 rounded-[10px] border border-[#E5E5E5] bg-white hover:bg-[#FAFAFA] text-[#212121] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ChevronLeft size={15} className="text-[#525252]" />
                <span>Back to Inventory List</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate("/inventory/adjustments")}
                className="rf-btn-cancel !h-[40px] !px-4 !text-[13px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSave("draft")}
                disabled={saving}
                className="h-[40px] px-4 rounded-[10px] border border-[#E5E5E5] bg-white hover:bg-[#FAFAFA] text-[#212121] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <FileText size={15} className="text-[#F2572B]" />
                <span>Save as Draft</span>
              </button>
              <button
                type="button"
                onClick={() => handleSave("adjusted")}
                disabled={saving}
                className="rf-btn-primary !h-[40px] !px-5 !text-[13px]"
              >
                {saving ? "Saving..." : "Convert to Adjusted"}
              </button>
            </div>
          </div>

          {/* Main Details Card */}
          <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-6 space-y-5 mb-5">
            {/* Mode of Adjustment Selector */}
            <div className="flex flex-wrap items-center gap-6 text-[13px] text-[#212121]">
              <span className="font-semibold text-[#1B1B1B]">Mode of Adjustment :</span>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="adjustmentType"
                  value="quantity"
                  checked={adjustmentType === "quantity"}
                  onChange={(e) => setAdjustmentType(e.target.value)}
                  className="accent-[#F2572B] cursor-pointer w-4 h-4"
                />
                <span className="font-medium text-[#212121]">Quantity Adjustment</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="adjustmentType"
                  value="value"
                  checked={adjustmentType === "value"}
                  onChange={(e) => setAdjustmentType(e.target.value)}
                  className="accent-[#F2572B] cursor-pointer w-4 h-4"
                />
                <span className="font-medium text-[#212121]">Value Adjustment</span>
              </label>
            </div>

            {/* Form Fields: Row 1 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Reference Number */}
              <div>
                <label className="rf-field-label">Reference Number</label>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRegenerateReferenceNumber}
                    disabled={referenceNumberLoading}
                    className="w-[40px] h-[40px] rounded-[10px] bg-[#F2572B] hover:bg-[#D9431A] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50 group shadow-xs"
                    title="Generate new reference number"
                  >
                    <RefreshCw
                      size={15}
                      className={`transition-transform duration-300 group-hover:rotate-180 ${
                        referenceNumberLoading ? "animate-spin" : ""
                      }`}
                    />
                  </button>
                  <input
                    type="text"
                    value={referenceNumberLoading ? "Generating..." : (referenceNumber || "")}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="IA-00043"
                    disabled={referenceNumberLoading}
                    className="rf-input !h-[40px] font-medium"
                  />
                </div>
              </div>

              {/* Date */}
              <div>
                <label className="rf-field-label">
                  Date <span className="text-[#EF4444]">*</span>
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="rf-input !h-[40px] cursor-pointer"
                />
              </div>

              {/* Account */}
              <div>
                <label className="rf-field-label">
                  Account <span className="text-[#EF4444]">*</span>
                </label>
                <CompactDropdown
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  options={accountOptions}
                  placeholder="Select Account"
                  required
                />
              </div>
            </div>

            {/* Form Fields: Row 2 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Reason */}
              <div>
                <label className="rf-field-label">
                  Reason <span className="text-[#EF4444]">*</span>
                </label>
                <CompactDropdown
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  options={reasonOptions}
                  placeholder="Select Reason"
                  required
                />
              </div>

              {/* Branch */}
              <div>
                <label className="rf-field-label">
                  Branch <span className="text-[#EF4444]">*</span>
                </label>
                <CompactDropdown
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  options={branchOptions}
                  placeholder="Select Branch"
                  required
                />
              </div>

              {/* Warehouse */}
              <div>
                <label className="rf-field-label">
                  Warehouse <span className="text-[#EF4444]">*</span>
                </label>
                <CompactDropdown
                  value={warehouse}
                  onChange={(e) => setWarehouse(e.target.value)}
                  options={warehouseOptions}
                  placeholder="Select Warehouse"
                  required
                />
              </div>
            </div>

            {/* Description */}
            <div className="w-full md:w-1/2">
              <label className="rf-field-label">Description</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-[10px] border border-[#E5E5E5] bg-white p-3.5 text-[13px] text-[#212121] placeholder:text-[#A1A1AA] focus:border-[#F2572B] focus:outline-none focus:ring-2 focus:ring-[#F2572B]/15 transition-colors resize-none"
                placeholder="Enter description"
                maxLength={500}
              />
              <div className="text-[11px] text-[#7A7A7A] text-right mt-1">
                Maximum 500 characters
              </div>
            </div>
          </div>

          {/* Items Details Table Card */}
          <div className="bg-white rounded-[12px] border border-[#E5E5E5] shadow-[0_1px_2px_rgba(0,0,0,0.02)] overflow-hidden mb-6">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-[#1B1B1B] text-white">
                    <th className="px-4 py-3.5 text-left text-[11px] font-semibold uppercase tracking-wider">
                      ITEM DETAILS
                    </th>
                    <th className="px-4 py-3.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                      QUANTITY AVAILABLE
                    </th>
                    {adjustmentType === "quantity" ? (
                      <>
                        <th className="px-4 py-3.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                          NEW QUANTITY ON HAND
                        </th>
                        <th className="px-4 py-3.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                          QUANTITY ADJUSTED
                        </th>
                      </>
                    ) : (
                      <>
                        <th className="px-4 py-3.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                          NEW QUANTITY ON HAND
                        </th>
                        <th className="px-4 py-3.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                          UNIT COST
                        </th>
                        <th className="px-4 py-3.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                          NEW VALUE
                        </th>
                        <th className="px-4 py-3.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                          VALUE ADJUSTED
                        </th>
                      </>
                    )}
                    <th className="px-3 py-3.5 w-14 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0] bg-white">
                  {tableRows.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAFAFA]/70 transition-colors">
                      {/* ITEM DETAILS */}
                      <td className="px-4 py-3.5 align-middle min-w-[280px] border-r border-[#F5F5F5]">
                        <ItemDropdown
                          rowId={row.id}
                          value={row.item}
                          onChange={(item) => handleItemSelect(row.id, item)}
                          warehouse={warehouse}
                          onStockFetched={handleStockFetched(row.id)}
                          userWarehouse={userWarehouse}
                          isAdmin={isAdmin}
                          selectedWarehouse={warehouse}
                        />
                      </td>

                      {/* QUANTITY AVAILABLE */}
                      <td className="px-4 py-3.5 text-center align-middle text-[13px] font-medium text-[#1B1B1B] tabular-nums border-r border-[#F5F5F5]">
                        {row.currentQuantity !== undefined ? row.currentQuantity : 0}
                      </td>

                      {adjustmentType === "quantity" ? (
                        <>
                          {/* NEW QUANTITY ON HAND */}
                          <td className="px-4 py-3.5 align-middle border-r border-[#F5F5F5]">
                            <input
                              type="number"
                              value={row.newQuantity !== undefined ? row.newQuantity : ""}
                              onChange={(e) => handleNewQuantityChange(row.id, e.target.value)}
                              placeholder="0"
                              className="rf-input !h-[40px] max-w-[180px] mx-auto block text-center font-medium tabular-nums"
                            />
                          </td>

                          {/* QUANTITY ADJUSTED */}
                          <td className="px-4 py-3.5 align-middle border-r border-[#F5F5F5]">
                            <input
                              type="number"
                              value={row.quantityAdjusted !== undefined ? row.quantityAdjusted : ""}
                              onChange={(e) => handleQuantityAdjustedChange(row.id, e.target.value)}
                              placeholder="0"
                              className="rf-input !h-[40px] max-w-[180px] mx-auto block text-center font-medium tabular-nums"
                            />
                          </td>
                        </>
                      ) : (
                        <>
                          {/* NEW QUANTITY ON HAND */}
                          <td className="px-4 py-3.5 align-middle border-r border-[#F5F5F5]">
                            <input
                              type="number"
                              value={row.newQuantity !== undefined ? row.newQuantity : ""}
                              onChange={(e) => handleNewQuantityChange(row.id, e.target.value)}
                              placeholder="0"
                              className="rf-input !h-[40px] max-w-[130px] mx-auto block text-center font-medium tabular-nums"
                            />
                          </td>

                          {/* UNIT COST */}
                          <td className="px-4 py-3.5 align-middle border-r border-[#F5F5F5]">
                            <input
                              type="number"
                              value={row.unitCost !== undefined ? row.unitCost : ""}
                              onChange={(e) => handleUnitCostChange(row.id, e.target.value)}
                              placeholder="0.00"
                              className="rf-input !h-[40px] max-w-[130px] mx-auto block text-center font-medium tabular-nums"
                            />
                          </td>

                          {/* NEW VALUE */}
                          <td className="px-4 py-3.5 text-center align-middle text-[13px] font-medium text-[#212121] tabular-nums border-r border-[#F5F5F5]">
                            {row.newValue || "0.00"}
                          </td>

                          {/* VALUE ADJUSTED */}
                          <td className="px-4 py-3.5 text-center align-middle text-[13px] font-medium text-[#212121] tabular-nums border-r border-[#F5F5F5]">
                            {row.valueAdjusted || "0.00"}
                          </td>
                        </>
                      )}

                      {/* ACTIONS */}
                      <td className="px-3 py-3.5 align-middle text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          className="w-[36px] h-[36px] rounded-[8px] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA]/60 text-[#EF4444] flex items-center justify-center mx-auto cursor-pointer transition-colors"
                          title="Delete Row"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Below Table Actions */}
            <div className="px-4 py-3.5 bg-white border-t border-[#F0F0F0] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleAddRow}
                className="h-[38px] px-4 rounded-[10px] bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#212121] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus size={15} className="text-[#525252]" />
                <span>New Row</span>
              </button>
              <span className="text-[12px] text-[#7A7A7A]">
                All price exclude local tax
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default InventoryAdjustmentCreate;
