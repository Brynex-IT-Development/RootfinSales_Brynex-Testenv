import { useState, useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { useEnterToSave } from "../hooks/useEnterToSave";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Search, X, Plus, Pencil, Image as ImageIcon, ChevronDown, Mail, Printer, Download, Trash2, MoreVertical, Upload, Calendar, Check, ArrowLeft, Settings, UploadCloud, Minus, Layers, RotateCw, Copy, Zap, Usb, FileCode, Loader2, Barcode, QrCode, Scissors } from "lucide-react";
import baseUrl from "../api/api";
import { mapLocNameToWarehouse as mapWarehouse } from "../utils/warehouseMapping";
import ImageUpload from "../components/ImageUpload";
import useSidebar from "../hooks/useSidebar";
import Header from "../components/Header";
import { getActiveStores, storeNameOptions, useActiveStores, getUserStoreName, findStore, isWarehouseStore } from "../utils/storeService.js";
import { isAdminOrSuperAdmin, isWarehouseAdmin } from "../utils/roleUtils.js";
import { useKeyboardFormNav, focusNextField, focusAndSelectField } from "../hooks/useKeyboardFormNav";

import AppSelect from "../components/AppSelect.jsx";
import { printBills, downloadBillsPdf } from "../utils/billDocument.js";
import RootfinConfirmModal from "../components/RootfinModal";
const Label = ({ children, required = false }) => (
  <span className={`text-xs font-semibold uppercase tracking-[0.18em] ${required ? "text-[#ef4444]" : "text-[#64748b]"}`}>
    {children}
    {required && <span className="ml-0.5">*</span>}
  </span>
);

const Input = ({ placeholder = "", className = "", ...props }) => {
  const baseClasses = "w-full rounded-none border border-[#d7dcf5] bg-white text-sm text-[#1f2937] placeholder:text-[#9ca3af] focus:border-[#6366f1] focus:outline-none focus:ring-2 focus:ring-[#6366f1]/20 transition-all";
  const tableInputClasses = "h-[40px] px-3 py-2";
  const defaultClasses = "px-4 py-3";
  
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

const Select = ({ className = "", ...props }) => {
  const baseClasses = "w-full rounded-none border border-[#d7dcf5] bg-white text-sm text-[#1f2937] focus:border-[#6366f1] focus:outline-none focus:ring-2 focus:ring-[#6366f1]/20 transition-all cursor-pointer";
  const tableInputClasses = "h-[40px] px-3 py-2";
  const defaultClasses = "px-4 py-3";
  
  const isTableInput = className.includes("table-input");
  const finalClasses = `${baseClasses} ${isTableInput ? tableInputClasses : defaultClasses} ${className}`;
  
  return (
    <AppSelect
      {...props}
      className={finalClasses}
    />
  );
};

// TaxDropdown Component (from PurchaseOrderCreate)
const TaxDropdown = ({ rowId, value, onChange, taxOptions, nonTaxableOptions, onNewTax, className = "", placeholder = "Select a Tax", ...props }) => {
  const buttonRef = useRef(null);
  const dropdownRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTax, setSelectedTax] = useState(null);
  const [dropdownPos, setDropdownPos] = useState({
    top: 0,
    left: 0,
    width: 0,
  });

  useEffect(() => {
    if (value) {
      const tax = [...taxOptions, ...nonTaxableOptions].find((t) => t.id === value);
      setSelectedTax(tax);
    } else {
      setSelectedTax(null);
    }
  }, [value, taxOptions, nonTaxableOptions]);

  const updatePos = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setDropdownPos({
      top: rect.bottom + 6,
      left: rect.left,
      width: Math.max(rect.width, 280),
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

  const filteredTaxOptions = taxOptions.filter((tax) =>
    tax.display.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleSelectTax = (taxId) => {
    onChange(taxId);
    setIsOpen(false);
    setSearchTerm("");
  };

  const handleClearTax = (e) => {
    e.stopPropagation();
    onChange("");
    setSelectedTax(null);
  };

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
      <div className="rounded-none shadow-xl bg-white border border-[#d7dcf5] w-[280px] overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[#e2e8f0] px-3 py-2.5 bg-[#fafbff]">
          <Search size={14} className="text-[#94a3b8]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search"
            className="h-8 w-full border-none bg-transparent text-sm text-[#1f2937] outline-none placeholder:text-[#94a3b8]"
            onClick={(e) => e.stopPropagation()}
            autoFocus
          />
        </div>
        <div className="py-2 max-h-[400px] overflow-y-auto overflow-x-hidden" style={{ scrollbarWidth: 'thin', scrollbarColor: '#d3d3d3 #f5f5f5' }}>
          <div className="px-4 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748b]">
            NON-TAXABLE
          </div>
          {nonTaxableOptions.map((option) => (
            <div
              key={option.id}
              onClick={() => handleSelectTax(option.id)}
              className={`px-4 py-2.5 text-sm cursor-pointer transition-colors ${
                value === option.id
                  ? "bg-[#eff6ff] text-[#2563eb] font-medium border-l-2 border-l-[#2563eb]"
                  : "text-[#475569] hover:bg-[#f8fafc] hover:text-[#1f2937]"
              }`}
            >
              <div className="font-medium">{option.name}</div>
              <div className="text-xs text-[#94a3b8] mt-0.5">{option.description}</div>
            </div>
          ))}
          <div className="px-4 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748b]">
            TAX GROUP
          </div>
          {filteredTaxOptions.map((tax) => (
            <div
              key={tax.id}
              onClick={() => handleSelectTax(tax.id)}
              className={`flex items-center justify-between px-4 py-2.5 text-sm cursor-pointer transition-colors ${
                value === tax.id
                  ? "bg-[#f1f5f9] text-[#1f2937] font-medium border-l-2 border-l-[#64748b]"
                  : "text-[#475569] hover:bg-[#f8fafc] hover:text-[#1f2937]"
              }`}
            >
              <span>{tax.display}</span>
              {value === tax.id && <Check size={16} className="text-[#64748b]" />}
            </div>
          ))}
          <div
            onClick={() => {
              onNewTax();
              setIsOpen(false);
            }}
            className="flex items-center gap-2 px-4 py-2.5 text-sm text-[#2563eb] hover:bg-[#f8fafc] cursor-pointer transition-colors border-t border-[#e2e8f0] mt-2"
          >
            <Plus size={16} />
            <span>New Tax</span>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="relative w-full overflow-visible m-0 p-0">
        <button
          ref={buttonRef}
          onClick={toggleDropdown}
          type="button"
          className={`w-full rounded-none border border-gray-200 bg-white text-sm transition-colors cursor-pointer flex items-center justify-between focus:border-purple-600 focus:outline-none ${selectedTax ? 'text-gray-900 font-medium' : 'text-gray-400'} ${className || 'h-8 px-2.5 text-xs'}`}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="truncate text-left">
              {selectedTax ? selectedTax.display || selectedTax.name : placeholder}
            </span>
            {selectedTax && (
              <span
                onClick={handleClearTax}
                className="text-gray-400 hover:text-red-500 transition-colors inline-flex items-center p-0.5 rounded-none hover:bg-red-50 shrink-0 cursor-pointer"
                title="Clear selection"
                onMouseDown={(e) => e.stopPropagation()}
              >
                <X size={14} strokeWidth={2} />
              </span>
            )}
          </div>
          <ChevronDown 
            size={14} 
            className={`text-gray-400 transition-transform shrink-0 ml-1.5 ${isOpen ? "rotate-180" : ""}`}
            strokeWidth={2}
          />
        </button>
      </div>
      {typeof document !== "undefined" && document.body && createPortal(dropdownPortal, document.body)}
    </>
  );
};

// VendorDropdown Component
const VendorDropdown = ({ value, onChange, onNewVendor, autoFocus = false }) => {
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
  const buttonRef = useRef(null);
  const dropdownRef = useRef(null);
  const optionRefs = useRef([]);
  const suppressFocusOpenRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [dropdownPos, setDropdownPos] = useState({
    top: 0,
    left: 0,
    width: 0,
  });

  // Fetch vendors from API and localStorage (fallback)
  useEffect(() => {
    const loadVendors = async () => {
      setLoading(true);
      try {
        // Get user info
        const userStr = localStorage.getItem("rootfinuser");
        let user = null;
        try {
          user = userStr ? JSON.parse(userStr) : null;
        } catch {
          user = null;
        }
        const userId = user?.email || user?._id || user?.id || user?.locCode || null;
        const userPower = user?.power || "";
        const locCode = user?.locCode || "";

        let vendorsFromAPI = [];

        // Try to fetch from MongoDB API first
        if (userId) {
          try {
            const params = new URLSearchParams({ userId: String(userId) });
            if (userPower) params.append("userPower", userPower);
            if (locCode) params.append("locCode", locCode);
            const response = await fetch(`${API_URL}/api/purchase/vendors?${params.toString()}`);
            if (response.ok) {
              const data = await response.json();
              vendorsFromAPI = Array.isArray(data) ? data : [];
            }
          } catch (apiError) {
            console.warn("API fetch failed, trying localStorage:", apiError);
          }
        }
        
        // Fallback to localStorage if API returns no vendors or fails
        let vendorsFromLocalStorage = [];
        try {
          const savedVendors = JSON.parse(localStorage.getItem("vendors") || "[]");
          vendorsFromLocalStorage = Array.isArray(savedVendors) ? savedVendors : [];
        } catch (localError) {
          console.warn("Error reading localStorage:", localError);
        }
        
        // Combine both sources, prioritizing API results
        // Use a Map to avoid duplicates (by displayName or id)
        const vendorMap = new Map();
        
        // Add API vendors first
        vendorsFromAPI.forEach(vendor => {
          const key = vendor.displayName || vendor.companyName || vendor._id || vendor.id;
          if (key) vendorMap.set(key, vendor);
        });
        
        // Add localStorage vendors if not already present
        vendorsFromLocalStorage.forEach(vendor => {
          const key = vendor.displayName || vendor.companyName || vendor.id;
          if (key && !vendorMap.has(key)) {
            vendorMap.set(key, vendor);
          }
        });
        
        setVendors(Array.from(vendorMap.values()));
      } catch (error) {
        console.error("Error loading vendors:", error);
        // Final fallback to localStorage only
        try {
          const savedVendors = JSON.parse(localStorage.getItem("vendors") || "[]");
          setVendors(Array.isArray(savedVendors) ? savedVendors : []);
        } catch {
          setVendors([]);
        }
      } finally {
        setLoading(false);
      }
    };

    loadVendors();
    
    // Listen for custom event when vendor is saved
    const handleVendorSaved = () => {
      loadVendors();
    };
    
    // Also listen for localStorage changes
    const handleStorageChange = (e) => {
      if (e.key === "vendors") {
        loadVendors();
      }
    };
    
    window.addEventListener("vendorSaved", handleVendorSaved);
    window.addEventListener("storage", handleStorageChange);
    
    return () => {
      window.removeEventListener("vendorSaved", handleVendorSaved);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [API_URL]);

  // Set selected vendor from value
  useEffect(() => {
    if (value) {
      if (typeof value === 'object' && value !== null) {
        setSelectedVendor(value);
      } else if (vendors.length > 0) {
        // Support both MongoDB _id and old id format
        const vendor = vendors.find((v) => 
          v._id === value || 
          v.id === value || 
          v.displayName === value || 
          v.companyName === value
        );
        setSelectedVendor(vendor || null);
      }
    } else {
      setSelectedVendor(null);
    }
  }, [value, vendors]);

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

  // Filter vendors based on search term
  const filteredVendors = vendors.filter((vendor) => {
    const searchLower = searchTerm.toLowerCase();
    const displayName = (vendor.displayName || "").toLowerCase();
    const companyName = (vendor.companyName || "").toLowerCase();
    const email = (vendor.email || "").toLowerCase();
    return displayName.includes(searchLower) || companyName.includes(searchLower) || email.includes(searchLower);
  });

  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchTerm, isOpen]);

  useEffect(() => {
    if (isOpen && optionRefs.current[highlightedIndex]) {
      optionRefs.current[highlightedIndex].scrollIntoView({ block: "nearest" });
    }
  }, [highlightedIndex, isOpen]);

  const handleSelectVendor = (vendor, moveNext = false) => {
    onChange(vendor);
    setIsOpen(false);
    setSearchTerm("");
    if (moveNext && buttonRef.current) {
      setTimeout(() => {
        focusNextField(buttonRef.current, null, 1);
      }, 0);
    }
  };

  const handleClearVendor = (e) => {
    e.stopPropagation();
    onChange("");
    setSelectedVendor(null);
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filteredVendors.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredVendors.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filteredVendors.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + filteredVendors.length) % filteredVendors.length);
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) {
        setIsOpen(false);
        setSearchTerm("");
        if (buttonRef.current) {
          suppressFocusOpenRef.current = true;
          focusNextField(buttonRef.current, null, -1);
        }
        return;
      }
      if (filteredVendors.length > 0) {
        const chosen = filteredVendors[highlightedIndex] || filteredVendors[0];
        handleSelectVendor(chosen, true);
      } else if (selectedVendor) {
        setIsOpen(false);
        setSearchTerm("");
        setTimeout(() => focusNextField(buttonRef.current, null, 1), 0);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      setSearchTerm("");
      suppressFocusOpenRef.current = true;
      buttonRef.current?.focus();
    }
  };

  const dropdownPortal = isOpen ? (
    <div
      ref={dropdownRef}
      data-kb-dropdown-menu="true"
      style={{
        position: "fixed",
        top: dropdownPos.top,
        left: dropdownPos.left,
        width: dropdownPos.width,
        zIndex: 999999,
      }}
    >
      <div className="rounded-none shadow-xl bg-white border border-gray-200 overflow-hidden">
        <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2 bg-gray-50/70">
          <Search size={13} className="text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search vendors..."
            className="h-6 w-full border-none bg-transparent text-xs text-gray-800 outline-none placeholder:text-gray-400"
            onClick={(e) => e.stopPropagation()}
            autoFocus
          />
        </div>
        <div className="py-1 max-h-[280px] overflow-y-auto overflow-x-hidden" style={{ scrollbarWidth: 'thin', scrollbarColor: '#d3d3d3 #f5f5f5' }}>
          {loading ? (
            <div className="px-4 py-4 text-center text-xs text-gray-500">Loading vendors...</div>
          ) : filteredVendors.length === 0 ? (
            <div className="px-4 py-4 text-center text-xs text-gray-500">
              {searchTerm ? "No vendors found" : "No vendors available"}
            </div>
          ) : (
            filteredVendors.map((vendor, idx) => {
              const vendorId = vendor._id || vendor.id;
              const isSelected = Boolean(
                value && (
                  (typeof value === 'object' && value !== null && (
                    (vendorId && (value._id === vendorId || value.id === vendorId)) ||
                    (vendor.displayName && value.displayName === vendor.displayName)
                  )) ||
                  (typeof value === 'string' && value.trim() !== "" && (
                    value === vendorId ||
                    value === vendor.displayName ||
                    value === vendor.companyName
                  ))
                )
              );
              const isHighlighted = idx === highlightedIndex;
              
              return (
                <div
                  key={vendor._id || vendor.id}
                  ref={(el) => { optionRefs.current[idx] = el; }}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => handleSelectVendor(vendor, true)}
                  className={`px-4 py-2.5 cursor-pointer text-xs transition-colors ${
                    isHighlighted
                      ? "bg-[#F2572B] text-white font-medium"
                      : isSelected
                      ? "bg-[#FDE3D9] text-[#1B1B1B] font-medium"
                      : "text-gray-700 hover:bg-purple-50 hover:text-purple-900"
                  }`}
                >
                  <div className="truncate">
                    {vendor.displayName || vendor.companyName || "Unnamed Vendor"}
                  </div>
                </div>
              );
            })
          )}
          <div
            onClick={() => {
              onNewVendor();
              setIsOpen(false);
            }}
            className="flex items-center gap-1.5 px-4 py-2.5 text-xs text-purple-600 hover:bg-purple-50 cursor-pointer transition-colors border-t border-gray-100 font-medium"
          >
            <Plus size={14} />
            <span>Add New Vendor</span>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="relative w-full overflow-visible m-0 p-0">
        <div className="relative">
          <input
            ref={buttonRef}
            onClick={toggleDropdown}
            onFocus={() => {
              if (suppressFocusOpenRef.current) {
                suppressFocusOpenRef.current = false;
                return;
              }
              if (!isOpen && !selectedVendor) {
                updatePos();
                setIsOpen(true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                updatePos();
                setIsOpen(true);
              } else if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                if (e.shiftKey) {
                  focusNextField(buttonRef.current, null, -1);
                } else if (selectedVendor) {
                  focusNextField(buttonRef.current, null, 1);
                } else {
                  updatePos();
                  setIsOpen(true);
                }
              }
            }}
            data-kb-trigger="true"
            data-kb-custom-enter="true"
            data-kb-autofocus={autoFocus ? "true" : undefined}
            type="text"
            readOnly
            value={selectedVendor ? (selectedVendor.displayName || selectedVendor.companyName || "") : ""}
            placeholder="Type or click to select a vendor"
            className={`w-full h-9 rounded-none border ${
              isOpen ? "border-purple-600 ring-1 ring-purple-600" : "border-gray-200"
            } bg-white text-xs text-gray-900 placeholder:text-gray-400 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600 transition-colors cursor-pointer px-3 py-2 pr-8`}
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {selectedVendor && (
              <button
                onClick={handleClearVendor}
                className="text-gray-400 hover:text-red-500 transition-colors inline-flex items-center bg-transparent border-none p-0.5 rounded-none hover:bg-red-50 shrink-0 m-0 cursor-pointer"
                type="button"
                title="Clear selection"
                onMouseDown={(e) => e.stopPropagation()}
              >
                <X size={14} strokeWidth={2} />
              </button>
            )}
            <ChevronDown 
              size={14} 
              className={`text-gray-500 transition-transform shrink-0 ${isOpen ? "rotate-180" : ""}`}
              strokeWidth={2}
            />
          </div>
        </div>
      </div>
      {typeof document !== "undefined" && document.body && createPortal(dropdownPortal, document.body)}
    </>
  );
};

// ItemDropdown Component
const ItemDropdown = ({
  rowId,
  value,
  description,
  onDescriptionChange,
  onChange,
  onNewItem,
  onOpenGroupModal,
  warehouse,
}) => {
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const dropdownRef = useRef(null);
  const [dropdownPos, setDropdownPos] = useState({
    top: 0,
    left: 0,
    width: 0,
  });

  useEffect(() => {
    const fetchItems = async () => {
      setLoading(true);
      try {
        const response = await fetch(`${API_URL}/api/shoe-sales/items?page=1&limit=100`);
        if (!response.ok) throw new Error("Failed to fetch items");
        const data = await response.json();
        let itemsList = [];
        if (Array.isArray(data)) {
          itemsList = data;
        } else if (data.items && Array.isArray(data.items)) {
          itemsList = data.items;
        }
        const activeItems = itemsList.filter((i) => i?.isActive !== false && String(i?.isActive).toLowerCase() !== "false");
        setItems(activeItems);
      } catch (error) {
        console.error("Error fetching items:", error);
        setItems([]);
      } finally {
        setLoading(false);
      }
    };
    fetchItems();
  }, []);

  useEffect(() => {
    if (value) {
      if (typeof value === "object" && value !== null) {
        setInputValue(value.itemName || "");
      } else if (typeof value === "string") {
        setInputValue(value);
      }
    } else {
      setInputValue("");
    }
  }, [value]);

  const updatePos = () => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setDropdownPos({
      top: rect.bottom + 2,
      left: rect.left,
      width: Math.max(rect.width, 320),
    });
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInputValue(val);
    onChange(val);
    updatePos();
    if (!isOpen) setIsOpen(true);
  };

  const handleSelectItem = (item) => {
    onChange(item);
    setInputValue(item.itemName || "");
    setIsOpen(false);
  };

  useEffect(() => {
    const handleClick = (e) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target) &&
        containerRef.current &&
        !containerRef.current.contains(e.target)
      ) {
        setIsOpen(false);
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

  const filteredItems = items.filter((item) => {
    const searchLower = (inputValue || "").toLowerCase();
    const itemName = (item.itemName || "").toLowerCase();
    const sku = (item.sku || "").toLowerCase();
    return itemName.includes(searchLower) || sku.includes(searchLower);
  });

  const getStockOnHand = (item, selectedWarehouse) => {
    if (!item.warehouseStocks || !Array.isArray(item.warehouseStocks)) return 0;
    
    if (!selectedWarehouse || selectedWarehouse === "All Stores") {
      return item.warehouseStocks.reduce((sum, ws) => {
        const stock = typeof ws.stockOnHand === "number" ? ws.stockOnHand : 0;
        return sum + stock;
      }, 0);
    }
    
    const warehouseStock = item.warehouseStocks.find((ws) => {
      if (!ws.warehouse) return false;
      const wsWarehouse = ws.warehouse.toString().toLowerCase().trim();
      const selectedWarehouseLower = selectedWarehouse.toLowerCase().trim();
      if (wsWarehouse === selectedWarehouseLower) return true;
      const normalizedWs = mapWarehouse(ws.warehouse);
      const normalizedSelected = mapWarehouse(selectedWarehouse);
      if (normalizedWs && normalizedSelected) {
        return normalizedWs.toLowerCase().trim() === normalizedSelected.toLowerCase().trim();
      }
      return false;
    });
    
    return warehouseStock ? (typeof warehouseStock.stockOnHand === "number" ? warehouseStock.stockOnHand : 0) : 0;
  };

  // Toggle to hide dropdown popup menu while preserving code
  const SHOW_ITEM_DROPDOWN = false;

  const dropdownPortal = (isOpen && SHOW_ITEM_DROPDOWN) ? (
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
      <div className="rounded-none shadow-xl bg-white border border-gray-200 overflow-hidden">
        <div className="py-1 max-h-[260px] overflow-y-auto overflow-x-hidden" style={{ scrollbarWidth: "thin", scrollbarColor: "#d3d3d3 #f5f5f5" }}>
          {loading ? (
            <div className="px-4 py-3 text-center text-xs text-gray-500">Loading items...</div>
          ) : filteredItems.length === 0 ? (
            <div className="px-4 py-3 text-center text-xs text-gray-500">
              {inputValue ? "No matching catalog items (custom name will be used)" : "No items available"}
            </div>
          ) : (
            filteredItems.map((item) => {
              const stockOnHand = getStockOnHand(item, warehouse);
              const itemId = item._id || item.id;
              const isSelected = Boolean(
                value && (
                  (typeof value === "object" && value !== null && (
                    (itemId && (value._id === itemId || value.id === itemId)) ||
                    (item.itemName && value.itemName === item.itemName)
                  )) ||
                  (typeof value === "string" && value.trim() !== "" && (
                    value === itemId ||
                    value === item.itemName
                  ))
                )
              );
              
              return (
                <div
                  key={item._id || item.id}
                  onClick={() => handleSelectItem(item)}
                  className={`px-4 py-2.5 cursor-pointer text-xs transition-colors flex items-center justify-between ${
                    isSelected
                      ? "bg-[#F2572B] text-white font-medium"
                      : "text-gray-700 hover:bg-purple-50 hover:text-purple-900"
                  }`}
                >
                  <div className="truncate flex-1 min-w-0 mr-2">
                    <div className="truncate font-medium">{item.itemName || "Unnamed Item"}</div>
                    {item.sku && <div className={`text-[10px] ${isSelected ? "text-white/80" : "text-gray-400"}`}>SKU: {item.sku}</div>}
                  </div>
                  <div className={`text-[11px] shrink-0 ${isSelected ? "text-white" : "text-gray-500"}`}>
                    {stockOnHand.toFixed(0)} pcs
                  </div>
                </div>
              );
            })
          )}
          <div
            onClick={() => {
              onNewItem();
              setIsOpen(false);
            }}
            className="flex items-center gap-1.5 px-4 py-2.5 text-xs text-purple-600 hover:bg-purple-50 cursor-pointer transition-colors border-t border-gray-100 font-medium"
          >
            <Plus size={14} />
            <span>Add New Item Master</span>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div ref={containerRef} className="relative w-full overflow-visible m-0 p-0">
        <div
          className={`w-full h-8 rounded-none border ${
            isOpen ? "border-purple-600 ring-1 ring-purple-600" : "border-gray-200"
          } bg-white px-2.5 flex items-center justify-between text-xs text-gray-800 hover:border-purple-300 focus-within:border-purple-600 transition-colors`}
        >
          <input
            ref={inputRef}
            type="text"
            data-bill-row-first={rowId}
            value={inputValue}
            onChange={handleInputChange}
            onFocus={() => {
              updatePos();
              setIsOpen(true);
            }}
            placeholder="Type or select an item..."
            className="w-full h-full border-none bg-transparent p-0 text-xs text-gray-900 focus:outline-none placeholder:text-gray-400"
          />
          <div className="flex items-center gap-1 shrink-0 ml-1.5">
            {inputValue && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  setInputValue("");
                  onChange(null);
                }}
                className="text-gray-400 hover:text-red-500 transition-colors p-0.5 rounded-none hover:bg-red-50 cursor-pointer"
                title="Clear item"
              >
                <X size={13} />
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                updatePos();
                setIsOpen(!isOpen);
              }}
              className="text-gray-400 hover:text-gray-600 transition-transform p-0.5 cursor-pointer"
            >
              <ChevronDown size={13} className={`${isOpen ? "rotate-180" : ""}`} />
            </button>
          </div>
        </div>
      </div>
      {typeof document !== "undefined" && document.body && dropdownPortal && createPortal(dropdownPortal, document.body)}
    </>
  );
};

// Indian States List for Supply
const SUPPLY_STATE_OPTIONS = [
  { code: "KL", name: "Kerala", value: "[KL] - Kerala" },
  { code: "TN", name: "Tamil Nadu", value: "[TN] - Tamil Nadu" },
  { code: "KA", name: "Karnataka", value: "[KA] - Karnataka" },
  { code: "MH", name: "Maharashtra", value: "[MH] - Maharashtra" },
  { code: "DL", name: "Delhi", value: "[DL] - Delhi" },
  { code: "GJ", name: "Gujarat", value: "[GJ] - Gujarat" },
  { code: "RJ", name: "Rajasthan", value: "[RJ] - Rajasthan" },
  { code: "UP", name: "Uttar Pradesh", value: "[UP] - Uttar Pradesh" },
  { code: "WB", name: "West Bengal", value: "[WB] - West Bengal" },
  { code: "AP", name: "Andhra Pradesh", value: "[AP] - Andhra Pradesh" },
  { code: "TS", name: "Telangana", value: "[TS] - Telangana" },
  { code: "AR", name: "Arunachal Pradesh", value: "[AR] - Arunachal Pradesh" },
  { code: "AS", name: "Assam", value: "[AS] - Assam" },
  { code: "BR", name: "Bihar", value: "[BR] - Bihar" },
  { code: "CG", name: "Chhattisgarh", value: "[CG] - Chhattisgarh" },
  { code: "GA", name: "Goa", value: "[GA] - Goa" },
  { code: "HR", name: "Haryana", value: "[HR] - Haryana" },
  { code: "HP", name: "Himachal Pradesh", value: "[HP] - Himachal Pradesh" },
  { code: "JH", name: "Jharkhand", value: "[JH] - Jharkhand" },
  { code: "MP", name: "Madhya Pradesh", value: "[MP] - Madhya Pradesh" },
  { code: "MN", name: "Manipur", value: "[MN] - Manipur" },
  { code: "ML", name: "Meghalaya", value: "[ML] - Meghalaya" },
  { code: "MZ", name: "Mizoram", value: "[MZ] - Mizoram" },
  { code: "NL", name: "Nagaland", value: "[NL] - Nagaland" },
  { code: "OR", name: "Odisha", value: "[OR] - Odisha" },
  { code: "PB", name: "Punjab", value: "[PB] - Punjab" },
  { code: "SK", name: "Sikkim", value: "[SK] - Sikkim" },
  { code: "TR", name: "Tripura", value: "[TR] - Tripura" },
  { code: "UK", name: "Uttarakhand", value: "[UK] - Uttarakhand" },
  { code: "AN", name: "Andaman and Nicobar Islands", value: "[AN] - Andaman and Nicobar Islands" },
  { code: "CH", name: "Chandigarh", value: "[CH] - Chandigarh" },
  { code: "DN", name: "Dadra and Nagar Haveli and Daman and Diu", value: "[DN] - Dadra and Nagar Haveli and Daman and Diu" },
  { code: "JK", name: "Jammu and Kashmir", value: "[JK] - Jammu and Kashmir" },
  { code: "LA", name: "Ladakh", value: "[LA] - Ladakh" },
  { code: "LD", name: "Lakshadweep", value: "[LD] - Lakshadweep" },
  { code: "PY", name: "Puducherry", value: "[PY] - Puducherry" },
];

const normalizeSupplyState = (input) => {
  if (!input) return "";
  const trimmed = input.toString().trim();
  const exact = SUPPLY_STATE_OPTIONS.find(
    (s) =>
      s.value.toLowerCase() === trimmed.toLowerCase() ||
      s.name.toLowerCase() === trimmed.toLowerCase() ||
      s.code.toLowerCase() === trimmed.toLowerCase()
  );
  if (exact) return exact.value;
  const partial = SUPPLY_STATE_OPTIONS.find(
    (s) =>
      trimmed.toLowerCase().includes(s.name.toLowerCase()) ||
      s.name.toLowerCase().includes(trimmed.toLowerCase())
  );
  if (partial) return partial.value;
  return trimmed;
};

// Helper to generate guaranteed non-repeating 10-digit sequential unique product code / SKU
export const getNextUniqueProductCode = () => {
  const STORAGE_KEY = "brynex_last_unique_code_seq";
  let lastCode = parseInt(localStorage.getItem(STORAGE_KEY), 10);
  if (isNaN(lastCode) || lastCode < 1000015000) {
    lastCode = 1000015982;
  }
  const nextCode = lastCode + 1;
  localStorage.setItem(STORAGE_KEY, nextCode.toString());
  return nextCode.toString();
};

const NewBillForm = ({ billId, isEditMode = false }) => {
  const { stores: backendStores } = useActiveStores();
  const isSidebarOpen = useSidebar();
  const navigate = useNavigate();
  const formContainerRef = useRef(null);
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";

  // Determine store-level vs admin/warehouse access
  const currentUser = (() => {
    try {
      const raw = localStorage.getItem("rootfinuser");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();
  const isAdminOrWarehouseUser = Boolean(
    isAdminOrSuperAdmin(currentUser) ||
      isWarehouseAdmin(currentUser) ||
      isWarehouseStore(currentUser?.locCode, backendStores)
  );
  const ownStoreName = !isAdminOrWarehouseUser
    ? (getUserStoreName(currentUser, backendStores) || currentUser?.storeName || currentUser?.locName || "Warehouse")
    : "Warehouse";

  // Live draft bill tracking (allows auto-adding items to a draft bill immediately on entry)
  const [activeBillId, setActiveBillId] = useState(billId || null);
  const activeBillIdRef = useRef(billId || null);
  const [billStatus, setBillStatus] = useState("draft");
  const billStatusRef = useRef("draft");
  const [draftSyncState, setDraftSyncState] = useState("idle"); // "idle" | "saving" | "saved" | "error"
  const [draftSyncInfo, setDraftSyncInfo] = useState({ count: 0, time: "", error: "" });
  const draftSaveInFlightRef = useRef(null);
  const draftSaveQueuedRowsRef = useRef(null);
  const draftDebounceTimerRef = useRef(null);
  const lastSyncedDraftSigRef = useRef("");
  const loadingBillRef = useRef(Boolean(isEditMode && billId));
  const manualSavingRef = useRef(false);

  const [vendorName, setVendorName] = useState("");
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [sourceOfSupply, setSourceOfSupply] = useState("");
  const [destinationOfSupply, setDestinationOfSupply] = useState("[KL] - Kerala");
  const [branch, setBranch] = useState(ownStoreName);
  const [saving, setSaving] = useState(false);
  const [loadingBill, setLoadingBill] = useState(false);
  const [billNumber, setBillNumber] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [billDate, setBillDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const billDateInputRef = useRef(null);
  const dueDateInputRef = useRef(null);
  const [warehouse, setWarehouse] = useState(ownStoreName);
  // Keep the selected warehouse spelled exactly like the backend store (e.g. "warehouse"),
  // and lock store-level users to their own store.
  useEffect(() => {
    if (!backendStores?.length) return;
    if (!isAdminOrWarehouseUser) {
      const myStore = findStore(currentUser?.locCode, backendStores) || findStore(ownStoreName, backendStores);
      const canonical = myStore?.locName || ownStoreName;
      if (canonical && warehouse !== canonical) {
        setWarehouse(canonical);
        setBranch(canonical);
      }
      return;
    }
    if (!warehouse) return;
    const store = findStore(warehouse, backendStores);
    if (store?.locName && store.locName !== warehouse) {
      setWarehouse(store.locName);
      setBranch((b) => (findStore(b, backendStores)?.locName === store.locName ? store.locName : b));
    }
  }, [backendStores, warehouse, isAdminOrWarehouseUser, ownStoreName]);
  const [discount, setDiscount] = useState({ value: "0", type: "%" });
  const [applyDiscountAfterTax, setApplyDiscountAfterTax] = useState(false);
  const [totalTaxAmount, setTotalTaxAmount] = useState("");
  const [tdsTcsType, setTdsTcsType] = useState(""); // "TDS" or "TCS"
  const [tdsTcsTax, setTdsTcsTax] = useState("");
  const [adjustment, setAdjustment] = useState("");
  const [printModalData, setPrintModalData] = useState(null);
  const [printLabelType, setPrintLabelType] = useState("barcode");
  const [printXOffset, setPrintXOffset] = useState(() => {
    const saved = localStorage.getItem("tag_print_x_offset");
    return saved !== null ? parseInt(saved, 10) : 35;
  }); // Default +35 dots (~4.4mm) right shift to avoid cutting left edge
  const [printYOffset, setPrintYOffset] = useState(() => {
    const saved = localStorage.getItem("tag_print_y_offset");
    return saved !== null ? parseInt(saved, 10) : 0;
  }); // Top/Bottom spacing offset

  const handleUpdateXOffset = (newVal) => {
    const clamped = Math.max(0, Math.min(150, newVal));
    setPrintXOffset(clamped);
    localStorage.setItem("tag_print_x_offset", clamped.toString());
  };

  const handleUpdateYOffset = (newVal) => {
    const clamped = Math.max(-50, Math.min(50, newVal));
    setPrintYOffset(clamped);
    localStorage.setItem("tag_print_y_offset", clamped.toString());
  };

  const [modalPreviewImg, setModalPreviewImg] = useState("");
  const [copiedZpl, setCopiedZpl] = useState(false);
  const [isPrintingDirect, setIsPrintingDirect] = useState(false);
  const [tagPrintToast, setTagPrintToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showTagToast = (message, type = "success") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setTagPrintToast({ message, type });
    if (type !== "loading") {
      toastTimerRef.current = setTimeout(() => {
        setTagPrintToast(null);
      }, 3000);
    }
  };
  const [showNewTaxModal, setShowNewTaxModal] = useState(false);
  const [newTax, setNewTax] = useState({
    name: "",
    rate: "",
    type: "",
  });
  const [taxOptions, setTaxOptions] = useState([
    { id: "gst0", name: "GST0", rate: 0, display: "GST0 [0%]" },
    { id: "gst5", name: "GST5", rate: 5, display: "GST5 [5%]" },
    { id: "gst12", name: "GST12", rate: 12, display: "GST12 [12%]" },
    { id: "gst18", name: "GST18", rate: 18, display: "GST18 [18%]" },
    { id: "gst28", name: "GST28", rate: 28, display: "GST28 [28%]" },
  ]);
  const [nonTaxableOptions] = useState([
    {
      id: "out-of-scope",
      name: "Out of Scope",
      description: "Supplies on which you don't charge any GST or include them in the returns.",
    },
    {
      id: "non-gst-supply",
      name: "Non-GST Supply",
      description: "Supplies which do not come under GST such as petroleum products and liquor.",
    },
  ]);
  const [tdsOptions] = useState([
    { id: "tds-commission", name: "Commission or Brokerage", rate: 5, display: "Commission or Brokerage [5%]" },
    { id: "tds-commission-reduced", name: "Commission or Brokerage (Reduced)", rate: 3.75, display: "Commission or Brokerage (Reduced) [3.75%]" },
    { id: "tds-dividend", name: "Dividend", rate: 10, display: "Dividend [10%]" },
    { id: "tds-dividend-reduced", name: "Dividend (Reduced)", rate: 7.5, display: "Dividend (Reduced) [7.5%]" },
    { id: "tds-other-interest", name: "Other Interest than securities", rate: 10, display: "Other Interest than securities [10%]" },
    { id: "tds-other-interest-reduced", name: "Other Interest than securities (Reduced)", rate: 7.5, display: "Other Interest than securities (Reduced) [7.5%]" },
    { id: "tds-contractors-others", name: "Payment of contractors for Others", rate: 2, display: "Payment of contractors for Others [2%]" },
    { id: "tds-contractors-others-reduced", name: "Payment of contractors for Others (Reduced)", rate: 1.5, display: "Payment of contractors for Others (Reduced) [1.5%]" },
    { id: "tds-contractors-huf", name: "Payment of contractors HUF/Indiv", rate: 1, display: "Payment of contractors HUF/Indiv [1%]" },
    { id: "tds-contractors-huf-reduced", name: "Payment of contractors HUF/Indiv (Reduced)", rate: 0.75, display: "Payment of contractors HUF/Indiv (Reduced) [0.75%]" },
    { id: "tds-professional-fees", name: "Professional Fees", rate: 10, display: "Professional Fees [10%]" },
    { id: "tds-professional-fees-reduced", name: "Professional Fees (Reduced)", rate: 7.5, display: "Professional Fees (Reduced) [7.5%]" },
    { id: "tds-rent", name: "Rent on land or furniture etc", rate: 10, display: "Rent on land or furniture etc [10%]" },
    { id: "tds-rent-reduced", name: "Rent on land or furniture etc (Reduced)", rate: 7.5, display: "Rent on land or furniture etc (Reduced) [7.5%]" },
    { id: "tds-technical-fees", name: "Technical Fees (2%)", rate: 2, display: "Technical Fees (2%) [2%]" },
  ]);
  const [tableRows, setTableRows] = useState([
    {
      id: 1,
      item: "",
      itemData: null,
      itemDescription: "",
      category: "BR code",
      sku: getNextUniqueProductCode(),
      itemCode: "",
      hsnCode: "",
      size: "",
      quantity: "1.00",
      stickerQuantity: "1",
      rate: "0.00",
      sellingPrice: "0.00",
      mrp: "0.00",
      percentage: "",
      tax: "",
      customer: "",
      amount: "0.00",
      baseAmount: "0.00",
      discountedAmount: "0.00",
      cgstAmount: "0.00",
      sgstAmount: "0.00",
      igstAmount: "0.00",
      lineTaxTotal: "0.00",
      lineTotal: "0.00",
      taxCode: "",
      taxPercent: 0,
      cgstPercent: 0,
      sgstPercent: 0,
      igstPercent: 0,
      isInterState: false,
      returnable: false,
    },
  ]);
  const [attachments, setAttachments] = useState([]);

  // Bulk Add Items states
  const [showBulkAddModal, setShowBulkAddModal] = useState(false);
  const [bulkScanInput, setBulkScanInput] = useState("");
  const [bulkScannedItems, setBulkScannedItems] = useState([]); // Array of {item, quantity, sku}
  const [bulkItems, setBulkItems] = useState([]); // All items for bulk add modal
  const [bulkItemsLoading, setBulkItemsLoading] = useState(false);
  const bulkScanInputRef = useRef(null);
  const bulkScanBufferRef = useRef("");
  const bulkScanTimeoutRef = useRef(null);

  // Add Item to Group Modal state
  const [showAddToGroupModal, setShowAddToGroupModal] = useState(false);
  const [activeGroupRow, setActiveGroupRow] = useState(null);
  const [groupOption, setGroupOption] = useState("existing"); // "existing" | "new"
  const [existingGroups, setExistingGroups] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupUnit, setNewGroupUnit] = useState("PCS");
  const [groupModalItemName, setGroupModalItemName] = useState("");
  const [savingGroup, setSavingGroup] = useState(false);

  // Group Item (Batch Add) Modal state
  const [showGroupItemModal, setShowGroupItemModal] = useState(false);
  const [groupModalBatchOption, setGroupModalBatchOption] = useState("existing"); // "existing" | "new"
  const [groupModalBatchGroupId, setGroupModalBatchGroupId] = useState("");
  const [groupModalBatchNewName, setGroupModalBatchNewName] = useState("");
  const [groupModalBatchUnit, setGroupModalBatchUnit] = useState("PCS");
  const [groupModalBatchItemName, setGroupModalBatchItemName] = useState("");
  const [groupModalBatchHsn, setGroupModalBatchHsn] = useState("");
  const [groupModalBatchQuantity, setGroupModalBatchQuantity] = useState("10");
  const [groupModalBatchTax, setGroupModalBatchTax] = useState("");
  const [groupModalBatchCost, setGroupModalBatchCost] = useState("0.00");
  const [groupModalBatchSelling, setGroupModalBatchSelling] = useState("0.00");
  const [groupModalBatchSize, setGroupModalBatchSize] = useState("");
  const [groupModalBatchSkuPrefix, setGroupModalBatchSkuPrefix] = useState("");

  // Calculate GST for a single line item (Inclusive GST)
  const calculateGSTLineItem = (row, discountConfig, allTaxOptions, totalBaseAmount = 0) => {
    const quantity = parseFloat(row.quantity) || 0;
    const rate = parseFloat(row.rate) || 0;
    const totalAmount = quantity * rate;
    const roundedTotalAmount = parseFloat(totalAmount.toFixed(2));

    const extractTaxRate = (taxRateValue) => {
      if (!taxRateValue) return null;
      const taxRateStr = String(taxRateValue);
      const bracketMatch = taxRateStr.match(/\[(\d+(?:\.\d+)?)%?\]/);
      if (bracketMatch) {
        return parseFloat(bracketMatch[1]);
      }
      const numberMatch = taxRateStr.replace(/[^\d.]/g, '');
      const taxRate = parseFloat(numberMatch);
      return isNaN(taxRate) ? null : taxRate;
    };

    const selectedTax = allTaxOptions.find(t => t.id === row.tax);
    
    let taxPercent = 0;
    let cgstPercent = 0;
    let sgstPercent = 0;
    let igstPercent = 0;
    let isInterState = false;
    let taxCode = "";

    // ✅ PRIORITY: Manual tax selection overrides item's default tax
    // Only use item's default tax if user hasn't manually selected a tax
    if (selectedTax && selectedTax.rate !== undefined && selectedTax.rate > 0) {
      // User manually selected a tax - use it
      taxPercent = selectedTax.rate;
      taxCode = selectedTax.id;
      isInterState = false;
    } else if (row.tax) {
      // User selected a tax but it's not in allTaxOptions - try to extract from item data
      const itemData = row.itemData;
      let itemTaxRate = null;
      let itemIsInterState = false;

      if (itemData) {
        if (itemData.taxRateIntra) {
          itemTaxRate = extractTaxRate(itemData.taxRateIntra);
          itemIsInterState = false;
        } else if (itemData.taxRateInter) {
          itemTaxRate = extractTaxRate(itemData.taxRateInter);
          itemIsInterState = true;
        }
      }

      if (itemTaxRate !== null) {
        taxPercent = itemTaxRate;
        isInterState = itemIsInterState;
        taxCode = itemData.taxRateIntra || itemData.taxRateInter || row.tax || "";
      }
    }
    // If no tax selected (row.tax is empty/null), taxPercent remains 0 and no GST is calculated

    if (taxPercent > 0) {
      if (isInterState) {
        igstPercent = taxPercent;
      } else {
        cgstPercent = taxPercent / 2;
        sgstPercent = taxPercent / 2;
      }
    }

    // INCLUSIVE GST LOGIC:
    // The Cost Price already includes tax, so base amount is extracted from totalAmount
    let baseAmount = roundedTotalAmount;
    let lineTaxTotal = 0;

    if (taxPercent > 0) {
      // Base amount = Total / (1 + taxPercent / 100)
      baseAmount = parseFloat((roundedTotalAmount / (1 + taxPercent / 100)).toFixed(2));
      // Tax is the difference between total inclusive amount and base amount
      lineTaxTotal = parseFloat((roundedTotalAmount - baseAmount).toFixed(2));
    }

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (taxPercent > 0) {
      if (isInterState && igstPercent > 0) {
        igstAmount = lineTaxTotal;
      } else if (!isInterState && (cgstPercent > 0 || sgstPercent > 0)) {
        cgstAmount = parseFloat((lineTaxTotal / 2).toFixed(2));
        sgstAmount = parseFloat((lineTaxTotal - cgstAmount).toFixed(2));
      }
    }

    let discountedAmount = roundedTotalAmount;
    const rawDiscountVal = parseFloat(discountConfig.value);
    const discountVal = isNaN(rawDiscountVal) ? 0 : Math.abs(rawDiscountVal);

    if (!discountConfig.applyAfterTax && discountVal > 0) {
      if (discountConfig.type === "%") {
        discountedAmount = roundedTotalAmount - (roundedTotalAmount * discountVal / 100);
      } else {
        const lineDiscount = totalBaseAmount > 0 ? (roundedTotalAmount / totalBaseAmount) * discountVal : 0;
        discountedAmount = Math.max(0, roundedTotalAmount - lineDiscount);
      }
      discountedAmount = parseFloat(discountedAmount.toFixed(2));
    }

    // For inclusive GST, line total is the inclusive amount (after discount if any)
    const lineTotal = discountedAmount;

    return {
      baseAmount: baseAmount.toFixed(2),
      discountedAmount: discountedAmount.toFixed(2),
      cgstAmount: cgstAmount.toFixed(2),
      sgstAmount: sgstAmount.toFixed(2),
      igstAmount: igstAmount.toFixed(2),
      lineTaxTotal: lineTaxTotal.toFixed(2),
      lineTotal: lineTotal.toFixed(2),
      taxCode,
      taxPercent,
      cgstPercent,
      sgstPercent,
      igstPercent,
      isInterState,
    };
  };

  const handleUpdateRow = (rowId, field, value) => {
    setTableRows(
      tableRows.map((row) => {
        if (row.id === rowId) {
          const updated = { ...row, [field]: value };
          
          if (field === "item" && typeof value === 'object' && value !== null) {
            updated.itemData = value;
            updated.item = value.itemName || value._id || "";
            
            // Set SKU directly from selected item's SKU
            const selectedSku = value.sku || value.itemSku || "";
            if (selectedSku) {
              updated.sku = selectedSku;
            } else if (!updated.sku || !/^\d{10}$/.test(String(updated.sku).trim())) {
              updated.sku = getNextUniqueProductCode();
            }

            // Set itemCode from selected item's itemCode or designNo
            updated.itemCode = value.itemCode || value.designNo || "";

            if (value.hsnCode) {
              updated.hsnCode = value.hsnCode;
            }

            if (value.costPrice !== undefined && value.costPrice !== null && (!updated.rate || updated.rate === "0.00" || updated.rate === "0")) {
              updated.rate = value.costPrice.toString();
            } else if (value.purchasePrice !== undefined && value.purchasePrice !== null && (!updated.rate || updated.rate === "0.00" || updated.rate === "0")) {
              updated.rate = value.purchasePrice.toString();
            }

            if (value.sellingPrice !== undefined && value.sellingPrice !== null && (!updated.sellingPrice || updated.sellingPrice === "0.00" || updated.sellingPrice === "0")) {
              updated.sellingPrice = value.sellingPrice.toString();
            }

            if (value.mrp !== undefined && value.mrp !== null && (!updated.mrp || updated.mrp === "0.00" || updated.mrp === "0")) {
              updated.mrp = value.mrp.toString();
            } else if (value.sellingPrice !== undefined && value.sellingPrice !== null && (!updated.mrp || updated.mrp === "0.00" || updated.mrp === "0")) {
              updated.mrp = value.sellingPrice.toString();
            }
            
            if (value.returnable !== undefined && value.returnable !== null) {
              updated.returnable = Boolean(value.returnable);
            } else if (value.isReturnable !== undefined && value.isReturnable !== null) {
              updated.returnable = Boolean(value.isReturnable);
            }

            if (value.size && !updated.size) {
              updated.size = value.size;
            }
            
            // Handle size for group items (stored in attributeCombination)
            if (!updated.size && value.attributeCombination && Array.isArray(value.attributeCombination)) {
              // For group items, try to find size in attributeCombination
              // Look for common size patterns
              const sizeValue = value.attributeCombination.find(attr => {
                if (!attr) return false;
                const attrStr = String(attr).trim();
                
                // Check for numeric sizes (shoe sizes, clothing sizes)
                if (/^\d+(\.\d+)?$/.test(attrStr)) {
                  const num = parseFloat(attrStr);
                  // Shoe sizes (6-15) or clothing sizes (28-50)
                  if ((num >= 6 && num <= 15) || (num >= 28 && num <= 50)) {
                    return true;
                  }
                }
                
                // Check for standard clothing sizes
                if (/^(xs|s|m|l|xl|xxl|xxxl)$/i.test(attrStr)) {
                  return true;
                }
                
                // Check for size with units (like "8 UK", "M Size", etc.)
                if (/\b(size|sz|uk|us|eu)\b/i.test(attrStr)) {
                  return true;
                }
                
                return false;
              });
              
              if (sizeValue) {
                updated.size = String(sizeValue);
              }
            }
            
            // Do not automatically fetch or set tax when item is added
            // User must manually select tax if needed
            // This prevents double GST calculation for inclusive prices
          }

          // Dynamic calculation: Selling Price = Cost Price + (Cost Price * Percentage / 100)
          if (field === "percentage") {
            const costPrice = parseFloat(updated.rate) || 0;
            const pctVal = parseFloat(String(value).replace("%", "").trim());
            if (!isNaN(pctVal) && costPrice > 0) {
              const calculatedSellingPrice = parseFloat((costPrice + (costPrice * pctVal) / 100).toFixed(2));
              updated.sellingPrice = isNaN(calculatedSellingPrice) ? "0.00" : calculatedSellingPrice.toFixed(2);
              if (!updated.mrp || updated.mrp === "0.00" || updated.mrp === "0" || updated.mrp === "") {
                updated.mrp = updated.sellingPrice;
              }
            }
          }

          if (field === "rate") {
            if (updated.percentage !== undefined && updated.percentage !== null && String(updated.percentage).trim() !== "") {
              const pctVal = parseFloat(String(updated.percentage).replace("%", "").trim());
              const costPrice = parseFloat(value) || 0;
              if (!isNaN(pctVal) && costPrice > 0) {
                const calculatedSellingPrice = parseFloat((costPrice + (costPrice * pctVal) / 100).toFixed(2));
                updated.sellingPrice = isNaN(calculatedSellingPrice) ? "0.00" : calculatedSellingPrice.toFixed(2);
                if (!updated.mrp || updated.mrp === "0.00" || updated.mrp === "0" || updated.mrp === "") {
                  updated.mrp = updated.sellingPrice;
                }
              }
            }
          }
          
          // If tax is manually changed (not when item is selected), prioritize the manually selected tax
          // Clear itemData tax preference so that manually selected tax is used instead
          if (field === "tax" && updated.itemData) {
            // When user manually changes tax, ignore item's default tax and use the manually selected one
            // Create a copy of itemData without tax info to force using selected tax
            updated.itemData = {
              ...updated.itemData,
              taxRateIntra: null,
              taxRateInter: null,
              taxPreference: null
            };
          }
          
          const allTaxOptions = [...taxOptions, ...nonTaxableOptions];
          const discountConfig = {
            value: discount.value,
            type: discount.type,
            applyAfterTax: applyDiscountAfterTax,
          };
          const totalBase = tableRows.reduce((sum, r) => {
            const rowItem = r.id === rowId ? updated : r;
            return sum + ((parseFloat(rowItem.quantity) || 0) * (parseFloat(rowItem.rate) || 0));
          }, 0);
          const gstCalculation = calculateGSTLineItem(updated, discountConfig, allTaxOptions, totalBase);
          
          updated.baseAmount = gstCalculation.baseAmount;
          updated.discountedAmount = gstCalculation.discountedAmount;
          updated.cgstAmount = gstCalculation.cgstAmount;
          updated.sgstAmount = gstCalculation.sgstAmount;
          updated.igstAmount = gstCalculation.igstAmount;
          updated.lineTaxTotal = gstCalculation.lineTaxTotal;
          updated.lineTotal = gstCalculation.lineTotal;
          updated.taxCode = gstCalculation.taxCode;
          updated.taxPercent = gstCalculation.taxPercent;
          updated.cgstPercent = gstCalculation.cgstPercent;
          updated.sgstPercent = gstCalculation.sgstPercent;
          updated.igstPercent = gstCalculation.igstPercent;
          updated.isInterState = gstCalculation.isInterState;
          updated.amount = gstCalculation.baseAmount;
          
          return updated;
        }
        return row;
      })
    );
  };

  useEffect(() => {
    if (tableRows.length === 0) return;
    
    const allTaxOptions = [...taxOptions, ...nonTaxableOptions];
    const discountConfig = {
      value: discount.value,
      type: discount.type,
      applyAfterTax: applyDiscountAfterTax,
    };

    const totalBase = tableRows.reduce((sum, r) => {
      return sum + ((parseFloat(r.quantity) || 0) * (parseFloat(r.rate) || 0));
    }, 0);

    setTableRows(prevRows => 
      prevRows.map(row => {
        const gstCalculation = calculateGSTLineItem(row, discountConfig, allTaxOptions, totalBase);
        return {
          ...row,
          ...gstCalculation,
          amount: gstCalculation.baseAmount,
        };
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discount.value, discount.type, applyDiscountAfterTax]);

  // Auto-sanitize existing rows on mount so any non-10-digit SKU is replaced with a genuine unique 10-digit SKU
  useEffect(() => {
    let needsUpdate = false;
    const sanitized = tableRows.map((r) => {
      const isTenDigit = r.sku && /^\d{10}$/.test(String(r.sku).trim()) && r.sku !== r.itemCode;
      if (!isTenDigit) {
        needsUpdate = true;
        return {
          ...r,
          sku: getNextUniqueProductCode(),
          itemCode: r.itemCode || r.itemData?.itemCode || r.itemData?.sku || r.sku || "",
        };
      }
      return r;
    });

    if (needsUpdate) {
      setTableRows(sanitized);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // Parse Sticker Quantity cleanly (defaults to 1 when blank; allows 0 for no stickers)
  const getStickerQty = (row) => {
    const raw = row?.stickerQuantity;
    if (raw === undefined || raw === null || String(raw).trim() === "") {
      return 1;
    }
    const parsed = Math.round(parseFloat(raw));
    return isNaN(parsed) ? 1 : Math.max(0, parsed);
  };

  // Split into individual unique piece SKUs only when every unit gets its own sticker
  // (e.g., 5 units with 5 stickers). If 10 units come in 1 packet (stickerQuantity = 1),
  // keep 1 SKU holding all 10 units so scanning that 1 sticker deducts from stock=10.
  const shouldSplitRowByPiece = (row) => {
    const itemQty = Math.max(1, Math.round(parseFloat(row?.quantity) || 1));
    const stickerQty = getStickerQty(row);
    return itemQty > 1 && stickerQty === itemQty;
  };

  // Get sequential unique piece codes for rows that split 1-per-piece, or single SKU otherwise
  const getPieceCodesForRow = (row) => {
    const baseCodeStr = String(row.sku || row.itemData?.sku || "").trim();
    const resolvedBase = baseCodeStr || getNextUniqueProductCode();
    if (!shouldSplitRowByPiece(row)) {
      return [resolvedBase];
    }
    const qty = Math.max(1, Math.round(parseFloat(row.quantity) || 1));
    const codes = [];
    const isNumericBase = /^\d+$/.test(resolvedBase);

    if (isNumericBase) {
      const baseNum = parseInt(resolvedBase, 10);
      for (let i = 0; i < qty; i++) {
        codes.push(String(baseNum + i));
      }
    } else {
      for (let i = 0; i < qty; i++) {
        codes.push(getNextUniqueProductCode());
      }
    }
    return codes;
  };

  // Get the exact list of sticker barcode/QR values to print, strictly driven by stickerQuantity
  const getStickerCodesForRow = (row) => {
    const stickerQty = getStickerQty(row);
    if (stickerQty <= 0) return [];
    if (shouldSplitRowByPiece(row)) {
      return getPieceCodesForRow(row);
    }
    const baseCodeStr = String(row.sku || row.itemData?.sku || "").trim() || getNextUniqueProductCode();
    return Array.from({ length: stickerQty }, () => baseCodeStr);
  };

  // 1-Click Split: converts a row with Qty > 1 into N individual rows of Qty 1 each, with sequential unique codes
  const handleSplitRow = (rowId) => {
    const rowToSplit = tableRows.find((r) => r.id === rowId);
    if (!rowToSplit) return;
    const qty = Math.max(1, Math.round(parseFloat(rowToSplit.quantity) || 1));
    if (qty <= 1) return;

    const baseCodeStr = String(rowToSplit.sku || rowToSplit.itemData?.sku || "").trim();
    const pieceCodes = [];
    if (/^\d+$/.test(baseCodeStr)) {
      const baseNum = parseInt(baseCodeStr, 10);
      for (let i = 0; i < qty; i++) pieceCodes.push(String(baseNum + i));
    } else {
      for (let i = 0; i < qty; i++) pieceCodes.push(getNextUniqueProductCode());
    }
    const allTaxOptions = [...taxOptions, ...nonTaxableOptions];
    const discountConfig = {
      value: discount.value,
      type: discount.type,
      applyAfterTax: applyDiscountAfterTax,
    };

    const newSplitRows = pieceCodes.map((code, idx) => {
      const baseRow = {
        ...rowToSplit,
        id: idx === 0 ? rowToSplit.id : Date.now() + idx + Math.floor(Math.random() * 10000),
        quantity: "1.00",
        stickerQuantity: "1",
        sku: code,
      };
      const gstCalc = calculateGSTLineItem(
        baseRow,
        discountConfig,
        allTaxOptions,
        parseFloat(baseRow.rate) || 0
      );
      return {
        ...baseRow,
        ...gstCalc,
        amount: gstCalc.baseAmount,
      };
    });

    const rowIndex = tableRows.findIndex((r) => r.id === rowId);
    const updatedRows = [...tableRows];
    updatedRows.splice(rowIndex, 1, ...newSplitRows);
    setTableRows(updatedRows);
    flushDraftAutoSave(updatedRows);
  };

  const handleAddNewRow = (autoFocusNewRow = false) => {
    const newRowId = Date.now();
    const newRow = {
      id: newRowId,
      item: "",
      itemData: null,
      itemDescription: "",
      category: "BR code",
      sku: getNextUniqueProductCode(),
      itemCode: "",
      hsnCode: "",
      size: "",
      quantity: "1.00",
      stickerQuantity: "1",
      rate: "0.00",
      sellingPrice: "0.00",
      mrp: "0.00",
      percentage: "",
      tax: "",
      customer: "",
      amount: "0.00",
      baseAmount: "0.00",
      discountedAmount: "0.00",
      cgstAmount: "0.00",
      sgstAmount: "0.00",
      igstAmount: "0.00",
      lineTaxTotal: "0.00",
      lineTotal: "0.00",
      taxCode: "",
      taxPercent: 0,
      cgstPercent: 0,
      sgstPercent: 0,
      igstPercent: 0,
      isInterState: false,
      returnable: false,
    };
    setTableRows((prev) => [...prev, newRow]);
    if (autoFocusNewRow) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const nextInput = formContainerRef.current?.querySelector(`[data-bill-row-first="${newRowId}"]`);
          if (nextInput) focusAndSelectField(nextInput);
        });
      });
    }
    return newRowId;
  };

  const handleDeleteRow = (rowId) => {
    if (tableRows.length > 1) {
      // If there are multiple rows, just remove the selected row
      const nextRows = tableRows.filter((row) => row.id !== rowId);
      setTableRows(nextRows);
      flushDraftAutoSave(nextRows);
    } else {
      // If it's the last row, replace it with a blank row instead of deleting
      const newRow = {
        id: Date.now(),
        item: "",
        itemData: null,
        itemDescription: "",
        category: "BR code",
        sku: getNextUniqueProductCode(),
        itemCode: "",
        hsnCode: "",
        size: "",
        quantity: "1.00",
        stickerQuantity: "1",
        rate: "0.00",
        sellingPrice: "0.00",
        mrp: "0.00",
        percentage: "",
        tax: "",
        customer: "",
        amount: "0.00",
        baseAmount: "0.00",
        discountedAmount: "0.00",
        cgstAmount: "0.00",
        sgstAmount: "0.00",
        igstAmount: "0.00",
        lineTaxTotal: "0.00",
        lineTotal: "0.00",
        taxCode: "",
        taxPercent: 0,
        cgstPercent: 0,
        sgstPercent: 0,
        igstPercent: 0,
        isInterState: false,
        returnable: false,
      };
      setTableRows([newRow]);
      if (activeBillIdRef.current) {
        flushDraftAutoSave([newRow]);
      }
    }
  };

  // Bulk Add Items functions
  const fetchBulkItems = async () => {
    setBulkItemsLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/shoe-sales/items?page=1&limit=10000`);
      let itemsList = [];
      if (response.ok) {
        const data = await response.json();
        itemsList = Array.isArray(data) ? data : (data.items || data.data || []);
      }
      
      // Filter active items
      const activeItems = itemsList.filter((i) => i?.isActive !== false && String(i?.isActive).toLowerCase() !== "false");
      setBulkItems(activeItems);
    } catch (error) {
      console.error("Error fetching bulk items:", error);
      setBulkItems([]);
    } finally {
      setBulkItemsLoading(false);
    }
  };

  const handleBulkAddClose = () => {
    setShowBulkAddModal(false);
    setBulkScannedItems([]);
    setBulkScanInput("");
    bulkScanBufferRef.current = "";
  };

  // The box works for both a barcode scanner (types fast, then Enter) and the keyboard.
  // Typing filters the list; Enter adds the item whose SKU/name matches what was typed.
  const handleBulkScanKeyDown = async (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const scannedCode = (e.currentTarget.value || "").trim();
    if (!scannedCode) return;
    const added = await processBulkScan(scannedCode);
    if (added) {
      bulkScanBufferRef.current = "";
      setBulkScanInput("");
    }
  };

  const addBulkItem = (foundItem) => {
    setBulkScannedItems((prev) => {
      const existingIndex = prev.findIndex((i) => i.item._id === foundItem._id);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = { ...updated[existingIndex], quantity: updated[existingIndex].quantity + 1 };
        return updated;
      }
      return [...prev, { item: foundItem, quantity: 1, sku: foundItem.sku || "" }];
    });
  };

  // A purchase bill brings stock IN, so items are never limited by their current stock
  // (the old check, copied from sales, blocked buying new or out-of-stock items).
  const processBulkScan = async (scannedCode) => {
    if (bulkItemsLoading) {
      alert("Items are still loading. Please wait.");
      return false;
    }
    const code = (scannedCode || "").toString().trim().toLowerCase();
    if (!code) return false;
    const foundItem =
      bulkItems.find((item) => (item.sku || "").toString().toLowerCase() === code) ||
      bulkItems.find((item) => (item.itemName || "").toString().toLowerCase() === code) ||
      (() => {
        const partial = bulkItems.filter((item) =>
          (item.itemName || "").toLowerCase().includes(code) || (item.sku || "").toString().toLowerCase().includes(code)
        );
        return partial.length === 1 ? partial[0] : null;
      })();
    if (!foundItem) {
      alert(`No single item matches "${scannedCode}". Pick it from the list instead.`);
      return false;
    }
    addBulkItem(foundItem);
    return true;
  };

  const handleBulkAddItems = () => {
    if (bulkScannedItems.length === 0) {
      alert("Please scan at least one item");
      return;
    }
    
    // Remove blank row if exists
    const filtered = tableRows.filter(row => row.item && row.item.trim() !== "");
    
    // Add scanned items to table
    const baseId = Date.now();
    const newRows = bulkScannedItems.map((scanned, idx) => {
      const newId = baseId + idx;
      return {
        id: newId,
        item: scanned.item.itemName,
        itemData: scanned.item,
        itemDescription: "",
        category: "BR code",
        // Same as picking the item in a row: use the item's own SKU, else a new code
        sku: scanned.item.sku || scanned.item.itemSku || getNextUniqueProductCode(),
        itemCode: scanned.item.itemCode || scanned.item.designNo || "",
        hsnCode: scanned.item.hsnCode || "",
        size: scanned.item.size || "",
        quantity: scanned.quantity.toString(),
        stickerQuantity: "1",
        rate: (scanned.item.costPrice || "0.00").toString(),
        sellingPrice: (scanned.item.sellingPrice || "0.00").toString(),
        mrp: (scanned.item.mrp || scanned.item.sellingPrice || scanned.item.costPrice || "0.00").toString(),
        percentage: "",
        tax: "",
        customer: "",
        amount: (scanned.quantity * (scanned.item.costPrice || 0)).toFixed(2),
        baseAmount: (scanned.quantity * (scanned.item.costPrice || 0)).toFixed(2),
        discountedAmount: (scanned.quantity * (scanned.item.costPrice || 0)).toFixed(2),
        cgstAmount: "0.00",
        sgstAmount: "0.00",
        igstAmount: "0.00",
        lineTaxTotal: "0.00",
        lineTotal: (scanned.quantity * (scanned.item.costPrice || 0)).toFixed(2),
        taxCode: "",
        taxPercent: 0,
        cgstPercent: 0,
        sgstPercent: 0,
        igstPercent: 0,
        isInterState: false,
        returnable: scanned.item?.returnable !== undefined ? Boolean(scanned.item.returnable) : false,
      };
    });
    
    const nextRows = [...filtered, ...newRows];
    setTableRows(nextRows);
    flushDraftAutoSave(nextRows);
    handleBulkAddClose();
  };

  const handleSaveNewTax = () => {
    if (!newTax.name || !newTax.rate) {
      alert("Please fill in Tax Name and Rate");
      return;
    }
    const taxOption = {
      id: `gst${newTax.rate}`,
      name: newTax.name,
      rate: parseFloat(newTax.rate),
      display: `${newTax.name} [${newTax.rate}%]`,
    };
    setTaxOptions([...taxOptions, taxOption]);
    setNewTax({ name: "", rate: "", type: "" });
    setShowNewTaxModal(false);
  };

  // Add Item to Group Handlers
  const fetchExistingGroups = async () => {
    setLoadingGroups(true);
    try {
      const userStr = localStorage.getItem("rootfinuser");
      const user = userStr ? JSON.parse(userStr) : null;
      const queryParams = new URLSearchParams({
        page: "1",
        limit: "1000",
        isAdmin: "true",
        all: "true",
        includeEmpty: "true",
      });
      if (user?.email) queryParams.append("userId", user.email);
      if (user?.power) queryParams.append("userPower", user.power);
      if (user?.locCode) queryParams.append("locCode", user.locCode);

      const response = await fetch(`${API_URL}/api/shoe-sales/item-groups?${queryParams.toString()}`);
      if (response.ok) {
        const data = await response.json();
        const groupsList = Array.isArray(data) ? data : (data.groups || data.itemGroups || data.items || data.data || []);
        console.log("Fetched existing item groups count:", groupsList.length);
        setExistingGroups(groupsList);
        if (groupsList.length > 0) {
          setSelectedGroupId((prev) => {
            const exists = groupsList.some((g) => (g._id || g.id) === prev);
            return exists ? prev : (groupsList[0]._id || groupsList[0].id);
          });
        }
      }
    } catch (err) {
      console.error("Error fetching item groups:", err);
      setExistingGroups([]);
    } finally {
      setLoadingGroups(false);
    }
  };

  const handleOpenAddToGroup = (row) => {
    const itemName = row.item || row.itemData?.itemName || "";
    setActiveGroupRow(row);
    setGroupModalItemName(itemName);
    setNewGroupName(itemName ? `${itemName} Group` : "");
    setGroupOption("existing");
    setShowAddToGroupModal(true);
    fetchExistingGroups();
  };

  const handleCreateGroupOnly = async () => {
    if (!newGroupName.trim()) {
      alert("Please enter a new item group name.");
      return;
    }

    setSavingGroup(true);
    try {
      const userStr = localStorage.getItem("rootfinuser");
      const user = userStr ? JSON.parse(userStr) : null;
      const targetWarehouse = warehouse || user?.warehouse || "Warehouse";

      const createRes = await fetch(`${API_URL}/api/shoe-sales/item-groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newGroupName.trim(),
          unit: newGroupUnit || "PCS",
          itemType: "goods",
          userWarehouse: targetWarehouse,
          items: [],
        }),
      });

      if (!createRes.ok) {
        const err = await createRes.json().catch(() => ({}));
        throw new Error(err.message || "Failed to create item group");
      }

      const createdGroup = await createRes.json();
      const createdGroupId = createdGroup._id || createdGroup.id;
      const groupName = createdGroup.name || newGroupName.trim();

      const newGroupObj = {
        _id: createdGroupId,
        id: createdGroupId,
        groupId: createdGroup.groupId || "",
        name: groupName,
        items: 0,
        unit: newGroupUnit || "PCS",
        ...createdGroup,
      };

      setExistingGroups((prev) => [
        newGroupObj,
        ...prev.filter((g) => (g._id || g.id) !== createdGroupId),
      ]);
      setSelectedGroupId(createdGroupId);
      setGroupOption("existing");
      setNewGroupName("");
      fetchExistingGroups();
    } catch (err) {
      console.error("Error creating item group:", err);
      alert(err.message || "Failed to create item group");
    } finally {
      setSavingGroup(false);
    }
  };

  const handleConfirmAddToGroup = async () => {
    if (!activeGroupRow) return;
    const finalItemName = (groupModalItemName || activeGroupRow.item || activeGroupRow.itemData?.itemName || "").trim();
    if (!finalItemName) {
      alert("Please provide an item name first.");
      return;
    }

    if (groupOption === "new") {
      if (!newGroupName.trim()) {
        alert("Please enter a new item group name.");
        return;
      }

      setSavingGroup(true);
      try {
        const userStr = localStorage.getItem("rootfinuser");
        const user = userStr ? JSON.parse(userStr) : null;
        const targetWarehouse = warehouse || user?.warehouse || "Warehouse";

        const createRes = await fetch(`${API_URL}/api/shoe-sales/item-groups`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: newGroupName.trim(),
            unit: newGroupUnit || "PCS",
            itemType: "goods",
            userWarehouse: targetWarehouse,
            items: [],
          }),
        });

        if (!createRes.ok) {
          const err = await createRes.json().catch(() => ({}));
          throw new Error(err.message || "Failed to create item group");
        }

        const createdGroup = await createRes.json();
        const createdGroupId = createdGroup._id || createdGroup.id;
        const groupName = createdGroup.name || newGroupName.trim();

        // Immediately update existingGroups state so it shows right away in the Existing Groups list
        const newGroupObj = {
          _id: createdGroupId,
          id: createdGroupId,
          groupId: createdGroup.groupId || "",
          name: groupName,
          items: 0,
          unit: newGroupUnit || "PCS",
          ...createdGroup,
        };

        setExistingGroups((prev) => [
          newGroupObj,
          ...prev.filter((g) => (g._id || g.id) !== createdGroupId),
        ]);
        setSelectedGroupId(createdGroupId);

        setTableRows((prev) =>
          prev.map((r) => {
            if (r.id === activeGroupRow.id) {
              return {
                ...r,
                item: finalItemName,
                groupName: groupName,
                itemGroupId: createdGroupId,
                pendingGroup: {
                  option: "existing",
                  groupId: createdGroupId,
                  groupName: groupName,
                  unit: newGroupUnit || "PCS",
                },
              };
            }
            return r;
          })
        );

        fetchExistingGroups();
        setShowAddToGroupModal(false);
        setActiveGroupRow(null);
        setNewGroupName("");
      } catch (err) {
        console.error("Error creating item group:", err);
        alert(err.message || "Failed to create item group");
      } finally {
        setSavingGroup(false);
      }
    } else {
      if (!selectedGroupId) {
        alert("Please select an item group from the list.");
        return;
      }

      const selectedGroup = existingGroups.find((g) => (g._id || g.id) === selectedGroupId);
      const groupName = selectedGroup?.name || "Existing Group";

      setTableRows((prev) =>
        prev.map((r) => {
          if (r.id === activeGroupRow.id) {
            return {
              ...r,
              item: finalItemName,
              itemGroupId: selectedGroupId,
              groupName: groupName,
              pendingGroup: {
                option: "existing",
                groupId: selectedGroupId,
                groupName: groupName,
                unit: selectedGroup?.unit || "PCS",
              },
            };
          }
          return r;
        })
      );

      setShowAddToGroupModal(false);
      setActiveGroupRow(null);
    }
  };

  const handleOpenGroupItemModal = (targetRow = null) => {
    setGroupModalBatchOption("existing");
    setGroupModalBatchGroupId("");
    setGroupModalBatchNewName("");
    setGroupModalBatchUnit("PCS");
    setGroupModalBatchItemName(targetRow?.item || targetRow?.itemData?.itemName || "");
    setGroupModalBatchHsn(targetRow?.hsnCode || targetRow?.itemData?.hsnCode || "");
    setGroupModalBatchQuantity("10");
    setGroupModalBatchTax(targetRow?.tax || "");
    setGroupModalBatchCost(targetRow?.rate || "0.00");
    setGroupModalBatchSelling(targetRow?.sellingPrice || "0.00");
    setGroupModalBatchSize(targetRow?.size || "");
    setGroupModalBatchSkuPrefix("");
    setShowGroupItemModal(true);
    fetchExistingGroups();
  };

  const handleConfirmGroupItemModal = () => {
    let groupName = "";
    let groupId = null;
    const isNew = groupModalBatchOption === "new";

    if (isNew) {
      if (!groupModalBatchNewName.trim()) {
        alert("Please enter a new group name");
        return;
      }
      groupName = groupModalBatchNewName.trim();
    } else {
      if (!groupModalBatchGroupId) {
        alert("Please select an item group from the list");
        return;
      }
      const selectedGroup = existingGroups.find(
        (g) => (g._id || g.id) === groupModalBatchGroupId
      );
      groupName = selectedGroup?.name || "Group";
      groupId = groupModalBatchGroupId;
    }

    const count = parseInt(groupModalBatchQuantity, 10);
    if (isNaN(count) || count <= 0) {
      alert("Please enter a valid quantity (minimum 1)");
      return;
    }

    const finalItemName = (groupModalBatchItemName.trim() || groupName);
    const allTaxOptions = [...taxOptions, ...nonTaxableOptions];
    const discountConfig = {
      value: discount.value,
      type: discount.type,
      applyAfterTax: applyDiscountAfterTax,
    };

    const costNum = parseFloat(groupModalBatchCost) || 0;
    const sellingNum = parseFloat(groupModalBatchSelling) || 0;
    const baseSku = groupModalBatchSkuPrefix.trim() || `SKU-${Math.floor(1000 + Math.random() * 9000)}`;

    const generatedRows = [];
    const startingTimestamp = Date.now();

    for (let i = 0; i < count; i++) {
      const rowId = startingTimestamp + i;
      const rowSku = `${baseSku}-${i + 1}`;

      const baseRow = {
        id: rowId,
        item: finalItemName,
        itemData: {
          _id: null,
          itemName: finalItemName,
          sku: rowSku,
          hsnCode: groupModalBatchHsn.trim(),
          costPrice: costNum,
          sellingPrice: sellingNum,
          mrp: sellingNum,
          itemGroupId: groupId,
          groupName: groupName,
        },
        itemDescription: "",
        category: "BR code",
        sku: getNextUniqueProductCode(),
        itemCode: rowSku,
        hsnCode: groupModalBatchHsn.trim(),
        size: groupModalBatchSize.trim(),
        quantity: "1.00",
        stickerQuantity: "1",
        rate: costNum.toFixed(2),
        sellingPrice: sellingNum.toFixed(2),
        mrp: sellingNum.toFixed(2),
        percentage: "",
        tax: groupModalBatchTax,
        customer: "",
        amount: (1 * costNum).toFixed(2),
        groupName: groupName,
        itemGroupId: groupId,
        pendingGroup: {
          option: isNew ? "new" : "existing",
          name: groupName,
          groupId: groupId,
          unit: groupModalBatchUnit || "PCS",
        },
      };

      const gstCalc = calculateGSTLineItem(
        baseRow,
        discountConfig,
        allTaxOptions,
        costNum
      );

      generatedRows.push({
        ...baseRow,
        ...gstCalc,
        amount: gstCalc.baseAmount,
      });
    }

    setTableRows((prev) => {
      const isEmptyInitial =
        prev.length === 1 &&
        !prev[0].item &&
        (!prev[0].sku || prev[0].sku === "") &&
        (parseFloat(prev[0].rate) === 0 || !prev[0].rate);

      if (isEmptyInitial) {
        return generatedRows;
      } else {
        return [...prev, ...generatedRows];
      }
    });

    setShowGroupItemModal(false);
  };

  // Helper function to generate high-resolution Code 128 barcode Data URL (Canvas Raster for Thermal Printers)
  const generateBarcodeDataUrl = (text) => {
    if (!text) return "";
    try {
      const canvas = document.createElement("canvas");
      JsBarcode(canvas, String(text).trim(), {
        format: "CODE128",
        width: 2,           // 2px bar width calibrated for 203 DPI thermal heads
        height: 44,         // 44px height fits 12mm jewelry tag height
        displayValue: false,
        margin: 0,
        background: "#FFFFFF",
        lineColor: "#000000"
      });
      return canvas.toDataURL("image/png");
    } catch (err) {
      console.error("Barcode generation error:", err);
      return "";
    }
  };

  // Helper function to generate high-resolution 2D QR Code Data URL
  const generateQrDataUrl = async (text) => {
    if (!text) return "";
    try {
      return await QRCode.toDataURL(String(text).trim(), {
        margin: 0,
        width: 180,
        errorCorrectionLevel: "M",
        color: {
          dark: "#000000",
          light: "#ffffff"
        }
      });
    } catch (err) {
      console.error("QR Code generation error:", err);
      return "";
    }
  };

  // Generate 100% compliant ZPL code matching D123.prn specification with adjustable X and Y offsets
  const generateZplString = ({
    unitCodes = null,
    unitCode = "12345678",
    itemName = "Jewelry Item",
    sku = "20602",
    price = "1000.00",
    storeName = "",
    isQr = false,
    qty = 1,
    offsetX = 0,
    offsetY = 0,
  }) => {
    let zpl = "";
    for (let i = 0; i < qty; i++) {
      // Use distinct unitCode for each individual physical tag
      const thisUnitCode = (unitCodes && unitCodes[i])
        ? unitCodes[i]
        : (qty === 1 && unitCode ? unitCode : getNextUniqueProductCode());
      const thisSku = sku || thisUnitCode;

      const storeNameZpl = storeName ? `^FT80,17\n^CI0\n^A0N,17,23^FD${storeName}^FS\n` : "";

      if (isQr) {
        zpl += `^XA
^SZ2^JMA
^MCY^PMN
^PW787^MTT
^JZY
^LH${offsetX},${offsetY}^LRN
^XZ
^XA
${storeNameZpl}^FO80,22
^BQN,2,3
^FDQA,${thisUnitCode}^FS
^FT80,72
^A0N,14,20^FD${thisUnitCode}^FS
^FT319,22
^A0N,17,23^FD${thisSku}^FS
^FT310,48
^A0N,17,23^FD${itemName}^FS
^FT321,73
^A0N,17,23^FDRs. ${price}^FS
^PQ1,0,1,Y
^XZ\n`;
      } else {
        zpl += `^XA
^SZ2^JMA
^MCY^PMN
^PW787^MTT
^JZY
^LH${offsetX},${offsetY}^LRN
^XZ
^XA
${storeNameZpl}^FO81,21
^BY2^BCN,35,N,N^FD>;${thisUnitCode}^FS
^FT80,72
^A0N,14,20^FD${thisUnitCode}^FS
^FT319,22
^A0N,17,23^FD${thisSku}^FS
^FT310,48
^A0N,17,23^FD${itemName}^FS
^FT321,73
^A0N,17,23^FDRs. ${price}^FS
^PQ1,0,1,Y
^XZ\n`;
      }
    }
    return zpl;
  };

  // Helper to generate crisp inline SVG Barcode (Synchronous, 0ms lag, no blank images)
  const generateBarcodeSvg = (text) => {
    if (!text) return "";
    try {
      const svgNode = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      JsBarcode(svgNode, String(text).trim(), {
        format: "CODE128",
        width: 1.8,
        height: 38,
        displayValue: false,
        margin: 0,
        background: "transparent",
        lineColor: "#000000"
      });
      return svgNode.outerHTML;
    } catch (e) {
      console.error("Barcode SVG error:", e);
      return `<div style="font-family: monospace; font-size: 10px; font-weight: bold;">${text}</div>`;
    }
  };

  const escapeTagHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  // Generate standalone, 100% clean and isolated HTML document for thermal printing (92mm x 12mm Dual-Wing)
  const generateTagPrintHtml = (tagItems) => {
    const pagesHtml = tagItems
      .map(
        (tag) => `
      <div class="tag-page">
        <div class="tag-left">
          ${tag.storeName ? `<div class="store-title">${escapeTagHtml(tag.storeName)}</div>` : ""}
          <div class="code-wrap">
            ${tag.isQr && tag.imgData ? `<img src="${tag.imgData}" class="qr-img" alt="QR Code" />` : (tag.barcodeSvg || "")}
          </div>
          <div class="serial-code">${escapeTagHtml(tag.unitCode)}</div>
        </div>
        <div class="tag-right">
          <div class="sku-code">${escapeTagHtml(tag.currentDNo || tag.unitCode)}</div>
          <div class="item-title">${escapeTagHtml(tag.itemName || "Jewelry Item")}</div>
          <div class="price-tag">Rs. ${escapeTagHtml(tag.formattedPrice)}</div>
        </div>
      </div>
    `
      )
      .join("");

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Print Jewelry Tags</title>
  <style>
    @media print {
      @page {
        size: 3.62in 0.47in;
        margin: 0;
      }
      
      body {
        margin: 0;
        padding: 0;
      }
      
      .tag-page {
        border: none !important;
      }
    }
    
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    
    body {
      margin: 0;
      padding: 0;
      font-family: Arial, sans-serif;
      background: white;
      width: 3.62in;
    }
    .tag-page {
      width: 3.62in;
      height: 0.47in;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      padding: 0.01in;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow: hidden;
      background: #ffffff;
      border: 1px solid #ccc;
      gap: 0px;
    }
    .tag-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .tag-left {
      width: 1.3in;
      height: 0.43in;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      text-align: center;
      overflow: visible;
      padding: 0;
      padding-left: 0;
      margin-left: -0.15in;
      margin-top: -0.05in;
      flex-shrink: 0;
      gap: 0;
    }
    .tag-right {
      width: 2.2in;
      height: 0.43in;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: flex-start;
      text-align: left;
      padding-left: 0.02in;
      margin-top: -0.05in;
      margin-left: -0.1in;
      overflow: visible;
      flex-shrink: 0;
      gap: 0.05in;
    }
    .store-title {
      font-size: 6.5pt;
      font-weight: 600;
      line-height: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
      color: #000000;
    }
    .code-wrap {
      width: 100%;
      height: 0.2in;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      margin-top: 0.09in;
    }
    .code-wrap svg {
      width: 100%;
      height: 0.19in;
      display: block;
    }
    .qr-img {
      width: 0.19in;
      height: 0.19in;
      object-fit: contain;
      display: block;
      margin: 0 auto;
    }
    .serial-code {
      font-size: 7.5pt;
      font-weight: 700;
      font-family: monospace, "Courier New", Courier, monospace;
      line-height: 1;
      color: #000000;
      letter-spacing: 0.2px;
    }
    .sku-code {
      font-size: 8pt;
      font-weight: 700;
      line-height: 1.1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
      color: #000000;
    }
    .item-title {
      font-size: 7pt;
      font-weight: 700;
      line-height: 1.1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
      color: #000000;
    }
    .price-tag {
      font-size: 8pt;
      font-weight: 700;
      line-height: 1.1;
      white-space: nowrap;
      color: #000000;
    }
  </style>
</head>
<body>
  ${pagesHtml}
</body>
</html>`;
  };

  // Dedicated Print Pipeline using Isolated Printable Iframe
  const printThermalHtml = (htmlContent) => {
    const oldFrame = document.getElementById("thermal-print-frame");
    if (oldFrame) {
      try {
        oldFrame.parentNode.removeChild(oldFrame);
      } catch (e) {}
    }

    const iframe = document.createElement("iframe");
    iframe.id = "thermal-print-frame";
    iframe.style.position = "fixed";
    iframe.style.right = "0px";
    iframe.style.bottom = "0px";
    iframe.style.width = "400px";
    iframe.style.height = "100px";
    iframe.style.border = "0";
    iframe.style.opacity = "0.01";
    iframe.style.zIndex = "-999";
    iframe.style.pointerEvents = "none";

    document.body.appendChild(iframe);

    const doPrint = async () => {
      try {
        const doc = iframe.contentWindow.document;

        // Wait for every image in the printable doc to actually decode
        const imgs = Array.from(doc.images);
        await Promise.all(
          imgs.map((img) =>
            img.complete
              ? (img.decode ? img.decode().catch(() => {}) : Promise.resolve())
              : new Promise((resolve) => {
                  img.onload = () => (img.decode ? img.decode().then(resolve).catch(resolve) : resolve());
                  img.onerror = resolve;
                })
          )
        );

        // Give layout one more frame to settle
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (err) {
        console.error("Iframe print error, falling back to popup:", err);
        const w = window.open("", "_blank", "width=800,height=600");
        if (w) {
          w.document.write(htmlContent);
          w.document.close();
          w.focus();
          setTimeout(() => w.print(), 350);
        }
      }
    };

    // srcdoc is more reliable than document.write/close for firing `load`
    iframe.onload = doPrint;
    iframe.srcdoc = htmlContent;
  };

  // Method 1: Calibrated Direct In-Page / Iframe Browser Print for Jewelry Barcode / QR Code Labels
  const handlePrintRowSku = async (row, forceType = null) => {
    const mrpNum = parseFloat(row.mrp);
    if (row.mrp === undefined || row.mrp === null || String(row.mrp).trim() === "" || isNaN(mrpNum) || mrpNum <= 0) {
      alert("Please enter a valid MRP before printing the barcode label.");
      return;
    }

    const stickerQty = getStickerQty(row);
    if (stickerQty <= 0) {
      showTagToast("Sticker Qty is 0 — no stickers printed", "success");
      setPrintModalData(null);
      return;
    }

    const itemName = (row.item || row.itemData?.itemName || "Jewelry Item").trim();
    const uiItemCode = (row.itemCode || row.itemData?.itemCode || row.designNo || row.dNo || (row.sku && !/^\d{10}$/.test(String(row.sku).trim()) ? row.sku : "") || "").trim();
    const storeName = "";
    const isQr = forceType ? forceType === "qr" : (String(row.category || "").toLowerCase().includes("qr") || String(row.category || "").toLowerCase() === "others");
    const formattedPrice = mrpNum % 1 === 0 ? mrpNum.toFixed(0) : mrpNum.toFixed(2);

    const tagItems = [];
    const stickerCodes = getStickerCodesForRow(row);
    for (let i = 0; i < stickerQty; i++) {
      const unitCode = stickerCodes[i] || getNextUniqueProductCode();
      const currentDNo = uiItemCode || unitCode;
      let barcodeSvg = "";
      let imgData = "";
      if (isQr) {
        imgData = await generateQrDataUrl(unitCode);
      } else {
        barcodeSvg = generateBarcodeSvg(unitCode);
      }
      tagItems.push({
        unitCode,
        currentDNo,
        itemName,
        storeName,
        formattedPrice,
        barcodeSvg,
        imgData,
        isQr
      });
    }

    const htmlContent = generateTagPrintHtml(tagItems);
    printThermalHtml(htmlContent);
    setPrintModalData(null);
  };

  // Open standalone clean print window (Popup Fallback)
  const handleOpenPrintWindow = async (row, forceType = null) => {
    const mrpNum = parseFloat(row.mrp);
    if (row.mrp === undefined || row.mrp === null || String(row.mrp).trim() === "" || isNaN(mrpNum) || mrpNum <= 0) {
      alert("Please enter a valid MRP before printing.");
      return;
    }
    const stickerQty = getStickerQty(row);
    if (stickerQty <= 0) {
      showTagToast("Sticker Qty is 0 — no stickers printed", "success");
      setPrintModalData(null);
      return;
    }
    const itemName = (row.item || row.itemData?.itemName || "Jewelry Item").trim();
    const uiItemCode = (row.itemCode || row.itemData?.itemCode || row.designNo || row.dNo || (row.sku && !/^\d{10}$/.test(String(row.sku).trim()) ? row.sku : "") || "").trim();
    const storeName = "";
    const isQr = forceType ? forceType === "qr" : (String(row.category || "").toLowerCase().includes("qr") || String(row.category || "").toLowerCase() === "others");
    const formattedPrice = mrpNum % 1 === 0 ? mrpNum.toFixed(0) : mrpNum.toFixed(2);

    const tagItems = [];
    const stickerCodes = getStickerCodesForRow(row);
    for (let i = 0; i < stickerQty; i++) {
      const unitCode = stickerCodes[i] || getNextUniqueProductCode();
      const currentDNo = uiItemCode || unitCode;
      let imgData = "";
      if (isQr) {
        imgData = await generateQrDataUrl(unitCode);
      } else {
        imgData = generateBarcodeDataUrl(unitCode);
      }
      tagItems.push({
        unitCode,
        currentDNo,
        itemName,
        storeName,
        formattedPrice,
        imgData,
        isQr
      });
    }

    const htmlContent = generateTagPrintHtml(tagItems);
    const printWin = window.open("", "_blank", "width=800,height=600");
    if (printWin) {
      printWin.document.write(htmlContent);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        printWin.print();
      }, 350);
    } else {
      alert("Popup was blocked by browser. Please enable popups or use Standard Print.");
    }
    setPrintModalData(null);
  };

  // Method: Direct Thermal Print (Cloud & Vercel Native - 100% Browser Executed)
  const handleDirectNativeThermalPrint = async (row, forceType = null, silent = false) => {
    const mrpNum = parseFloat(row.mrp);
    if (row.mrp === undefined || row.mrp === null || String(row.mrp).trim() === "" || isNaN(mrpNum) || mrpNum <= 0) {
      if (!silent) {
        alert("Please enter a valid MRP before printing.");
      } else {
        showTagToast("Please enter a valid MRP before printing", "error");
      }
      return;
    }

    const stickerQty = getStickerQty(row);
    if (stickerQty <= 0) {
      showTagToast("Sticker Qty is 0 — skipped sticker print", "success");
      if (printModalData) setPrintModalData(null);
      return;
    }

    const itemName = (row.item || row.itemData?.itemName || "Jewelry Item").trim();
    const uiItemCode = (row.itemCode || row.itemData?.itemCode || row.designNo || row.dNo || (row.sku && !/^\d{10}$/.test(String(row.sku).trim()) ? row.sku : "") || "").trim();

    setIsPrintingDirect(true);
    if (silent) {
      showTagToast(`Printing ${stickerQty} sticker(s) for ${uiItemCode || itemName}...`, "loading");
    }

    try {
      // Execute calibrated thermal browser print directly (Zero backend dependency)
      await handlePrintRowSku(row, forceType);
      showTagToast(`✓ Printed ${stickerQty} sticker(s) for ${uiItemCode || itemName || "Item"}`, "success");
      if (printModalData) {
        setPrintModalData(null);
      }
    } catch (err) {
      console.error("Print error:", err);
      showTagToast("Print error: " + (err.message || "Failed"), "error");
    } finally {
      setIsPrintingDirect(false);
    }
  };

  // Method 2A: Direct WebUSB Raw Printing to USB Thermal Printer
  const handleDirectWebUsbPrint = async (row, forceType = null) => {
    const mrpNum = parseFloat(row.mrp);
    if (row.mrp === undefined || row.mrp === null || String(row.mrp).trim() === "" || isNaN(mrpNum) || mrpNum <= 0) {
      alert("Please enter a valid MRP before printing.");
      return;
    }
    const stickerQty = getStickerQty(row);
    if (stickerQty <= 0) {
      showTagToast("Sticker Qty is 0 — no stickers printed", "success");
      return;
    }
    if (!navigator.usb) {
      alert("WebUSB is supported in Google Chrome and Microsoft Edge. For other browsers, please use Calibrated Browser Print or Download .PRN file.");
      return;
    }

    const itemName = (row.item || row.itemData?.itemName || "Jewelry Item").trim();
    const uiItemCode = (row.itemCode || row.itemData?.itemCode || row.designNo || row.dNo || (row.sku && !/^\d{10}$/.test(String(row.sku).trim()) ? row.sku : "") || "").trim();
    const formattedPrice = mrpNum % 1 === 0 ? mrpNum.toFixed(0) : mrpNum.toFixed(2);
    const isQr = forceType ? forceType === "qr" : (String(row.category || "").toLowerCase().includes("qr") || String(row.category || "").toLowerCase() === "others");

    const unitCodes = getStickerCodesForRow(row);

    const zpl = generateZplString({
      unitCodes,
      itemName,
      sku: uiItemCode,
      price: formattedPrice,
      storeName: "",
      isQr,
      qty: stickerQty,
      offsetX: printXOffset,
    });

    try {
      const device = await navigator.usb.requestDevice({ filters: [] });
      await device.open();
      if (device.configuration === null) {
        await device.selectConfiguration(1);
      }
      await device.claimInterface(0);
      const encoder = new TextEncoder();
      const data = encoder.encode(zpl);
      const outEndpoint = device.configuration?.interfaces?.[0]?.alternate?.endpoints?.find(
        (ep) => ep.direction === "out"
      );
      const epNumber = outEndpoint ? outEndpoint.endpointNumber : 1;
      await device.transferOut(epNumber, data);
      await device.close();
      alert("Print command sent directly to thermal printer successfully!");
    } catch (err) {
      console.error("Direct USB print error:", err);
      if (err.name !== "NotFoundError") {
        alert("Thermal USB Print: " + (err.message || "Failed to communicate with printer."));
      }
    }
  };

  // Method 2B: Download .PRN / .ZPL File matching D123.prn
  const handleDownloadPrn = (row, forceType = null) => {
    const mrpNum = parseFloat(row.mrp);
    if (row.mrp === undefined || row.mrp === null || String(row.mrp).trim() === "" || isNaN(mrpNum) || mrpNum <= 0) {
      alert("Please enter a valid MRP before downloading the .prn file.");
      return;
    }
    const stickerQty = getStickerQty(row);
    if (stickerQty <= 0) {
      showTagToast("Sticker Qty is 0 — no stickers to download", "success");
      return;
    }
    const itemName = (row.item || row.itemData?.itemName || "Jewelry Item").trim();
    const uiItemCode = (row.itemCode || row.itemData?.itemCode || row.designNo || row.dNo || (row.sku && !/^\d{10}$/.test(String(row.sku).trim()) ? row.sku : "") || "").trim();
    const formattedPrice = mrpNum % 1 === 0 ? mrpNum.toFixed(0) : mrpNum.toFixed(2);
    const isQr = forceType ? forceType === "qr" : (String(row.category || "").toLowerCase().includes("qr") || String(row.category || "").toLowerCase() === "others");

    const unitCodes = getStickerCodesForRow(row);

    const zpl = generateZplString({
      unitCodes,
      itemName,
      sku: uiItemCode,
      price: formattedPrice,
      storeName: "",
      isQr,
      qty: stickerQty,
      offsetX: printXOffset,
    });

    const blob = new Blob([zpl], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    // Use the first unit code for filename, or fallback to uiItemCode
    const firstUnitCode = unitCodes[0] || "Tag";
    const fileCode = uiItemCode || firstUnitCode;
    a.download = `Tag_${fileCode}_${firstUnitCode}.prn`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Method 2C: Copy Raw ZPL String to Clipboard
  const handleCopyZpl = (row, forceType = null) => {
    const stickerQty = getStickerQty(row);
    if (stickerQty <= 0) {
      showTagToast("Sticker Qty is 0 — no ZPL to copy", "success");
      return;
    }
    const mrpNum = parseFloat(row.mrp) || 0;
    const itemName = (row.item || row.itemData?.itemName || "Jewelry Item").trim();
    const uiItemCode = (row.itemCode || row.itemData?.itemCode || row.designNo || row.dNo || (row.sku && !/^\d{10}$/.test(String(row.sku).trim()) ? row.sku : "") || "").trim();
    const formattedPrice = mrpNum % 1 === 0 ? mrpNum.toFixed(0) : mrpNum.toFixed(2);
    const isQr = forceType ? forceType === "qr" : (String(row.category || "").toLowerCase().includes("qr") || String(row.category || "").toLowerCase() === "others");
    const unitCodes = getStickerCodesForRow(row);

    const zpl = generateZplString({
      unitCodes,
      itemName,
      sku: uiItemCode,
      price: formattedPrice,
      storeName: "",
      isQr,
      qty: stickerQty,
      offsetX: printXOffset,
    });

    navigator.clipboard.writeText(zpl).then(() => {
      setCopiedZpl(true);
      setTimeout(() => setCopiedZpl(false), 2000);
    });
  };

  // Open Print Options Modal
  const handleOpenPrintModal = (row) => {
    const isQrDefault = String(row.category || "").toLowerCase().includes("qr") || String(row.category || "").toLowerCase() === "others";
    setPrintLabelType(isQrDefault ? "qr" : "barcode");
    setPrintModalData(row);
  };

  // Update live preview image inside print modal
  useEffect(() => {
    if (!printModalData) {
      setModalPreviewImg("");
      return;
    }
    let isMounted = true;
    const updatePreview = async () => {
      const isQr = printLabelType === "qr";
      const sampleCode = "12345678";
      let img = "";
      if (isQr) {
        img = await generateQrDataUrl(sampleCode);
      } else {
        img = generateBarcodeDataUrl(sampleCode);
      }
      if (isMounted) {
        setModalPreviewImg(img);
      }
    };
    updatePreview();
    return () => {
      isMounted = false;
    };
  }, [printModalData, printLabelType]);

  // Calculate totals
  const calculateTotals = () => {
    const allTaxOptions = [...taxOptions, ...nonTaxableOptions];
    const discountConfig = {
      value: discount.value,
      type: discount.type,
      applyAfterTax: applyDiscountAfterTax,
    };

    const totalBaseAmount = tableRows.reduce((sum, row) => {
      const qty = parseFloat(row.quantity) || 0;
      const rate = parseFloat(row.rate) || 0;
      return sum + (qty * rate);
    }, 0);

    const recalculatedRows = tableRows.map(row => {
      const gstCalculation = calculateGSTLineItem(row, discountConfig, allTaxOptions, totalBaseAmount);
      return {
        ...row,
        ...gstCalculation,
        amount: gstCalculation.baseAmount,
      };
    });

    const subTotal = parseFloat(totalBaseAmount.toFixed(2));

    // Calculate discount amount
    let discountAmount = 0;
    const rawDiscountVal = parseFloat(discount.value);
    const discountVal = isNaN(rawDiscountVal) ? 0 : Math.abs(rawDiscountVal);

    if (discountVal > 0) {
      if (discount.type === "%") {
        discountAmount = (subTotal * discountVal) / 100;
      } else {
        discountAmount = discountVal;
      }
      discountAmount = Math.min(subTotal, discountAmount);
    }
    discountAmount = parseFloat(discountAmount.toFixed(2));

    // Total Tax = sum of all lineTaxTotal values (each already rounded to 2 decimals)
    const calculatedTotalTax = recalculatedRows.reduce((sum, row) => {
      return sum + (parseFloat(row.lineTaxTotal) || 0);
    }, 0);
    
    // Round to 2 decimal places (Zoho Books behavior)
    const roundedCalculatedTotalTax = parseFloat(calculatedTotalTax.toFixed(2));

    // Use editable tax amount if set, otherwise use calculated
    const totalTax = (totalTaxAmount && parseFloat(totalTaxAmount) > 0) 
      ? parseFloat(totalTaxAmount) 
      : roundedCalculatedTotalTax;

    // Aggregate tax breakdown by CGST/SGST rate separately (for display)
    // Group CGST by rate, SGST by rate, and IGST by rate separately
    const cgstMap = new Map(); // cgstRate -> { rate, amount }
    const sgstMap = new Map(); // sgstRate -> { rate, amount }
    const igstMap = new Map(); // igstRate -> { rate, amount }
    
    recalculatedRows.forEach((row) => {
      if (row.taxPercent > 0) {
        // Aggregate CGST by rate
        if (row.cgstPercent > 0 && parseFloat(row.cgstAmount) > 0) {
          const cgstRate = row.cgstPercent;
          if (cgstMap.has(cgstRate)) {
            cgstMap.get(cgstRate).amount += parseFloat(row.cgstAmount) || 0;
          } else {
            cgstMap.set(cgstRate, {
              rate: cgstRate,
              amount: parseFloat(row.cgstAmount) || 0,
            });
          }
        }
        
        // Aggregate SGST by rate
        if (row.sgstPercent > 0 && parseFloat(row.sgstAmount) > 0) {
          const sgstRate = row.sgstPercent;
          if (sgstMap.has(sgstRate)) {
            sgstMap.get(sgstRate).amount += parseFloat(row.sgstAmount) || 0;
          } else {
            sgstMap.set(sgstRate, {
              rate: sgstRate,
              amount: parseFloat(row.sgstAmount) || 0,
            });
          }
        }
        
        // Aggregate IGST by rate
        if (row.igstPercent > 0 && parseFloat(row.igstAmount) > 0) {
          const igstRate = row.igstPercent;
          if (igstMap.has(igstRate)) {
            igstMap.get(igstRate).amount += parseFloat(row.igstAmount) || 0;
          } else {
            igstMap.set(igstRate, {
              rate: igstRate,
              amount: parseFloat(row.igstAmount) || 0,
            });
          }
        }
      }
    });

    // Convert maps to arrays and combine for display
    const taxBreakdown = [];
    
    // Get all unique rates from both CGST and SGST maps
    const allRates = new Set([
      ...Array.from(cgstMap.keys()),
      ...Array.from(sgstMap.keys()),
    ]);
    
    // Sort rates in ascending order
    const sortedRates = Array.from(allRates).sort((a, b) => a - b);
    
    // For each rate, add CGST first, then SGST (if they exist)
    sortedRates.forEach(rate => {
      if (cgstMap.has(rate)) {
        const cgstItem = cgstMap.get(rate);
        taxBreakdown.push({ 
          type: 'CGST', 
          rate: cgstItem.rate, 
          amount: parseFloat(cgstItem.amount.toFixed(2)) 
        });
      }
      if (sgstMap.has(rate)) {
        const sgstItem = sgstMap.get(rate);
        taxBreakdown.push({ 
          type: 'SGST', 
          rate: sgstItem.rate, 
          amount: parseFloat(sgstItem.amount.toFixed(2)) 
        });
      }
    });
    
    // Add IGST entries at the end, sorted by rate
    const igstEntries = Array.from(igstMap.values())
      .map(item => ({ type: 'IGST', rate: item.rate, amount: parseFloat(item.amount.toFixed(2)) }))
      .sort((a, b) => a.rate - b.rate);
    
    taxBreakdown.push(...igstEntries);

    // Calculate TDS/TCS
    let tdsTcsAmount = 0;
    if (tdsTcsTax) {
      const allTdsTcsOptions = [...taxOptions, ...tdsOptions];
      const selectedTdsTcsTax = allTdsTcsOptions.find(t => t.id === tdsTcsTax);
      if (selectedTdsTcsTax && selectedTdsTcsTax.rate !== undefined) {
        const totalBaseExTax = recalculatedRows.reduce((sum, r) => sum + (parseFloat(r.baseAmount) || 0), 0);
        let baseAmountForTds = totalBaseExTax - discountAmount;
        if (applyDiscountAfterTax) {
          baseAmountForTds = totalBaseExTax;
        }
        tdsTcsAmount = (Math.max(0, baseAmountForTds) * selectedTdsTcsTax.rate) / 100;
      }
    }

    const adjustmentAmount = parseFloat(adjustment) || 0;

    // For Inclusive GST: Subtotal already includes tax
    // Final Total = Subtotal - Discount - TDS/TCS + Adjustment
    const finalTotal = Math.max(0, subTotal - discountAmount - tdsTcsAmount + adjustmentAmount);

    return {
      subTotal: subTotal.toFixed(2),
      discountAmount: discountAmount.toFixed(2),
      taxBreakdown,
      totalTax: totalTax,
      calculatedTotalTax: roundedCalculatedTotalTax, // For display in input field
      tdsTcsAmount: tdsTcsAmount.toFixed(2),
      adjustmentAmount: adjustmentAmount.toFixed(2),
      finalTotal: finalTotal.toFixed(2)
    };
  };

  const totals = calculateTotals();

  // Save bill to MongoDB
  // Load bill data when in edit mode
  useEffect(() => {
    if (isEditMode && billId) {
      const loadBill = async () => {
        loadingBillRef.current = true;
        setLoadingBill(true);
        try {
          const response = await fetch(`${API_URL}/api/purchase/bills/${billId}`);
          if (!response.ok) {
            throw new Error("Failed to fetch bill");
          }
          const billData = await response.json();

          const loadedId = billData._id || billData.id || billId;
          const loadedStatus = (billData.status || "draft").toLowerCase();
          activeBillIdRef.current = loadedId;
          setActiveBillId(loadedId);
          billStatusRef.current = loadedStatus;
          setBillStatus(loadedStatus);

          // Populate form fields
          setBillNumber(billData.billNumber || "");
          setOrderNumber(billData.orderNumber || "");
          setBillDate(billData.billDate ? formatDateForInput(billData.billDate) : "");
          setDueDate(billData.dueDate ? formatDateForInput(billData.dueDate) : "");
          setBranch(billData.branch || ownStoreName || "Warehouse");
          setWarehouse(billData.warehouse || ownStoreName || "Warehouse");
          setDiscount(billData.discount || { value: "0", type: "%" });
          setApplyDiscountAfterTax(billData.applyDiscountAfterTax || false);
          setTotalTaxAmount(billData.totalTaxAmount?.toString() || "");
          setTdsTcsType(billData.tdsTcsType || "TDS");
          setTdsTcsTax(billData.tdsTcsTax || "");
          setAdjustment(billData.adjustment?.toString() || "0.00");
          setSourceOfSupply(billData.sourceOfSupply || "");
          setDestinationOfSupply(billData.destinationOfSupply || "");
          
          // Set vendor
          if (billData.vendorName) {
            setVendorName(billData.vendorName);
            // Try to fetch vendor details if vendorId exists
            if (billData.vendorId) {
              try {
                const vendorResponse = await fetch(`${API_URL}/api/purchase/vendors/${billData.vendorId}`);
                if (vendorResponse.ok) {
                  const vendorData = await vendorResponse.json();
                  setSelectedVendor(vendorData);
                }
              } catch (error) {
                console.error("Error fetching vendor:", error);
              }
            }
          }
          
          // Set items
          if (billData.items && Array.isArray(billData.items)) {
            const rows = billData.items.map((item, index) => {
              const itemSku = item.sku || item.itemSku || "";
              return {
                id: index + 1,
                item: item.itemName || "",
                itemData: item.itemId ? { _id: item.itemId, itemName: item.itemName, sku: itemSku, hsnCode: item.hsnCode, sellingPrice: item.sellingPrice, itemGroupId: item.itemGroupId, groupId: item.itemGroupId } : null,
                itemDescription: item.itemDescription || "",
                category: item.category || "BR code",
                groupName: item.groupName || "",
                pendingGroup: item.pendingGroup || null,
                image: item.image || "",
                itemGroupId: item.itemGroupId || null,
                itemId: item.itemId || null,
                sku: itemSku,
                itemCode: item.itemCode || "",
                hsnCode: item.hsnCode || "",
                size: item.size || "",
                quantity: (item.quantity || 0).toString(),
                stickerQuantity: (item.stickerQuantity !== undefined && item.stickerQuantity !== null ? item.stickerQuantity : 1).toString(),
                rate: (item.rate || 0).toString(),
                sellingPrice: (item.sellingPrice !== undefined && item.sellingPrice !== null ? item.sellingPrice : (item.rate || 0)).toString(),
                mrp: (item.mrp !== undefined && item.mrp !== null ? item.mrp : (item.sellingPrice || item.rate || 0)).toString(),
                percentage: item.percentage || "",
                tax: item.taxCode || item.tax || "",
                customer: "",
                amount: (item.amount || 0).toString(),
                baseAmount: (item.baseAmount || 0).toString(),
                discountedAmount: (item.discountedAmount || 0).toString(),
                cgstAmount: (item.cgstAmount || 0).toString(),
                sgstAmount: (item.sgstAmount || 0).toString(),
                igstAmount: (item.igstAmount || 0).toString(),
                lineTaxTotal: (item.lineTaxTotal || 0).toString(),
                lineTotal: (item.lineTotal || 0).toString(),
                taxCode: item.taxCode || item.tax || "",
                taxPercent: item.taxPercent || 0,
                cgstPercent: item.cgstPercent || 0,
                sgstPercent: item.sgstPercent || 0,
                igstPercent: item.igstPercent || 0,
                isInterState: item.isInterState || false,
                returnable: item.returnable !== undefined ? Boolean(item.returnable) : (item.itemData?.returnable !== undefined ? Boolean(item.itemData.returnable) : false),
              };
            });
            setTableRows(rows.length > 0 ? rows : [{ id: 1, item: "", itemData: null, itemDescription: "", category: "BR code", sku: getNextUniqueProductCode(), itemCode: "", hsnCode: "", size: "", quantity: "1.00", stickerQuantity: "1", rate: "0.00", sellingPrice: "0.00", mrp: "0.00", percentage: "", tax: "", customer: "", amount: "0.00", baseAmount: "0.00", discountedAmount: "0.00", cgstAmount: "0.00", sgstAmount: "0.00", igstAmount: "0.00", lineTaxTotal: "0.00", lineTotal: "0.00", taxCode: "", taxPercent: 0, cgstPercent: 0, sgstPercent: 0, igstPercent: 0, isInterState: false, returnable: false }]);
            if (loadedStatus === "draft" && rows.length > 0) {
              setDraftSyncState("saved");
              setDraftSyncInfo({ count: rows.length, time: "", error: "" });
            }
          }
          
          // Set attachments
          if (billData.attachments && Array.isArray(billData.attachments)) {
            setAttachments(billData.attachments);
          }
        } catch (error) {
          console.error("Error loading bill:", error);
          alert("Failed to load bill for editing.");
          navigate("/purchase/bills");
        } finally {
          loadingBillRef.current = false;
          setLoadingBill(false);
        }
      };
      loadBill();
    } else {
      loadingBillRef.current = false;
    }
  }, [isEditMode, billId, API_URL, navigate]);

  // Auto-fetch TDS from vendor when vendor is selected (only if user selected TDS, not forced)
  useEffect(() => {
    if (isEditMode) return;
    
    if (tdsTcsType === "TDS" && selectedVendor && selectedVendor.tds) {
      const vendorTds = selectedVendor.tds;
      const matchedTds = tdsOptions.find(option => {
        return option.name === vendorTds || 
               option.display === vendorTds ||
               vendorTds.includes(option.name) ||
               option.name.includes(vendorTds);
      });
      
      if (matchedTds) {
        setTdsTcsTax(matchedTds.id);
      }
    }
  }, [selectedVendor, tdsOptions, isEditMode, tdsTcsType]);

  // Helper function to format date for input field (dd/MM/yyyy)
  const formatDateForInput = (date) => {
    if (!date) return "";
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  // Helper function to get current date in dd/MM/yyyy format
  const getCurrentDate = () => {
    const today = new Date();
    const day = String(today.getDate()).padStart(2, "0");
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const year = today.getFullYear();
    return `${day}/${month}/${year}`;
  };

  // Convert dd/MM/yyyy to YYYY-MM-DD (for date input)
  const convertToDateInputFormat = (dateStr) => {
    if (!dateStr) return "";
    const parts = dateStr.split("/");
    if (parts.length === 3) {
      const [day, month, year] = parts;
      return `${year}-${month}-${day}`;
    }
    return "";
  };

  // Convert YYYY-MM-DD to dd/MM/yyyy (from date input)
  const convertFromDateInputFormat = (dateStr) => {
    if (!dateStr) return "";
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    return "";
  };

  // Set current date for bill date and due date when creating a new bill
  // Also auto-generate unique bill number if not in edit mode
  useEffect(() => {
    if (!isEditMode) {
      const currentDate = getCurrentDate();
      setBillDate(currentDate);
      setDueDate(currentDate);
      
      // Auto-generate unique bill number
      if (!billNumber) {
        const randomNum = Math.floor(1000 + Math.random() * 9000);
        const generatedBillNum = `BILL-${randomNum}`;
        setBillNumber(generatedBillNum);
      }
    }
  }, [isEditMode]);

  // Build a lightweight, idempotent draft bill payload from current form state
  const parseBillDateString = (dateStr) => {
    if (!dateStr) return null;
    const parts = String(dateStr).split("/");
    if (parts.length === 3) {
      return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
    }
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d;
  };

  const buildDraftPayloadFromRows = (rowsSnapshot) => {
    const user = currentUser;
    const userId = user?.email || user?._id || user?.id || user?.locCode || null;
    const locCode = user?.locCode || "";
    if (!userId) return null;

    const validRows = (rowsSnapshot || []).filter((r) => (r.item || r.itemData?.itemName || "").trim() !== "");
    if (validRows.length === 0 && !activeBillIdRef.current) return null;

    const effectiveBillNumber = (billNumber || "").trim() || `BILL-${Math.floor(1000 + Math.random() * 9000)}`;
    if (!billNumber && effectiveBillNumber) {
      setBillNumber(effectiveBillNumber);
    }

    const mappedItems = validRows.map((row) => {
      const qtyNum = parseFloat(row.quantity) || 0;
      const rateNum = parseFloat(row.rate) || 0;
      const sellingNum = parseFloat(row.sellingPrice) || 0;
      const mrpNum = parseFloat(row.mrp) || sellingNum || 0;
      const rowSku = (row.sku || row.itemData?.sku || "").trim();
      const rowItemCode = (row.itemCode || row.itemData?.itemCode || row.itemData?.sku || "").trim();
      const assignedGroupId =
        row.itemGroupId ||
        row.itemData?.itemGroupId ||
        row.itemData?.groupId ||
        (row.pendingGroup?.option === "existing" ? row.pendingGroup?.groupId : null) ||
        null;

      return {
        itemId: row.itemId || row.itemData?._id || null,
        itemGroupId: assignedGroupId,
        groupName: row.groupName || row.pendingGroup?.groupName || row.pendingGroup?.name || row.itemData?.groupName || "",
        pendingGroup: row.pendingGroup || null,
        category: row.category || "BR code",
        itemName: (row.item || row.itemData?.itemName || "").trim(),
        itemDescription: row.itemDescription || "",
        image: row.image || "",
        size: (row.size || "").trim(),
        hsnCode: (row.hsnCode || row.itemData?.hsnCode || "").trim(),
        itemSku: rowSku,
        sku: rowSku,
        itemCode: rowItemCode,
        quantity: qtyNum,
        stickerQuantity: getStickerQty(row),
        rate: rateNum,
        sellingPrice: sellingNum,
        mrp: mrpNum,
        percentage: row.percentage || "",
        tax: row.tax || "",
        amount: parseFloat(row.amount) || qtyNum * rateNum,
        baseAmount: parseFloat(row.baseAmount) || qtyNum * rateNum,
        discountedAmount: parseFloat(row.discountedAmount) || qtyNum * rateNum,
        cgstAmount: parseFloat(row.cgstAmount) || 0,
        sgstAmount: parseFloat(row.sgstAmount) || 0,
        igstAmount: parseFloat(row.igstAmount) || 0,
        lineTaxTotal: parseFloat(row.lineTaxTotal) || 0,
        lineTotal: parseFloat(row.lineTotal) || qtyNum * rateNum,
        taxCode: row.taxCode || "",
        taxPercent: row.taxPercent || 0,
        cgstPercent: row.cgstPercent || 0,
        sgstPercent: row.sgstPercent || 0,
        igstPercent: row.igstPercent || 0,
        isInterState: Boolean(row.isInterState),
        returnable: Boolean(row.returnable),
      };
    });

    const subTotalNum = mappedItems.reduce((sum, it) => sum + (parseFloat(it.quantity) || 0) * (parseFloat(it.rate) || 0), 0);
    const totalTaxNum = mappedItems.reduce((sum, it) => sum + (parseFloat(it.lineTaxTotal) || 0), 0);
    const totalBaseExTaxNum = mappedItems.reduce((sum, it) => sum + (parseFloat(it.baseAmount) || 0), 0);
    const rawDiscountVal = parseFloat(discount.value) || 0;
    const discountAmt =
      discount.type === "%"
        ? Math.min(subTotalNum, (subTotalNum * Math.min(100, Math.abs(rawDiscountVal))) / 100)
        : Math.min(subTotalNum, Math.abs(rawDiscountVal));
    const tdsTaxObj = (tdsTcsType === "TCS" ? taxOptions : tdsOptions).find((t) => t.id === tdsTcsTax);
    const tdsBase = applyDiscountAfterTax ? totalBaseExTaxNum : Math.max(0, totalBaseExTaxNum - discountAmt);
    const tdsAmt = tdsTaxObj ? (tdsBase * (parseFloat(tdsTaxObj.rate) || 0)) / 100 : 0;
    const adjNum = parseFloat(adjustment) || 0;
    const finalTotalNum = Math.max(0, subTotalNum - discountAmt - tdsAmt + adjNum);

    return {
      vendorId: selectedVendor?._id || selectedVendor?.id || null,
      vendorName: (vendorName || selectedVendor?.displayName || selectedVendor?.companyName || "").trim(),
      branch: branch || ownStoreName || "Warehouse",
      billNumber: effectiveBillNumber,
      orderNumber: orderNumber || "",
      billDate: parseBillDateString(billDate) || new Date(),
      dueDate: parseBillDateString(dueDate) || parseBillDateString(billDate) || new Date(),
      sourceOfSupply: sourceOfSupply || "",
      destinationOfSupply: destinationOfSupply || "[KL] - Kerala",
      warehouse: warehouse || ownStoreName || "Warehouse",
      items: mappedItems,
      discount: { value: discount.value, type: discount.type },
      applyDiscountAfterTax: Boolean(applyDiscountAfterTax),
      totalTaxAmount: parseFloat(totalTaxAmount) || parseFloat(totalTaxNum.toFixed(2)) || 0,
      tdsTcsType: tdsTcsType || "",
      tdsTcsTax: tdsTcsTax || "",
      tdsTcsAmount: parseFloat(tdsAmt.toFixed(2)) || 0,
      adjustment: adjNum,
      subTotal: parseFloat(subTotalNum.toFixed(2)) || 0,
      discountAmount: parseFloat(discountAmt.toFixed(2)) || 0,
      totalTax: parseFloat(totalTaxNum.toFixed(2)) || 0,
      finalTotal: parseFloat(finalTotalNum.toFixed(2)) || 0,
      userId,
      locCode,
      status: "draft",
    };
  };

  // Serialized, race-free automatic draft sync — adds/updates every item in the current draft bill immediately
  const flushDraftAutoSave = async (rowsOverride = null) => {
    if (loadingBillRef.current || manualSavingRef.current) return;
    if (billStatusRef.current !== "draft") return;

    const targetRows = rowsOverride || tableRows;
    const payload = buildDraftPayloadFromRows(targetRows);
    if (!payload) return;

    const signature = JSON.stringify(payload);
    if (signature === lastSyncedDraftSigRef.current && activeBillIdRef.current) {
      return;
    }

    if (draftSaveInFlightRef.current) {
      draftSaveQueuedRowsRef.current = targetRows;
      return;
    }

    const runSave = async (savePayload, saveSig) => {
      setDraftSyncState("saving");
      try {
        const existingId = activeBillIdRef.current;
        const method = existingId ? "PUT" : "POST";
        const url = existingId
          ? `${API_URL}/api/purchase/bills/${existingId}`
          : `${API_URL}/api/purchase/bills`;

        const response = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(savePayload),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.message || `Auto-save failed (${response.status})`);
        }

        const savedBill = await response.json();
        const savedId = savedBill._id || savedBill.id || existingId;
        if (savedId && !activeBillIdRef.current) {
          activeBillIdRef.current = savedId;
          setActiveBillId(savedId);
          // Keep URL synced to the live draft so browser refresh resumes the same draft bill
          if (typeof window !== "undefined" && window.location.pathname === "/purchase/bills/new") {
            window.history.replaceState(null, "", `/purchase/bills/${savedId}/edit`);
          }
        }
        lastSyncedDraftSigRef.current = saveSig;
        const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        setDraftSyncState("saved");
        setDraftSyncInfo({ count: savePayload.items.length, time: nowStr, error: "" });
      } catch (err) {
        console.warn("Draft auto-save error:", err);
        setDraftSyncState("error");
        setDraftSyncInfo((prev) => ({ ...prev, error: err.message || "Draft sync failed" }));
      }
    };

    const promise = runSave(payload, signature).finally(() => {
      draftSaveInFlightRef.current = null;
      if (draftSaveQueuedRowsRef.current && !manualSavingRef.current && billStatusRef.current === "draft") {
        const queued = draftSaveQueuedRowsRef.current;
        draftSaveQueuedRowsRef.current = null;
        flushDraftAutoSave(queued);
      }
    });

    draftSaveInFlightRef.current = promise;
    return promise;
  };

  // Automatically sync entered items & bill header changes to the current draft bill (no Save click needed)
  useEffect(() => {
    if (loadingBill || loadingBillRef.current || manualSavingRef.current) return;
    if (billStatusRef.current !== "draft") return;

    const hasAnyEnteredItem = tableRows.some((r) => (r.item || r.itemData?.itemName || "").trim() !== "");
    if (!hasAnyEnteredItem && !activeBillIdRef.current) return;

    if (draftDebounceTimerRef.current) {
      clearTimeout(draftDebounceTimerRef.current);
    }
    draftDebounceTimerRef.current = setTimeout(() => {
      flushDraftAutoSave(tableRows);
    }, 550);

    return () => {
      if (draftDebounceTimerRef.current) {
        clearTimeout(draftDebounceTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tableRows,
    vendorName,
    selectedVendor,
    billNumber,
    orderNumber,
    billDate,
    dueDate,
    warehouse,
    branch,
    sourceOfSupply,
    destinationOfSupply,
    discount.value,
    discount.type,
    applyDiscountAfterTax,
    totalTaxAmount,
    tdsTcsType,
    tdsTcsTax,
    adjustment,
    loadingBill,
  ]);

  const handleSaveBill = async (status) => {
    // Validate required fields
    if (!billNumber || !billDate || !selectedVendor) {
      alert("Please fill in all required fields: Bill#, Bill Date, and Vendor Name");
      return;
    }

    // Cancel pending debounce and wait for any in-flight draft auto-save so we update cleanly
    if (draftDebounceTimerRef.current) {
      clearTimeout(draftDebounceTimerRef.current);
    }
    manualSavingRef.current = true;
    draftSaveQueuedRowsRef.current = null;
    if (draftSaveInFlightRef.current) {
      try {
        await draftSaveInFlightRef.current;
      } catch {}
    }

    setSaving(true);
    try {
      // Get user info
      const userStr = localStorage.getItem("rootfinuser");
      const user = userStr ? JSON.parse(userStr) : null;
      const userId = user?.email || user?._id || user?.id || user?.locCode || null;
      const locCode = user?.locCode || "";

      if (!userId) {
        alert("User not logged in. Please log in to save bills.");
        setSaving(false);
        manualSavingRef.current = false;
        return;
      }

      // Convert billDate from dd/MM/yyyy to Date object
      const parseDate = (dateStr) => {
        if (!dateStr) return null;
        const parts = dateStr.split("/");
        if (parts.length === 3) {
          return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
        }
        return new Date(dateStr);
      };

      // Convert dueDate from dd/MM/yyyy to Date object
      const dueDateObj = dueDate ? parseDate(dueDate) : null;
      const billDateObj = parseDate(billDate);

      const targetWarehouse = warehouse?.trim() || "Warehouse";

      // 1. Gather valid rows
      const validRows = tableRows.filter((r) => (r.item || r.itemData?.itemName || "").trim());

      if (validRows.length === 0) {
        alert("Please add at least one line item.");
        setSaving(false);
        return;
      }

      // Validate all required fields for each row (everything mandatory except HSN code)
      for (let i = 0; i < validRows.length; i++) {
        const r = validRows[i];
        const rowNum = i + 1;
        const itemName = (r.item || r.itemData?.itemName || "").trim();
        
        if (!itemName) {
          alert(`Row ${rowNum}: Item Name is required.`);
          setSaving(false);
          return;
        }

        // Auto-default category to BR code if not specified
        if (!r.category || String(r.category).trim() === "") {
          r.category = "BR code";
        }

        const itemCode = (r.itemCode || r.itemData?.itemCode || r.itemData?.sku || "").trim();
        if (!itemCode) {
          alert(`Row ${rowNum} (${itemName}): Item Code is mandatory.`);
          setSaving(false);
          return;
        }

        const qty = parseFloat(r.quantity);
        if (isNaN(qty) || qty <= 0) {
          alert(`Row ${rowNum} (${itemName}): Quantity is mandatory and must be greater than 0.`);
          setSaving(false);
          return;
        }

        if (!r.tax && !r.taxCode && r.tax !== 0) {
          alert(`Row ${rowNum} (${itemName}): Tax is mandatory. Please select a Tax.`);
          setSaving(false);
          return;
        }

        const rate = parseFloat(r.rate);
        if (r.rate === undefined || r.rate === null || String(r.rate).trim() === "" || isNaN(rate) || rate < 0) {
          alert(`Row ${rowNum} (${itemName}): Cost Price is mandatory.`);
          setSaving(false);
          return;
        }

        const pct = parseFloat(r.percentage);
        if (r.percentage === undefined || r.percentage === null || String(r.percentage).trim() === "" || isNaN(pct)) {
          alert(`Row ${rowNum} (${itemName}): Percentage is mandatory.`);
          setSaving(false);
          return;
        }

        const sp = parseFloat(r.sellingPrice);
        if (r.sellingPrice === undefined || r.sellingPrice === null || String(r.sellingPrice).trim() === "" || isNaN(sp) || sp <= 0) {
          alert(`Row ${rowNum} (${itemName}): Selling Price is mandatory and must be greater than 0.`);
          setSaving(false);
          return;
        }

        const mrpNum = parseFloat(r.mrp);
        if (r.mrp === undefined || r.mrp === null || String(r.mrp).trim() === "" || isNaN(mrpNum) || mrpNum <= 0) {
          alert(`Row ${rowNum} (${itemName}): MRP is mandatory and must be greater than 0.`);
          setSaving(false);
          return;
        }
      }

      // 2. Identify new groups to create (deduplicated by name)
      const newGroupsMap = {}; // groupName -> createdGroupId
      for (const row of validRows) {
        if (row.pendingGroup?.option === "new" && row.pendingGroup?.name) {
          const gName = row.pendingGroup.name.trim();
          if (!newGroupsMap[gName]) {
            try {
              const createRes = await fetch(`${API_URL}/api/shoe-sales/item-groups`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: gName,
                  unit: row.pendingGroup.unit || "PCS",
                  itemType: "goods",
                  userWarehouse: targetWarehouse,
                  items: [],
                  // Draft bill: keep the new group hidden until the bill is completed
                  ...(status === "draft" ? { awaitingBill: true } : {}),
                }),
              });
              if (createRes.ok) {
                const createdGroup = await createRes.json();
                newGroupsMap[gName] = createdGroup._id || createdGroup.id;
              }
            } catch (err) {
              console.warn("Could not create group on save:", err);
            }
          }
        }
      }

      // 3. Resolve any missing group IDs and group items
      // Check if any row belongs to an existing item group by SKU or name
      const unassignedRows = validRows.filter(
        (r) => !r.itemGroupId && !r.itemData?.itemGroupId && !r.itemData?.groupId && !r.pendingGroup?.groupId && !r.pendingGroup?.name
      );

      if (unassignedRows.length > 0) {
        try {
          const allGroupsRes = await fetch(`${API_URL}/api/shoe-sales/item-groups?all=true`);
          if (allGroupsRes.ok) {
            const allGroups = await allGroupsRes.json();
            const groupsList = Array.isArray(allGroups) ? allGroups : (allGroups.itemGroups || []);
            for (const r of unassignedRows) {
              const rSku = (r.sku || r.itemData?.sku || "").trim().toUpperCase();
              const rName = (r.item || r.itemData?.itemName || "").trim().toLowerCase();
              const matchedGroup = groupsList.find((g) =>
                Array.isArray(g.items) &&
                g.items.some((gi) => {
                  const giSku = (gi.sku || "").trim().toUpperCase();
                  const giName = (gi.name || "").trim().toLowerCase();
                  return (rSku && giSku && giSku === rSku) || (!rSku && giName && giName === rName);
                })
              );
              if (matchedGroup) {
                r.itemGroupId = matchedGroup._id || matchedGroup.id;
              }
            }
          }
        } catch (e) {
          console.warn("Could not lookup groups for unassigned rows:", e);
        }
      }

      const groupItemsMap = {}; // groupId -> Array<itemEntry>
      const standaloneRows = [];

      for (const row of validRows) {
        const finalItemName = (row.item || row.itemData?.itemName || "").trim();
        const rowQtyNum = parseFloat(row.quantity) || 0;
        const rowStickerQty = getStickerQty(row);
        const splitIntoPieces = shouldSplitRowByPiece(row);
        const totalPieceCount = splitIntoPieces ? Math.max(1, Math.round(rowQtyNum)) : 1;
        const pieceCodes = getPieceCodesForRow(row);
        const rowCost = parseFloat(row.rate) || 0;
        const rowSelling = parseFloat(row.sellingPrice) || 0;
        const rowItemCode = (row.itemCode || row.itemData?.itemCode || row.itemData?.sku || "").trim();
        const rowHsn = (row.hsnCode || row.itemData?.hsnCode || "").trim();
        const rowSize = (row.size || "").trim();

        let assignedGroupId = row.itemGroupId || row.itemData?.itemGroupId || row.itemData?.groupId || null;
        if (row.pendingGroup?.option === "new" && row.pendingGroup?.name && newGroupsMap[row.pendingGroup.name.trim()]) {
          assignedGroupId = newGroupsMap[row.pendingGroup.name.trim()];
        } else if (row.pendingGroup?.option === "existing" && row.pendingGroup?.groupId) {
          assignedGroupId = row.pendingGroup.groupId;
        }

        for (let pIdx = 0; pIdx < totalPieceCount; pIdx++) {
          const pieceSku = (pieceCodes[pIdx] || getNextUniqueProductCode()).trim();
          const itemData = {
            row,
            pieceIndex: pIdx,
            totalPieceCount,
            finalItemName,
            rowQuantity: splitIntoPieces ? 1 : rowQtyNum,
            rowStickerQuantity: splitIntoPieces ? 1 : rowStickerQty,
            rowCost,
            rowSelling,
            rowSku: pieceSku,
            rowItemCode,
            rowHsn,
            rowSize,
            assignedGroupId,
          };

          if (assignedGroupId) {
            if (!groupItemsMap[assignedGroupId]) {
              groupItemsMap[assignedGroupId] = [];
            }
            groupItemsMap[assignedGroupId].push(itemData);
          } else {
            standaloneRows.push(itemData);
          }
        }
      }

      // 4. Batch update each item group ONCE with ALL its line items
      const processedItems = [];

      for (const [groupId, itemsToAdd] of Object.entries(groupItemsMap)) {
        let savedGroup = null;
        let currentGroupItems = [];

        try {
          const groupFetchRes = await fetch(`${API_URL}/api/shoe-sales/item-groups/${groupId}`);
          let existingGroup = null;
          if (groupFetchRes.ok) {
            existingGroup = await groupFetchRes.json();
          }

          currentGroupItems = Array.isArray(existingGroup?.items)
            ? [...existingGroup.items]
            : (Array.isArray(existingGroup?.itemsList) ? [...existingGroup.itemsList] : []);

          for (const itemEntry of itemsToAdd) {
            const { finalItemName, rowCost, rowSelling, rowSku, rowItemCode, rowHsn, rowSize } = itemEntry;
            const rowItemId = (itemEntry.row.itemId || itemEntry.row.itemData?._id || "").toString();

            // Check if item already exists in this group by Item ID or exact piece SKU
            let existingItemIdx = currentGroupItems.findIndex((gi) => {
              const giId = (gi._id?.toString() || gi.id?.toString() || "");
              if (rowItemId && giId && rowItemId === giId && (!rowSku || gi.sku === rowSku)) {
                return true;
              }
              if (rowSku && gi.sku) {
                return gi.sku.trim().toUpperCase() === rowSku.trim().toUpperCase();
              }
              return false;
            });

            if (existingItemIdx !== -1) {
              // Update metadata on existing group item
              const targetItem = { ...currentGroupItems[existingItemIdx] };
              targetItem.costPrice = rowCost || targetItem.costPrice || 0;
              targetItem.sellingPrice = rowSelling || targetItem.sellingPrice || 0;
              targetItem.mrp = parseFloat(itemEntry.row.mrp) || rowSelling || targetItem.mrp || 0;
              targetItem.returnable = itemEntry.row.returnable !== undefined ? Boolean(itemEntry.row.returnable) : false;
              if (rowHsn) targetItem.hsnCode = rowHsn;
              if (rowItemCode) targetItem.itemCode = rowItemCode;
              if (itemEntry.row.image) targetItem.image = itemEntry.row.image;
              currentGroupItems[existingItemIdx] = targetItem;
            } else {
              // Append new individual item piece to group
              itemEntry.isNew = true; // created by this bill
              const newItem = {
                name: finalItemName,
                itemName: finalItemName,
                sku: rowSku || `${existingGroup?.sku || "SKU"}-${currentGroupItems.length + 1}`,
                itemCode: rowItemCode,
                hsnCode: rowHsn,
                size: rowSize,
                costPrice: rowCost,
                sellingPrice: rowSelling,
                mrp: parseFloat(itemEntry.row.mrp) || rowSelling || 0,
                returnable: itemEntry.row.returnable !== undefined ? Boolean(itemEntry.row.returnable) : false,
                stock: 0,
                isActive: true,
                // Draft bill: hidden from the Items page until the bill is completed
                ...(status === "draft" ? { awaitingBill: true } : {}),
                image: itemEntry.row.image || "",
                warehouseStocks: [{
                  warehouse: targetWarehouse,
                  openingStock: 0,
                  openingStockValue: 0,
                  stockOnHand: 0,
                  committedStock: 0,
                  availableForSale: 0,
                  physicalOpeningStock: 0,
                  physicalStockOnHand: 0,
                  physicalCommittedStock: 0,
                  physicalAvailableForSale: 0,
                }],
              };
              currentGroupItems.push(newItem);
            }
          }

          // Save the full updated item group once
          const updateRes = await fetch(`${API_URL}/api/shoe-sales/item-groups/${groupId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              items: currentGroupItems,
            }),
          });

          if (updateRes.ok) {
            savedGroup = await updateRes.json();
          } else {
            console.warn("Could not update item group on bill save:", await updateRes.text().catch(() => ""));
          }
        } catch (err) {
          console.error("Error updating group items in bill save:", err);
        }

        // Generate bill line items unconditionally so bill items are always saved
        for (const itemEntry of itemsToAdd) {
          const { row, totalPieceCount, finalItemName, rowCost, rowSelling, rowSku, rowItemCode, rowHsn, rowSize } = itemEntry;
          const rawItems = Array.isArray(savedGroup?.items)
            ? savedGroup.items
            : (Array.isArray(savedGroup?.itemsList) ? savedGroup.itemsList : (Array.isArray(currentGroupItems) ? currentGroupItems : []));
          const matchedItem = rawItems.find((gi) => {
            if (rowSku && gi.sku) {
              return String(gi.sku).trim().toUpperCase() === String(rowSku).trim().toUpperCase();
            }
            return false;
          });

          const divisor = totalPieceCount || 1;

          processedItems.push({
            itemId: matchedItem?._id || matchedItem?.id || row.itemId || row.itemData?._id || null,
            itemGroupId: groupId,
            groupName: row.groupName || row.pendingGroup?.groupName || row.pendingGroup?.name || row.itemData?.groupName || "",
            category: row.category || "BR code",
            createdByBill: Boolean(itemEntry.isNew),
            itemName: finalItemName,
            itemDescription: row.itemDescription || "",
            image: row.image || "",
            size: rowSize,
            hsnCode: rowHsn,
            quantity: itemEntry.rowQuantity,
            stickerQuantity: itemEntry.rowStickerQuantity,
            rate: rowCost,
            sellingPrice: rowSelling,
            mrp: parseFloat(row.mrp) || rowSelling || 0,
            percentage: row.percentage || "",
            tax: row.tax || "",
            amount: (parseFloat(row.amount) || (rowCost * divisor)) / divisor,
            baseAmount: (parseFloat(row.baseAmount) || (rowCost * divisor)) / divisor,
            discountedAmount: (parseFloat(row.discountedAmount) || (rowCost * divisor)) / divisor,
            cgstAmount: (parseFloat(row.cgstAmount) || 0) / divisor,
            sgstAmount: (parseFloat(row.sgstAmount) || 0) / divisor,
            igstAmount: (parseFloat(row.igstAmount) || 0) / divisor,
            lineTaxTotal: (parseFloat(row.lineTaxTotal) || 0) / divisor,
            lineTotal: (parseFloat(row.lineTotal) || (rowCost * divisor)) / divisor,
            taxCode: row.taxCode || "",
            taxPercent: row.taxPercent || 0,
            cgstPercent: row.cgstPercent || 0,
            sgstPercent: row.sgstPercent || 0,
            igstPercent: row.igstPercent || 0,
            isInterState: row.isInterState || false,
            returnable: row.returnable !== undefined ? Boolean(row.returnable) : false,
            itemSku: rowSku,
            sku: rowSku,
            itemCode: rowItemCode,
          });
        }
      }

      // 5. Process standalone items
      for (const itemEntry of standaloneRows) {
        const { row, totalPieceCount, finalItemName, rowCost, rowSelling, rowSku, rowItemCode, rowHsn, rowSize } = itemEntry;
        let itemId = (itemEntry.pieceIndex === 0 ? (row.itemId || row.itemData?._id) : null) || null;

        try {
          if (itemId) {
            // Update existing standalone item
            await fetch(`${API_URL}/api/shoe-sales/items/${itemId}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                itemName: finalItemName,
                sku: rowSku,
                itemCode: rowItemCode,
                hsnCode: rowHsn,
                size: rowSize,
                costPrice: rowCost,
                sellingPrice: rowSelling,
                mrp: parseFloat(row.mrp) || rowSelling || 0,
                returnable: row.returnable !== undefined ? Boolean(row.returnable) : false,
                taxRateIntra: row.tax || "",
                image: row.image || "",
              }),
            });
          } else {
            const createItemRes = await fetch(`${API_URL}/api/shoe-sales/items`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                itemName: finalItemName,
                sku: rowSku,
                itemCode: rowItemCode,
                hsnCode: rowHsn,
                size: rowSize,
                costPrice: rowCost,
                sellingPrice: rowSelling,
                mrp: parseFloat(row.mrp) || rowSelling || 0,
                returnable: row.returnable !== undefined ? Boolean(row.returnable) : false,
                unit: "PCS",
                taxRateIntra: row.tax || "",
                trackInventory: true,
                // Draft bill: hidden from the Items page until the bill is completed
                ...(status === "draft" ? { awaitingBill: true } : {}),
                image: row.image || "",
                images: row.image ? [{ filename: "item-image.jpg", contentType: "image/jpeg", data: row.image }] : [],
                warehouseStocks: [{
                  warehouse: targetWarehouse,
                  openingStock: 0,
                  openingStockValue: 0,
                  stockOnHand: 0,
                  committedStock: 0,
                  availableForSale: 0,
                  physicalOpeningStock: 0,
                  physicalStockOnHand: 0,
                  physicalCommittedStock: 0,
                  physicalAvailableForSale: 0,
                }],
              }),
            });
            if (createItemRes.ok) {
              const standaloneItem = await createItemRes.json();
              itemId = standaloneItem._id || standaloneItem.id;
              itemEntry.isNew = true; // created by this bill
            }
          }
        } catch (err) {
          console.warn("Could not sync standalone item on bill save:", err);
        }

        const divisor = totalPieceCount || 1;

        processedItems.push({
          itemId: itemId,
          itemGroupId: null,
          groupName: "",
          category: row.category || "BR code",
          createdByBill: Boolean(itemEntry.isNew),
          itemName: finalItemName,
          itemDescription: row.itemDescription || "",
          image: row.image || "",
          size: rowSize,
          hsnCode: rowHsn,
          itemSku: rowSku,
          sku: rowSku,
          itemCode: rowItemCode,
          quantity: itemEntry.rowQuantity,
          stickerQuantity: itemEntry.rowStickerQuantity,
          rate: rowCost,
          sellingPrice: rowSelling,
          mrp: parseFloat(row.mrp) || rowSelling || 0,
          percentage: row.percentage || "",
          tax: row.tax || "",
          amount: (parseFloat(row.amount) || (rowCost * divisor)) / divisor,
          baseAmount: (parseFloat(row.baseAmount) || (rowCost * divisor)) / divisor,
          discountedAmount: (parseFloat(row.discountedAmount) || (rowCost * divisor)) / divisor,
          cgstAmount: (parseFloat(row.cgstAmount) || 0) / divisor,
          sgstAmount: (parseFloat(row.sgstAmount) || 0) / divisor,
          igstAmount: (parseFloat(row.igstAmount) || 0) / divisor,
          lineTaxTotal: (parseFloat(row.lineTaxTotal) || 0) / divisor,
          lineTotal: (parseFloat(row.lineTotal) || (rowCost * divisor)) / divisor,
          taxCode: row.taxCode || "",
          taxPercent: row.taxPercent || 0,
          cgstPercent: row.cgstPercent || 0,
          sgstPercent: row.sgstPercent || 0,
          igstPercent: row.igstPercent || 0,
          isInterState: row.isInterState || false,
          returnable: row.returnable !== undefined ? Boolean(row.returnable) : false,
        });
      }

      const items = processedItems.filter(Boolean);

      // Prepare bill data
      const billData = {
        vendorId: selectedVendor._id || selectedVendor.id || null,
        vendorName: vendorName,
        branch: branch,
        billNumber: billNumber,
        orderNumber: orderNumber || "",
        billDate: billDateObj,
        dueDate: dueDateObj,
        sourceOfSupply: sourceOfSupply,
        destinationOfSupply: destinationOfSupply,
        warehouse: warehouse || "",
        items: items,
        discount: {
          value: discount.value,
          type: discount.type,
        },
        applyDiscountAfterTax: applyDiscountAfterTax,
        totalTaxAmount: parseFloat(totalTaxAmount) || parseFloat(totals.totalTax) || 0,
        tdsTcsType: tdsTcsType,
        tdsTcsTax: tdsTcsTax || "",
        tdsTcsAmount: parseFloat(totals.tdsTcsAmount) || 0,
        adjustment: parseFloat(adjustment) || 0,
        subTotal: parseFloat(totals.subTotal) || 0,
        discountAmount: parseFloat(totals.discountAmount) || 0,
        totalTax: parseFloat(totals.totalTax) || 0,
        finalTotal: parseFloat(totals.finalTotal) || 0,
        attachments: attachments.map(att => {
          // Extract base64 data - handle both data URL format and plain base64
          let base64Data = att.base64 || att;
          if (typeof base64Data === "string" && base64Data.startsWith("data:")) {
            // Extract the base64 part from data URL (after the comma)
            base64Data = base64Data.split(",")[1] || base64Data;
          }
          return {
            filename: att.name || "attachment",
            contentType: att.type || "application/octet-stream",
            data: base64Data,
          };
        }),
        userId: userId,
        locCode: locCode,
        status: status, // "draft" or "completed"
        // Groups created for this bill (hidden with its new items while it's a draft)
        createdGroupIds: Object.values(newGroupsMap).filter(Boolean),
      };

      // Save to MongoDB (update existing auto-saved draft bill if one was already created)
      const effectiveBillId = activeBillIdRef.current || (isEditMode ? billId : null);
      const isUpdatingExisting = Boolean(effectiveBillId);
      const method = isUpdatingExisting ? "PUT" : "POST";
      const url = isUpdatingExisting
        ? `${API_URL}/api/purchase/bills/${effectiveBillId}`
        : `${API_URL}/api/purchase/bills`;

      const response = await fetch(url, {
        method: method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(billData),
      });

      if (!response.ok) {
        let errorMessage = isUpdatingExisting ? "Failed to update bill" : "Failed to save bill";
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorData.error || errorMessage;
        } catch (e) {
          errorMessage = `Server error: ${response.status} ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const savedBill = await response.json();
      const savedId = savedBill._id || savedBill.id;
      if (savedId) {
        activeBillIdRef.current = savedId;
        setActiveBillId(savedId);
      }
      billStatusRef.current = status;
      setBillStatus(status);
      alert(`Bill ${isEditMode ? "updated" : "saved"} successfully as ${status === "draft" ? "Draft" : "Completed"}`);
      navigate(`/purchase/bills/${savedId}`);
    } catch (error) {
      console.error("Error saving bill:", error);
      alert(error.message || "Failed to save bill. Please try again.");
    } finally {
      manualSavingRef.current = false;
      setSaving(false);
    }
  };

  // Rapid keyboard-first navigation for high-volume store billing:
  // Enter -> Next field | Shift+Enter -> Previous | ↑↓ + Enter -> Dropdown select & next
  // Ctrl+S / Alt+S / Esc→S -> Save & Complete | Alt+D -> Save Draft | Alt+N -> Add Row
  useKeyboardFormNav({
    containerRef: formContainerRef,
    onSave: () => handleSaveBill("completed"),
    onSaveDraft: () => handleSaveBill("draft"),
    onAddRow: () => handleAddNewRow(true),
    enabled:
      !saving &&
      !loadingBill &&
      !showBulkAddModal &&
      !showAddToGroupModal &&
      !showGroupItemModal &&
      !showNewTaxModal &&
      !printModalData,
    autoFocusFirst: !isEditMode,
  });

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        setAttachments(prev => [
          ...prev,
          {
            name: file.name,
            type: file.type,
            size: file.size,
            base64: uploadEvent.target.result,
          }
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        setAttachments(prev => [
          ...prev,
          {
            name: file.name,
            type: file.type,
            size: file.size,
            base64: uploadEvent.target.result,
          }
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  return (
    <div
      ref={formContainerRef}
      data-kb-form="true"
      className="invoice-page-wrapper min-h-screen bg-[#FAFAFA] text-[#212121]"
    >
      <Header title={isEditMode ? "Edit Bill" : "Add New Bill"} />
      <div className={`transition-all duration-300 ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
        {/* Clean Page Title Header */}
        <div className="bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div>
              <h1 className="text-[18px] font-semibold text-[#1B1B1B] leading-snug">
                {isEditMode ? "Edit Bill" : "New Bill"}
              </h1>
              <p className="text-[12px] text-[#8A8A8A] mt-0.5">
                Create and manage purchase bills
              </p>
            </div>
            {billStatus === "draft" && (
              <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium border bg-[#FAFAFA] border-[#E5E5E5] text-[#525252]">
                {draftSyncState === "saving" ? (
                  <>
                    <Loader2 size={12} className="animate-spin text-[#F2572B]" />
                    <span>Saving draft...</span>
                  </>
                ) : draftSyncState === "saved" ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                    <span className="text-[#15803D]">
                      Draft auto-saved ({draftSyncInfo.count} item{draftSyncInfo.count === 1 ? "" : "s"}
                      {draftSyncInfo.time ? ` · ${draftSyncInfo.time}` : ""})
                    </span>
                  </>
                ) : draftSyncState === "error" ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
                    <span className="text-[#DC2626]" title={draftSyncInfo.error}>
                      Draft sync failed
                    </span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-[#9CA3AF]" />
                    <span>Items auto-save to draft</span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => navigate("/purchase/bills")}
              className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-[10px] border border-[#E5E5E5] bg-white hover:bg-[#FAFAFA] text-[13px] font-medium text-[#F2572B] transition-colors cursor-pointer"
            >
              <X size={14} className="text-[#F2572B]" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Main Form Content */}
        <div className="p-5 md:p-6 space-y-5">
          {/* Vendor & Bill Information Card */}
          <div className="bg-white rounded-[16px] p-6 border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-5">
            <div className="text-[#F2572B] font-bold text-[11px] tracking-wider uppercase">
              VENDOR &amp; BILL INFORMATION
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
              {/* Vendor Name */}
              <div>
                <label className="rf-field-label">
                  Vendor Name <span className="text-[#EF4444]">*</span>
                </label>
                <VendorDropdown
                  value={selectedVendor}
                  autoFocus={!isEditMode}
                  onChange={(vendor) => {
                    setSelectedVendor(vendor);
                    setVendorName(vendor ? (vendor.displayName || vendor.companyName || "") : "");
                    if (vendor) {
                      const rawSource =
                        vendor.sourceOfSupply ||
                        vendor.placeOfSupply ||
                        vendor.state ||
                        vendor.billingAddress?.state ||
                        vendor.shippingAddress?.state ||
                        vendor.address?.state ||
                        "";
                      if (rawSource) {
                        setSourceOfSupply(normalizeSupplyState(rawSource));
                      }
                    }
                  }}
                  onNewVendor={() => navigate("/purchase/vendors/new")}
                />
              </div>

              {/* Bill Date */}
              <div>
                <label className="rf-field-label">
                  Bill Date <span className="text-[#EF4444]">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    placeholder="dd-MM-yyyy"
                    className="rf-input !h-[42px] !pr-10 bg-white"
                  />
                  <input
                    ref={billDateInputRef}
                    type="date"
                    tabIndex={-1}
                    data-kb-skip="true"
                    value={convertToDateInputFormat(billDate)}
                    onChange={(e) => {
                      if (e.target.value) {
                        setBillDate(convertFromDateInputFormat(e.target.value));
                      }
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 opacity-0 cursor-pointer z-10"
                  />
                  <div
                    className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#525252] hover:text-[#F2572B] pl-2.5 border-l border-[#E5E5E5]"
                    onClick={() => {
                      if (billDateInputRef.current) {
                        if (billDateInputRef.current.showPicker) {
                          billDateInputRef.current.showPicker();
                        } else {
                          billDateInputRef.current.click();
                        }
                      }
                    }}
                  >
                    <Calendar size={15} />
                  </div>
                </div>
              </div>

              {/* Bill Number */}
              <div>
                <label className="rf-field-label">
                  Bill Number <span className="text-[#EF4444]">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                    placeholder="BILL-0001"
                    className="rf-input !h-[42px] !pr-10 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const randomNum = Math.floor(1000 + Math.random() * 9000);
                      setBillNumber(`BILL-${randomNum}`);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#525252] hover:text-[#F2572B] pl-2.5 border-l border-[#E5E5E5] transition-colors cursor-pointer"
                    title="Auto-generate Bill Number"
                  >
                    <Settings size={15} />
                  </button>
                </div>
              </div>

              {/* Warehouse / Branch */}
              <div>
                <label className="rf-field-label">
                  Warehouse <span className="text-[#EF4444]">*</span>
                </label>
                <div className="relative">
                  {isAdminOrWarehouseUser ? (
                    <AppSelect
                      value={warehouse}
                      onChange={(e) => {
                        setWarehouse(e.target.value);
                        setBranch(e.target.value);
                      }}
                    >
                      {storeNameOptions(backendStores, warehouse).map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </AppSelect>
                  ) : (
                    <input
                      type="text"
                      value={warehouse}
                      readOnly
                      className="rf-input !h-[42px] bg-[#F4F4F5] text-[#525252] cursor-not-allowed"
                      title="Scoped to your store"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
              {/* Order Number */}
              <div>
                <label className="rf-field-label">
                  Order Number
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="INV-009193"
                    className="rf-input !h-[42px] !pr-10 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const randomNum = Math.floor(100000 + Math.random() * 900000);
                      setOrderNumber(`INV-${randomNum}`);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#525252] hover:text-[#F2572B] pl-2.5 border-l border-[#E5E5E5] transition-colors cursor-pointer"
                    title="Auto-generate Order Number"
                  >
                    <Settings size={15} />
                  </button>
                </div>
              </div>

              {/* Due Date */}
              <div>
                <label className="rf-field-label">
                  Due Date <span className="text-[#EF4444]">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    placeholder="dd-MM-yyyy"
                    className="rf-input !h-[42px] !pr-10 bg-white"
                  />
                  <input
                    ref={dueDateInputRef}
                    type="date"
                    tabIndex={-1}
                    data-kb-skip="true"
                    value={convertToDateInputFormat(dueDate)}
                    onChange={(e) => {
                      if (e.target.value) {
                        setDueDate(convertFromDateInputFormat(e.target.value));
                      }
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 opacity-0 cursor-pointer z-10"
                  />
                  <div
                    className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#525252] hover:text-[#F2572B] pl-2.5 border-l border-[#E5E5E5]"
                    onClick={() => {
                      if (dueDateInputRef.current) {
                        if (dueDateInputRef.current.showPicker) {
                          dueDateInputRef.current.showPicker();
                        } else {
                          dueDateInputRef.current.click();
                        }
                      }
                    }}
                  >
                    <Calendar size={15} />
                  </div>
                </div>
              </div>

              {/* Source of Supply */}
              <div>
                <label className="rf-field-label">
                  Source of Supply
                </label>
                <div className="relative">
                  <AppSelect
                    value={sourceOfSupply}
                    onChange={(e) => setSourceOfSupply(e.target.value)}
                  >
                    <option value="">Select source of supply</option>
                    {SUPPLY_STATE_OPTIONS.map((state) => (
                      <option key={state.code} value={state.value}>
                        {state.value}
                      </option>
                    ))}
                  </AppSelect>
                </div>
              </div>

              {/* Destination of Supply */}
              <div>
                <label className="rf-field-label">
                  Destination of Supply
                </label>
                <div className="relative">
                  <AppSelect
                    value={destinationOfSupply || "[KL] - Kerala"}
                    onChange={(e) => setDestinationOfSupply(e.target.value)}
                  >
                    {SUPPLY_STATE_OPTIONS.map((state) => (
                      <option key={state.code} value={state.value}>
                        {state.value}
                      </option>
                    ))}
                  </AppSelect>
                </div>
              </div>
            </div>
          </div>

          {/* Item Details Table */}
          <div className="bg-white rounded-[12px] border border-[#E5E5E5] shadow-[0_1px_2px_rgba(0,0,0,0.02)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1180px]">
                <thead className="bg-[#1B1B1B] text-white text-[11px] font-semibold tracking-wider sticky top-0 z-10 select-none">
                  <tr>
                    <th className="w-10 px-3 py-3.5 text-center whitespace-nowrap">
                      <input type="checkbox" className="h-4 w-4 rounded-[4px] border-gray-500 accent-[#F2572B] cursor-pointer" />
                    </th>
                    <th className="px-3 py-3.5 font-semibold uppercase min-w-[220px] text-left whitespace-nowrap">ITEM NAME</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-28 text-left whitespace-nowrap">CATEGORY</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-28 text-left whitespace-nowrap">ITEM CODE</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-28 text-left whitespace-nowrap">HSN CODE</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-28 text-center whitespace-nowrap">QUANTITY</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-28 text-center whitespace-nowrap">STICKER QTY</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-36 text-left whitespace-nowrap">TAX</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-28 text-left whitespace-nowrap">COST PRICE</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-24 text-center whitespace-nowrap">PERCENTAGE</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-28 text-left whitespace-nowrap">SELLING PRICE</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-28 text-left whitespace-nowrap">MRP</th>
                    <th className="px-3 py-3.5 font-semibold uppercase w-28 text-center whitespace-nowrap">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0] bg-white">
                {tableRows.map((row) => {
                  const mrpNum = parseFloat(row.mrp);
                  const hasValidMrp =
                    row.mrp !== undefined &&
                    row.mrp !== null &&
                    String(row.mrp).trim() !== "" &&
                    !isNaN(mrpNum) &&
                    mrpNum > 0;
                  const pieceCodes = getPieceCodesForRow(row);
                  const qtyNum = Math.max(1, Math.round(parseFloat(row.quantity) || 1));
                  const stickerQtyNum = getStickerQty(row);

                  return (
                    <tr key={row.id} className="hover:bg-gray-50/60 transition-colors">
                      {/* Checkbox */}
                      <td className="px-3 py-3 text-center align-top pt-4.5">
                        <input type="checkbox" className="rounded-none border-gray-300 text-purple-600 focus:ring-purple-500" />
                      </td>

                      {/* Item Name */}
                      <td className="px-3 py-3 align-top">
                        <div className="flex items-start gap-2">
                          {/* Item Image Upload Box (Max 10MB) */}
                          <div className="relative group w-8 h-8 rounded-none bg-gray-100 hover:bg-gray-200 border border-gray-200 flex items-center justify-center text-gray-400 shrink-0 cursor-pointer overflow-hidden transition-colors">
                            {row.image || row.itemData?.image || row.itemData?.images?.[0]?.url ? (
                              <>
                                <img
                                  src={row.image || row.itemData?.image || row.itemData?.images?.[0]?.url}
                                  alt={row.item || "item"}
                                  className="w-full h-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleUpdateRow(row.id, "image", null);
                                  }}
                                  className="absolute inset-0 bg-black/60 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-xs"
                                  title="Remove image"
                                >
                                  <X size={13} />
                                </button>
                              </>
                            ) : (
                              <label className="w-full h-full flex items-center justify-center cursor-pointer" title="Upload Item Image (Max 10MB)">
                                <ImageIcon size={16} className="text-gray-400 group-hover:text-purple-600 transition-colors" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    if (file.size > 10 * 1024 * 1024) {
                                      alert(`Image size must be less than 10MB. Selected file is ${(file.size / (1024 * 1024)).toFixed(2)}MB.`);
                                      e.target.value = "";
                                      return;
                                    }
                                    const reader = new FileReader();
                                    reader.onload = (loadEvt) => {
                                      handleUpdateRow(row.id, "image", loadEvt.target.result);
                                    };
                                    reader.readAsDataURL(file);
                                  }}
                                />
                              </label>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <ItemDropdown
                              rowId={row.id}
                              value={row.itemData || row.item}
                              description={row.itemDescription || ""}
                              onDescriptionChange={(desc) => handleUpdateRow(row.id, "itemDescription", desc)}
                              onChange={(value) => handleUpdateRow(row.id, "item", value)}
                              onNewItem={() => navigate("/shoe-sales/items/new")}
                              onOpenGroupModal={() => handleOpenGroupItemModal(row)}
                              warehouse={warehouse}
                            />
                            {pieceCodes.length > 0 && (
                              <div className="mt-1 space-y-1">
                                {pieceCodes.length === 1 ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <div className="text-[11px] font-semibold text-purple-700 bg-purple-50/90 border border-purple-200/80 px-2 py-0.5 inline-flex items-center gap-1.5 shadow-2xs">
                                      <Barcode size={12} className="text-purple-600" />
                                      <span className="text-gray-500 font-normal">SKU:</span>
                                      <span className="font-mono tracking-wide">{pieceCodes[0]}</span>
                                    </div>
                                    {(qtyNum > 1 || stickerQtyNum !== qtyNum) && (
                                      <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5">
                                        {qtyNum} unit{qtyNum === 1 ? "" : "s"} · {stickerQtyNum} sticker{stickerQtyNum === 1 ? "" : "s"}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {pieceCodes.map((code, pIdx) => (
                                      <div
                                        key={`${row.id}-sku-${pIdx}`}
                                        className="text-[11px] font-semibold text-purple-700 bg-purple-50/90 border border-purple-200/80 px-2 py-0.5 inline-flex items-center gap-1 shadow-2xs"
                                        title={`Piece ${pIdx + 1} of ${pieceCodes.length} (SKU: ${code})`}
                                      >
                                        <Barcode size={11} className="text-purple-600" />
                                        <span className="text-gray-400 font-normal text-[10px]">#{pIdx + 1}:</span>
                                        <span className="font-mono tracking-wide">{code}</span>
                                      </div>
                                    ))}
                                    <button
                                      type="button"
                                      onClick={() => handleSplitRow(row.id)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-none cursor-pointer transition-colors shadow-2xs"
                                      title={`Split this Qty ${pieceCodes.length} item into ${pieceCodes.length} separate rows of Qty 1 each`}
                                    >
                                      <Scissors size={11} className="text-blue-600" />
                                      <span>Split into {pieceCodes.length} Rows</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                            {(row.pendingGroup || row.groupName || row.itemData?.groupName) && (
                              <div className="text-[10px] text-purple-700 bg-purple-50 border border-purple-200 px-1.5 py-0.5 mt-1 flex items-center justify-between gap-1">
                                <span className="flex items-center gap-1 font-medium">
                                  <Layers size={10} />
                                  <span>
                                    {row.pendingGroup?.option === "new"
                                      ? `New Group: ${row.pendingGroup?.name}`
                                      : `Group: ${row.groupName || row.pendingGroup?.groupName || row.itemData?.groupName}`}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleUpdateRow(row.id, "pendingGroup", null);
                                    handleUpdateRow(row.id, "groupName", "");
                                    handleUpdateRow(row.id, "itemGroupId", null);
                                  }}
                                  className="text-gray-400 hover:text-red-500 font-bold ml-1 cursor-pointer leading-none"
                                  title="Remove group link"
                                >
                                  ×
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="px-3 py-3 align-top w-32">
                        <div className="relative w-full">
                          <AppSelect
                            value={row.category || "BR code"}
                            onChange={(e) => handleUpdateRow(row.id, "category", e.target.value)}
                            className="w-full h-8 rounded-none border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600 appearance-none cursor-pointer pr-6"
                          >
                            <option value="BR code">BR code</option>
                            <option value="QR code">QR code</option>
                          </AppSelect>
                          
                        </div>
                        <label className="inline-flex items-center gap-1.5 mt-1.5 px-1.5 py-0.5 bg-slate-50 border border-slate-200 text-[10px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer select-none transition-colors whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={Boolean(row.returnable)}
                            onChange={(e) => handleUpdateRow(row.id, "returnable", e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-purple-600 focus:ring-purple-500 cursor-pointer accent-purple-600"
                          />
                          <span>Returnable</span>
                        </label>
                      </td>

                      {/* Item Code */}
                      <td className="px-3 py-3 align-top">
                        <input
                          type="text"
                          placeholder="Item Code"
                          value={row.itemCode !== undefined ? row.itemCode : (row.itemData?.itemCode || row.itemData?.sku || "")}
                          onChange={(e) => handleUpdateRow(row.id, "itemCode", e.target.value)}
                          className="w-full h-8 rounded-none border border-gray-200 bg-white px-2.5 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                      </td>

                      {/* HSN Code */}
                      <td className="px-3 py-3 align-top">
                        <input
                          type="text"
                          placeholder="HSN Code"
                          value={row.itemData?.hsnCode || row.hsnCode || ""}
                          onChange={(e) => handleUpdateRow(row.id, "hsnCode", e.target.value)}
                          className="w-full h-8 rounded-none border border-gray-200 bg-white px-2.5 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                      </td>

                      {/* Quantity with Stepper */}
                      <td className="px-3 py-3 align-top">
                        <div className="flex items-center justify-center border border-gray-200 rounded-none h-8 bg-white px-1">
                          <button
                            type="button"
                            onClick={() => {
                              const current = parseFloat(row.quantity) || 0;
                              if (current > 1) {
                                handleUpdateRow(row.id, "quantity", (current - 1).toString());
                              }
                            }}
                            className="w-5 h-5 flex items-center justify-center text-gray-500 hover:text-gray-900 text-xs font-semibold cursor-pointer"
                          >
                            −
                          </button>
                          <input
                            type="text"
                            value={row.quantity}
                            onChange={(e) => handleUpdateRow(row.id, "quantity", e.target.value)}
                            className="w-8 text-center text-xs font-medium text-gray-900 border-none outline-none focus:ring-0 p-0"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const current = parseFloat(row.quantity) || 0;
                              handleUpdateRow(row.id, "quantity", (current + 1).toString());
                            }}
                            className="w-5 h-5 flex items-center justify-center text-gray-500 hover:text-gray-900 text-xs font-semibold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </td>

                      {/* Sticker Quantity with Stepper (controls how many stickers print) */}
                      <td className="px-3 py-3 align-top">
                        <div
                          className="flex items-center justify-center border border-gray-200 rounded-none h-8 bg-white px-1"
                          title="Number of stickers to print for this item (independent of item quantity)"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              const current = getStickerQty(row);
                              if (current > 0) {
                                handleUpdateRow(row.id, "stickerQuantity", String(current - 1));
                              }
                            }}
                            className="w-5 h-5 flex items-center justify-center text-gray-500 hover:text-gray-900 text-xs font-semibold cursor-pointer"
                          >
                            −
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={row.stickerQuantity !== undefined && row.stickerQuantity !== null ? row.stickerQuantity : "1"}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/[^0-9]/g, "");
                              handleUpdateRow(row.id, "stickerQuantity", cleaned);
                            }}
                            onBlur={() => {
                              if (row.stickerQuantity === "" || row.stickerQuantity === undefined || row.stickerQuantity === null) {
                                handleUpdateRow(row.id, "stickerQuantity", "1");
                              }
                            }}
                            aria-label="Sticker Quantity"
                            className="w-8 text-center text-xs font-medium text-gray-900 border-none outline-none focus:ring-0 p-0"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const current = getStickerQty(row);
                              handleUpdateRow(row.id, "stickerQuantity", String(current + 1));
                            }}
                            className="w-5 h-5 flex items-center justify-center text-gray-500 hover:text-gray-900 text-xs font-semibold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </td>

                      {/* Tax */}
                      <td className="px-3 py-3 align-top min-w-[140px]">
                        <div className="relative w-full">
                          <AppSelect
                            value={row.tax || ""}
                            onChange={(e) => handleUpdateRow(row.id, "tax", e.target.value)}
                            className={`w-full h-8 rounded-none border border-gray-200 bg-white px-2.5 py-1 text-xs focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600 appearance-none cursor-pointer pr-7 ${
                              row.tax ? "text-gray-900 font-medium" : "text-gray-400"
                            }`}
                          >
                            <option value="" className="text-gray-400">Select Tax</option>
                            <optgroup label="TAX GROUP">
                              {taxOptions.map((tax) => (
                                <option key={tax.id} value={tax.id} className="text-gray-900">
                                  {tax.display || tax.name}
                                </option>
                              ))}
                            </optgroup>
                            {nonTaxableOptions && nonTaxableOptions.length > 0 && (
                              <optgroup label="NON-TAXABLE">
                                {nonTaxableOptions.map((opt) => (
                                  <option key={opt.id} value={opt.id} className="text-gray-900">
                                    {opt.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </AppSelect>
                          
                        </div>
                      </td>

                      {/* Cost Price */}
                      <td className="px-3 py-3 align-top">
                        <input
                          type="text"
                          placeholder="0.00"
                          value={row.rate}
                          onChange={(e) => handleUpdateRow(row.id, "rate", e.target.value)}
                          className="w-full h-8 rounded-none border border-gray-200 bg-white px-2.5 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                      </td>

                      {/* Percentage */}
                      <td className="px-3 py-3 align-top w-24">
                        <input
                          type="text"
                          placeholder="%"
                          value={row.percentage !== undefined && row.percentage !== null ? row.percentage : ""}
                          onChange={(e) => handleUpdateRow(row.id, "percentage", e.target.value)}
                          className="w-full h-8 rounded-none border border-gray-200 bg-white px-2.5 text-xs text-gray-900 text-center focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                      </td>

                      {/* Selling Price */}
                      <td className="px-3 py-3 align-top">
                        <input
                          type="text"
                          placeholder="0.00"
                          value={row.sellingPrice !== undefined ? row.sellingPrice : ""}
                          onChange={(e) => handleUpdateRow(row.id, "sellingPrice", e.target.value)}
                          className="w-full h-8 rounded-none border border-gray-200 bg-white px-2.5 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                      </td>

                      {/* MRP */}
                      <td className="px-3 py-3 align-top">
                        <input
                          type="text"
                          data-kb-custom-enter="true"
                          placeholder="0.00 *"
                          value={row.mrp !== undefined && row.mrp !== null ? row.mrp : ""}
                          onChange={(e) => handleUpdateRow(row.id, "mrp", e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              e.stopPropagation();
                              if (e.shiftKey) {
                                focusNextField(e.target, formContainerRef.current, -1);
                                return;
                              }
                              // Immediately add/sync this entered item to the current draft bill
                              flushDraftAutoSave(tableRows);
                              const currentMrp = parseFloat(row.mrp);
                              if (row.mrp === undefined || row.mrp === null || String(row.mrp).trim() === "" || isNaN(currentMrp) || currentMrp <= 0) {
                                showTagToast("Please enter a valid MRP before printing", "error");
                                return;
                              }
                              // Direct instant native thermal print based on stickerQuantity
                              handleDirectNativeThermalPrint(row, null, true);
                              const rowIdx = tableRows.findIndex((r) => r.id === row.id);
                              const isLastRow = rowIdx === tableRows.length - 1;
                              if (isLastRow) {
                                handleAddNewRow(true);
                              } else {
                                const nextRowId = tableRows[rowIdx + 1]?.id;
                                const nextInput = formContainerRef.current?.querySelector(`[data-bill-row-first="${nextRowId}"]`);
                                if (nextInput) focusAndSelectField(nextInput);
                              }
                            }
                          }}
                          className="w-full h-8 rounded-none border border-gray-200 bg-white px-2.5 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                      </td>

                      {/* Actions */}
                      <td className="px-3 py-3 align-top pt-3.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDirectNativeThermalPrint(row, null, true)}
                            disabled={!hasValidMrp || stickerQtyNum <= 0}
                            className="w-8 h-8 rounded-[8px] bg-[#ECFDF5] text-[#059669] hover:bg-[#D1FAE5] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer"
                            title={
                              stickerQtyNum <= 0
                                ? "Sticker Qty is 0"
                                : `Print ${stickerQtyNum} sticker${stickerQtyNum === 1 ? "" : "s"}`
                            }
                          >
                            <Printer size={14} />
                          </button>
                          {qtyNum > 1 && (
                            <button
                              type="button"
                              onClick={() => handleSplitRow(row.id)}
                              className="w-8 h-8 rounded-[8px] bg-[#EFF6FF] text-[#2563EB] hover:bg-[#DBEAFE] flex items-center justify-center transition-colors cursor-pointer"
                              title={`Split this Qty ${qtyNum} item into ${qtyNum} separate rows`}
                            >
                              <Scissors size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenAddToGroup(row)}
                            className="w-8 h-8 rounded-[8px] bg-[#FDE3D9] text-[#F2572B] hover:bg-[#FCCAB9] flex items-center justify-center transition-colors cursor-pointer"
                            title="Add to Item Group"
                          >
                            <Plus size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="w-8 h-8 rounded-[8px] bg-[#FEE2E2]/70 text-[#EF4444] hover:bg-[#FEE2E2] flex items-center justify-center transition-colors cursor-pointer"
                            title="Delete Row"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Bottom Action Buttons */}
          <div className="p-4 bg-white flex items-center gap-3 border-t border-[#F0F0F0]">
            <button
              type="button"
              onClick={() => handleAddNewRow(true)}
              className="h-[38px] px-4 inline-flex items-center gap-1.5 justify-center rounded-[10px] bg-[#F4F4F5] hover:bg-[#E5E5E5] text-[#212121] text-[13px] font-medium transition-colors cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Row</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowBulkAddModal(true);
                fetchBulkItems();
              }}
              className="h-[38px] px-4 inline-flex items-center gap-1.5 justify-center rounded-[10px] bg-[#F4F4F5] hover:bg-[#E5E5E5] text-[#212121] text-[13px] font-medium transition-colors cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Bulk Items</span>
            </button>
          </div>
        </div>

        {/* Bottom 2-Column Section: Attachments & Bill Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Attach File(s) to Bill */}
          <div className="lg:col-span-7 space-y-2.5">
            <label className="rf-field-label">
              Attach File (s) to Bill
            </label>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className="border-2 border-dashed border-[#E5E5E5] rounded-[16px] bg-white p-8 flex flex-col items-center justify-center text-center min-h-[290px]"
            >
              <UploadCloud size={44} className="text-[#D4D4D8] stroke-1 mb-2.5" />
              <p className="text-[14px] font-semibold text-[#1B1B1B] mb-1">
                Drag image (s) here or browse images
              </p>
              <p className="text-[12px] text-[#8A8A8A] mb-5 max-w-sm leading-relaxed">
                You can add up to 15 images, each not exceeding 5MB in size and 7000x7000 pixels resolution.
              </p>
              
              <label className="cursor-pointer">
                <input
                  type="file"
                  multiple
                  accept="image/*,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <span className="rf-btn-primary inline-flex items-center justify-center !h-[38px] !px-5 !text-[13px]">
                  Upload File
                </span>
              </label>

              {/* Attachment previews */}
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2.5 mt-4 justify-center">
                  {attachments.map((att, i) => (
                    <div key={i} className="relative group rounded-[10px] border border-[#E5E5E5] p-1 bg-white shadow-xs">
                      {att.base64 ? (
                        <img src={att.base64} alt="attachment" className="w-12 h-12 object-cover rounded-[8px]" />
                      ) : (
                        <div className="w-12 h-12 flex items-center justify-center bg-[#F4F4F5] rounded-[8px] text-[10px] text-[#525252] truncate px-1">
                          {att.name || "File"}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setAttachments(attachments.filter((_, idx) => idx !== i))}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-[#EF4444] text-white rounded-full flex items-center justify-center text-[10px] cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Bill Summary */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-[16px] p-6 border border-[#E5E5E5] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-4">
              <div className="text-[#F2572B] font-bold text-[11px] tracking-wider uppercase mb-1">
                BILL SUMMARY
              </div>

              {/* Sub Total */}
              <div className="flex items-center justify-between text-[14px] py-0.5">
                <span className="font-semibold text-[#1B1B1B]">Sub Total</span>
                <span className="font-semibold text-[#1B1B1B] tabular-nums">₹ {totals.subTotal}</span>
              </div>

              {/* Discount */}
              <div className="space-y-2 py-0.5">
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="font-medium text-[#212121] shrink-0">Discount</span>
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex h-[38px] rounded-[10px] border border-[#E5E5E5] bg-white overflow-hidden focus-within:border-[#F2572B]">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={discount.value}
                        onChange={(e) => {
                          // numbers and one decimal point only
                          const v = e.target.value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
                          setDiscount({ ...discount, value: v });
                        }}
                        onBlur={() => { if (discount.value === "" || discount.value === ".") setDiscount({ ...discount, value: "0" }); }}
                        placeholder="0"
                        aria-label="Discount value"
                        className="w-[84px] h-full px-3 text-[13px] text-right text-[#212121] placeholder:text-[#A1A1AA] focus:outline-none bg-transparent"
                      />
                      <div className="flex border-l border-[#E5E5E5]" role="group" aria-label="Discount type">
                        {["%", "₹"].map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setDiscount({ ...discount, type: t })}
                            aria-pressed={discount.type === t}
                            className={`w-[36px] h-full text-[13px] font-semibold transition-colors cursor-pointer ${
                              discount.type === t ? "bg-[#F2572B] text-white" : "bg-white text-[#525252] hover:bg-[#FAFAFA]"
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                    <span className="min-w-[88px] text-right text-[13px] font-medium tabular-nums text-[#DC2626] whitespace-nowrap">
                      {parseFloat(totals.discountAmount) > 0 ? `- ₹ ${totals.discountAmount}` : "₹ 0.00"}
                    </span>
                  </div>
                </div>
                {discount.type === "%" && parseFloat(discount.value) > 100 && (
                  <p className="text-[11px] text-[#DC2626] text-right">A discount can't be more than 100% — capped at the sub total.</p>
                )}
                {discount.type === "₹" && parseFloat(discount.value) > parseFloat(totals.subTotal || 0) && parseFloat(totals.subTotal || 0) > 0 && (
                  <p className="text-[11px] text-[#DC2626] text-right">Discount is more than the sub total — capped at ₹ {totals.subTotal}.</p>
                )}
                <label className="flex items-center justify-end gap-2 text-[12px] text-[#525252] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applyDiscountAfterTax}
                    onChange={(e) => setApplyDiscountAfterTax(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#F2572B] cursor-pointer"
                  />
                  Apply discount after tax
                </label>
              </div>

              {/* Total Tax Amount */}
              <div className="flex items-center justify-between text-[13px] py-0.5">
                <div className="flex flex-col text-[13px] font-medium text-[#212121] leading-tight">
                  <span>Total</span>
                  <span>Tax Amount</span>
                </div>
                <div className="flex items-center gap-2 flex-1 max-w-[260px] ml-4">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={totalTaxAmount || (totals.calculatedTotalTax > 0 ? totals.calculatedTotalTax : "")}
                      onChange={(e) => setTotalTaxAmount(e.target.value)}
                      className="w-full h-[38px] rounded-[10px] border border-[#E5E5E5] bg-white px-3 text-[13px] text-right text-[#212121] placeholder:text-[#A1A1AA] focus:border-[#F2572B] focus:outline-none pr-10"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#8A8A8A] font-normal pointer-events-none">INR</span>
                  </div>
                  <button
                    type="button"
                    className="w-[38px] h-[38px] rounded-[10px] bg-[#FDE3D9] border border-[#FCCAB9] flex items-center justify-center text-[#F2572B] hover:bg-[#FCCAB9] transition-colors shrink-0 cursor-pointer"
                    title="Edit tax amount"
                  >
                    <Pencil size={14} className="text-[#F2572B]" />
                  </button>
                </div>
              </div>

              {/* TDS / TCS Radios */}
              <div className="flex items-center gap-6 py-0.5">
                <label className="flex items-center gap-2 text-[13px] font-medium text-[#525252] cursor-pointer">
                  <input
                    type="radio"
                    name="tdsTcsType"
                    value="TDS"
                    checked={tdsTcsType === "TDS"}
                    onChange={(e) => {
                      setTdsTcsType(e.target.value);
                      setTdsTcsTax("");
                    }}
                    className="w-4 h-4 accent-[#F2572B] cursor-pointer"
                  />
                  <span>TDS</span>
                </label>
                <label className="flex items-center gap-2 text-[13px] font-medium text-[#525252] cursor-pointer">
                  <input
                    type="radio"
                    name="tdsTcsType"
                    value="TCS"
                    checked={tdsTcsType === "TCS"}
                    onChange={(e) => {
                      setTdsTcsType(e.target.value);
                      setTdsTcsTax("");
                    }}
                    className="w-4 h-4 accent-[#F2572B] cursor-pointer"
                  />
                  <span>TCS</span>
                </label>
              </div>

              {/* Select a Tax */}
              <div className="relative py-0.5">
                <AppSelect
                  value={tdsTcsTax}
                  onChange={(e) => {
                    setTdsTcsTax(e.target.value);
                    if (!tdsTcsType && e.target.value) {
                      setTdsTcsType("TDS");
                    }
                  }}
                >
                  <option value="">Select a Tax</option>
                  {(tdsTcsType === "TCS" ? taxOptions : tdsOptions).map((tax) => (
                    <option key={tax.id} value={tax.id}>
                      {tax.display || tax.name}
                    </option>
                  ))}
                </AppSelect>
              </div>

              {/* Adjustment */}
              <div className="flex items-center justify-between text-[13px] py-0.5">
                <span className="font-medium text-[#212121]">Adjustment</span>
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={adjustment}
                    onChange={(e) => setAdjustment(e.target.value)}
                    placeholder="0.00"
                    className="w-[155px] h-[38px] rounded-[10px] border border-[#E5E5E5] bg-white px-3 text-[13px] text-right text-[#212121] placeholder:text-[#A1A1AA] focus:border-[#F2572B] focus:outline-none"
                  />
                  <span className="text-[13px] text-[#8A8A8A] w-12 text-right tabular-nums">{totals.adjustmentAmount}</span>
                </div>
              </div>

              {/* Divider */}
              <div className="border-t border-[#F0F0F0] my-4"></div>

              {/* Total */}
              <div className="flex items-center justify-between py-1">
                <span className="font-semibold text-[#1B1B1B] text-[15px]">Total</span>
                <span className="font-bold text-[18px] text-[#1B1B1B] tabular-nums">₹ {totals.finalTotal}</span>
              </div>

              {/* Save Buttons */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleSaveBill("draft")}
                  disabled={saving}
                  className="rf-btn-cancel !h-[42px] !text-[13px] w-full flex items-center justify-center disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save as Draft"}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveBill("completed")}
                  disabled={saving}
                  className="rf-btn-primary !h-[42px] !text-[13px] w-full flex items-center justify-center disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save & Complete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* New Tax Modal */}
      {showNewTaxModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm px-4">
          <div className="relative w-full max-w-md rounded-none border border-[#e1e5f5] bg-white shadow-[0_25px_80px_-45px_rgba(15,23,42,0.35)]">
            <div className="flex items-center justify-between border-b border-[#e7ebf8] px-6 py-4">
              <h2 className="text-lg font-semibold text-[#1f2937]">New Tax</h2>
              <button
                onClick={() => {
                  setShowNewTaxModal(false);
                  setNewTax({ name: "", rate: "", type: "" });
                }}
                className="rounded-none p-1.5 text-[#9ca3af] hover:bg-[#f1f5f9] hover:text-[#475569] transition-colors"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <div className="px-6 py-5 space-y-5">
              <div>
                <Label required>Tax Name</Label>
                <Input
                  placeholder=""
                  value={newTax.name}
                  onChange={(e) => setNewTax({ ...newTax, name: e.target.value })}
                />
              </div>
              <div>
                <Label required>Rate (%)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    placeholder=""
                    value={newTax.rate}
                    onChange={(e) => setNewTax({ ...newTax, rate: e.target.value })}
                    className="flex-1"
                  />
                  <div className="rounded-none border border-[#d7dcf5] bg-white px-3 py-2.5 text-sm text-[#64748b]">
                    %
                  </div>
                </div>
              </div>
              <div>
                <Label>Tax Type</Label>
                <Select
                  value={newTax.type}
                  onChange={(e) => setNewTax({ ...newTax, type: e.target.value })}
                >
                  <option value="">Select a Tax Type</option>
                  <option value="GST">GST</option>
                  <option value="VAT">VAT</option>
                  <option value="Sales Tax">Sales Tax</option>
                  <option value="Other">Other</option>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-[#e7ebf8] px-6 py-4 bg-[#fafbff]">
              <button
                onClick={() => {
                  setShowNewTaxModal(false);
                  setNewTax({ name: "", rate: "", type: "" });
                }}
                className="rounded-none border border-[#d7dcf5] bg-white px-5 py-2.5 text-sm font-medium text-[#475569] hover:bg-[#f8fafc] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveNewTax}
                className="rounded-none border border-[#d7dcf5] bg-white px-5 py-2.5 text-sm font-semibold text-[#475569] hover:bg-[#f8fafc] transition-colors shadow-sm"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Item to Group Modal */}
      {showAddToGroupModal && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white rounded-none border border-gray-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#181920] text-white">
              <div className="flex items-center gap-2">
                <Layers size={16} className="text-purple-400" />
                <h3 className="text-sm font-semibold tracking-wide">Add Item to Group</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddToGroupModal(false)}
                className="text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 space-y-4">
              {/* Product Details Preview */}
              <div className="bg-gray-50 border border-gray-200 p-3 space-y-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                    Item / Product Name
                  </label>
                  <input
                    type="text"
                    value={groupModalItemName}
                    onChange={(e) => setGroupModalItemName(e.target.value)}
                    placeholder="Enter item name"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-gray-200 text-gray-900 focus:border-purple-600 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] text-gray-600 pt-1 border-t border-gray-200">
                  <div><span className="font-semibold text-gray-500">SKU:</span> {activeGroupRow?.sku || activeGroupRow?.itemData?.sku || "—"}</div>
                  <div><span className="font-semibold text-gray-500">HSN:</span> {activeGroupRow?.hsnCode || activeGroupRow?.itemData?.hsnCode || "—"}</div>
                  <div><span className="font-semibold text-gray-500">Size:</span> {activeGroupRow?.size || "—"}</div>
                </div>
              </div>

              {/* Option Selector: Existing Group vs New Group */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-2">
                  Choose Item Group Option
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGroupOption("existing")}
                    className={`h-9 px-3 text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      groupOption === "existing"
                        ? "bg-purple-50 border-purple-600 text-purple-700 font-semibold"
                        : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <Layers size={13} />
                    <span>Existing Group</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupOption("new")}
                    className={`h-9 px-3 text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      groupOption === "new"
                        ? "bg-purple-50 border-purple-600 text-purple-700 font-semibold"
                        : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <Plus size={13} />
                    <span>Create New Group</span>
                  </button>
                </div>
              </div>

              {/* Existing Group Selection */}
              {groupOption === "existing" && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-gray-700">
                      Select Existing Group <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={fetchExistingGroups}
                      disabled={loadingGroups}
                      className="text-[11px] text-purple-600 hover:text-purple-800 flex items-center gap-1 cursor-pointer"
                      title="Refresh groups list"
                    >
                      <RotateCw size={11} className={loadingGroups ? "animate-spin" : ""} />
                      <span>Refresh</span>
                    </button>
                  </div>
                  {loadingGroups ? (
                    <div className="text-xs text-gray-500 py-2.5 px-3 bg-gray-50 border border-gray-200 flex items-center gap-2">
                      <RotateCw size={12} className="animate-spin text-purple-600" />
                      <span>Loading item groups...</span>
                    </div>
                  ) : existingGroups.length === 0 ? (
                    <div className="text-xs text-amber-700 bg-amber-50 p-2.5 border border-amber-200 flex flex-col gap-1.5">
                      <span>No existing item groups found.</span>
                      <button
                        type="button"
                        onClick={() => setGroupOption("new")}
                        className="text-left font-semibold text-purple-700 hover:underline cursor-pointer"
                      >
                        + Click here to create a new group
                      </button>
                    </div>
                  ) : (
                    <div className="relative">
                      <AppSelect
                        value={selectedGroupId}
                        onChange={(e) => setSelectedGroupId(e.target.value)}
                        className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none appearance-none cursor-pointer pr-8"
                      >
                        <option value="">-- Choose an Item Group ({existingGroups.length} available) --</option>
                        {existingGroups.map((group) => {
                          const gId = group._id || group.id;
                          const count = typeof group.items === "number" 
                            ? group.items 
                            : (Array.isArray(group.items) ? group.items.length : (Array.isArray(group.itemsList) ? group.itemsList.length : 0));
                          const skuText = group.sku ? ` [${group.sku}]` : "";
                          const countText = count > 0 ? ` (${count} items)` : " (0 items)";
                          return (
                            <option key={gId} value={gId}>
                              {group.name}{skuText}{countText}
                            </option>
                          );
                        })}
                      </AppSelect>
                      
                    </div>
                  )}
                </div>
              )}

              {/* Create New Group Inputs */}
              {groupOption === "new" && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">
                      New Item Group Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      placeholder="e.g. Formal Shoes Group"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">
                      Unit
                    </label>
                    <input
                      type="text"
                      value={newGroupUnit}
                      onChange={(e) => setNewGroupUnit(e.target.value)}
                      placeholder="PCS, PAIRS, etc."
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
                    />
                  </div>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={handleCreateGroupOnly}
                      disabled={savingGroup || !newGroupName.trim()}
                      className="w-full h-8 px-3 text-xs font-medium border border-purple-200 text-purple-700 bg-purple-50 hover:bg-purple-100 disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={13} />
                      <span>{savingGroup ? "Creating..." : "Save Group & Switch to Existing"}</span>
                    </button>
                    <p className="text-[10px] text-gray-500 mt-1 text-center">
                      Saves this group to the database and selects it in Existing Groups.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowAddToGroupModal(false)}
                className="h-8 px-4 text-xs font-medium text-gray-600 hover:text-gray-900 bg-white border border-gray-200 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAddToGroup}
                disabled={savingGroup}
                className="h-8 px-4 text-xs font-medium text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                {savingGroup ? "Adding..." : "Add to Group"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Group Item (Batch Add) Modal */}
      {showGroupItemModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-4">
          <div className="relative w-full max-w-2xl rounded-none bg-white shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 bg-purple-600 text-white">
              <div className="flex items-center gap-2">
                <Layers size={18} />
                <h2 className="text-base font-semibold">Group Item - Bulk Row Generator</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGroupItemModal(false)}
                className="text-white hover:bg-white/20 p-1.5 rounded-none transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5 flex-1">
              {/* Group Type Toggle */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-2">Item Group Choice</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setGroupModalBatchOption("existing")}
                    className={`h-9 px-4 text-xs font-medium border flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      groupModalBatchOption === "existing"
                        ? "bg-purple-50 border-purple-600 text-purple-700 font-semibold"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    Select Existing Group
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupModalBatchOption("new")}
                    className={`h-9 px-4 text-xs font-medium border flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      groupModalBatchOption === "new"
                        ? "bg-purple-50 border-purple-600 text-purple-700 font-semibold"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <Plus size={14} />
                    Create New Group
                  </button>
                </div>
              </div>

              {/* Existing Group Selector */}
              {groupModalBatchOption === "existing" && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-gray-700">
                      Select Existing Group <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={fetchExistingGroups}
                      className="text-[11px] text-purple-600 hover:text-purple-800 flex items-center gap-1 cursor-pointer font-medium"
                    >
                      <RotateCw size={11} className={loadingGroups ? "animate-spin" : ""} />
                      Refresh
                    </button>
                  </div>
                  {loadingGroups ? (
                    <div className="h-9 px-3 border border-gray-200 bg-gray-50 flex items-center text-xs text-gray-500">
                      Loading item groups...
                    </div>
                  ) : existingGroups.length === 0 ? (
                    <div className="p-3 border border-amber-200 bg-amber-50 text-xs text-amber-800 flex items-center justify-between">
                      <span>No item groups found.</span>
                      <button
                        type="button"
                        onClick={() => setGroupModalBatchOption("new")}
                        className="text-purple-700 font-semibold underline hover:text-purple-900"
                      >
                        Create New
                      </button>
                    </div>
                  ) : (
                    <AppSelect
                      value={groupModalBatchGroupId}
                      onChange={(e) => {
                        const gid = e.target.value;
                        setGroupModalBatchGroupId(gid);
                        const selectedG = existingGroups.find((g) => (g._id || g.id) === gid);
                        if (selectedG && !groupModalBatchItemName) {
                          setGroupModalBatchItemName(selectedG.name || "");
                        }
                      }}
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-pointer"
                    >
                      <option value="">-- Choose an Item Group --</option>
                      {existingGroups.map((g) => {
                        const gId = g._id || g.id;
                        const count = Array.isArray(g.items) ? g.items.length : (typeof g.items === "number" ? g.items : 0);
                        return (
                          <option key={gId} value={gId}>
                            {g.name} ({count} items, {g.unit || "PCS"})
                          </option>
                        );
                      })}
                    </AppSelect>
                  )}
                </div>
              )}

              {/* New Group Fields */}
              {groupModalBatchOption === "new" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">
                      New Group Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={groupModalBatchNewName}
                      onChange={(e) => {
                        setGroupModalBatchNewName(e.target.value);
                        if (!groupModalBatchItemName) {
                          setGroupModalBatchItemName(e.target.value);
                        }
                      }}
                      placeholder="e.g. Ring Collection 2026"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">Group Unit</label>
                    <input
                      type="text"
                      value={groupModalBatchUnit}
                      onChange={(e) => setGroupModalBatchUnit(e.target.value)}
                      placeholder="PCS, BOX, PRS"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600 uppercase"
                    />
                  </div>
                </div>
              )}

              {/* Item Details Section */}
              <div className="border-t border-gray-100 pt-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">
                      Item Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={groupModalBatchItemName}
                      onChange={(e) => setGroupModalBatchItemName(e.target.value)}
                      placeholder="e.g. Diamond Ring Gold"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">
                      HSN Code
                    </label>
                    <input
                      type="text"
                      value={groupModalBatchHsn}
                      onChange={(e) => setGroupModalBatchHsn(e.target.value)}
                      placeholder="e.g. 711319"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">
                      Quantity (Number of Items) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={groupModalBatchQuantity}
                      onChange={(e) => setGroupModalBatchQuantity(e.target.value)}
                      placeholder="10"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600 font-semibold text-purple-700"
                    />
                    <p className="text-[10px] text-gray-500 mt-1">Generates this number of individual rows (each Qty 1.00)</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">
                      Tax Rate
                    </label>
                    <AppSelect
                      value={groupModalBatchTax}
                      onChange={(e) => setGroupModalBatchTax(e.target.value)}
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-pointer"
                    >
                      <option value="">Select Tax</option>
                      <optgroup label="Tax Rates">
                        {taxOptions.map((tax) => (
                          <option key={tax.id} value={tax.id}>
                            {tax.display || `${tax.name} [${tax.rate}%]`}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Non-Taxable">
                        {nonTaxableOptions.map((tax) => (
                          <option key={tax.id} value={tax.id}>
                            {tax.name}
                          </option>
                        ))}
                      </optgroup>
                    </AppSelect>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">Size (Optional)</label>
                    <input
                      type="text"
                      value={groupModalBatchSize}
                      onChange={(e) => setGroupModalBatchSize(e.target.value)}
                      placeholder="e.g. 7, 8, M, L"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">Cost Price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={groupModalBatchCost}
                      onChange={(e) => setGroupModalBatchCost(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">Selling Price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={groupModalBatchSelling}
                      onChange={(e) => setGroupModalBatchSelling(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">SKU Prefix (Optional)</label>
                    <input
                      type="text"
                      value={groupModalBatchSkuPrefix}
                      onChange={(e) => setGroupModalBatchSkuPrefix(e.target.value)}
                      placeholder="e.g. SKU-RING"
                      className="w-full h-9 rounded-none border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600 uppercase"
                    />
                  </div>
                </div>
              </div>

              {/* Informational callout */}
              <div className="bg-purple-50 border border-purple-200 p-3 rounded-none text-xs text-purple-800 flex items-center gap-2.5">
                <Layers size={16} className="shrink-0 text-purple-600" />
                <span>
                  Adding <strong>{groupModalBatchQuantity || "1"}</strong> items will generate <strong>{groupModalBatchQuantity || "1"}</strong> separate line rows with individual serial SKUs (1.00 qty each) linked to this group.
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowGroupItemModal(false)}
                className="h-9 px-4 text-xs font-medium text-gray-700 hover:text-gray-900 bg-white border border-gray-300 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmGroupItemModal}
                className="h-9 px-5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Plus size={14} />
                Create {groupModalBatchQuantity || 1} Items
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Bulk Add Modal */}
      {showBulkAddModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-4">
          <div className="relative w-full max-w-5xl rounded-none bg-white shadow-2xl border border-[#e5e7eb] max-h-[90vh] overflow-hidden flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#e5e7eb] p-4 bg-gradient-to-r from-[#2563eb] to-[#1d4ed8]">
              <div>
                <h2 className="text-lg font-semibold text-white">Bulk Add Items</h2>
                <p className="text-sm text-blue-100 mt-1">
                  Selected: {bulkScannedItems.length} items • Total Qty: {bulkScannedItems.reduce((sum, item) => sum + item.quantity, 0)}
                </p>
              </div>
              <button
                onClick={handleBulkAddClose}
                className="text-white hover:bg-white/20 rounded-none p-2 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="flex flex-1 overflow-hidden">
              {/* Left: Items List */}
              <div className="flex-1 flex flex-col border-r border-[#e5e7eb] overflow-hidden">
                <div className="border-b border-[#e5e7eb] p-4 bg-[#f9fafb]">
                  <input
                    ref={bulkScanInputRef}
                    type="text"
                    value={bulkScanInput}
                    onChange={(e) => { bulkScanBufferRef.current = e.target.value; setBulkScanInput(e.target.value); }}
                    onKeyDown={handleBulkScanKeyDown}
                    placeholder="Type to search or scan the barcode of the item"
                    className="w-full rounded-none border border-[#d7dcf5] bg-white px-4 py-2.5 text-sm text-[#1f2937] placeholder:text-[#9ca3af] focus:border-[#2563eb] focus:outline-none focus:ring-1 focus:ring-[#2563eb]"
                    autoFocus
                  />
                </div>

                {/* Items Grid */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2" style={{ scrollbarWidth: 'thin', scrollbarColor: '#d3d3d3 #f5f5f5' }}>
                  {bulkItemsLoading ? (
                    <div className="flex items-center justify-center h-full text-[#64748b]">
                      <div className="text-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#2563eb] mx-auto mb-2"></div>
                        Loading items...
                      </div>
                    </div>
                  ) : bulkItems.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-[#64748b]">
                      No items available
                    </div>
                  ) : (
                    bulkItems
                    .filter((item) => {
                      const q = bulkScanInput.trim().toLowerCase();
                      if (!q) return true;
                      return (item.itemName || "").toLowerCase().includes(q) || (item.sku || "").toString().toLowerCase().includes(q);
                    })
                    .map((item) => {
                      let totalStock = 0;
                      
                      if (item.warehouseStocks && Array.isArray(item.warehouseStocks)) {
                        if (!warehouse || warehouse === "All Stores") {
                          // Show total stock from all warehouses
                          totalStock = item.warehouseStocks.reduce((sum, ws) => {
                            return sum + (parseFloat(ws.availableForSale) || parseFloat(ws.stockOnHand) || 0);
                          }, 0);
                        } else {
                          // Find stock for the specific warehouse
                          const warehouseStock = item.warehouseStocks.find(ws => {
                            if (!ws.warehouse) return false;
                            
                            // Normalize warehouse names for comparison
                            const wsWarehouse = ws.warehouse.toString().toLowerCase().trim();
                            const selectedWarehouse = warehouse.toLowerCase().trim();
                            
                            // Direct match
                            if (wsWarehouse === selectedWarehouse) return true;
                            
                            // Handle warehouse mapping variations
                            const normalizedWs = mapWarehouse(ws.warehouse);
                            const normalizedSelected = mapWarehouse(warehouse);
                            
                            if (normalizedWs && normalizedSelected) {
                              return normalizedWs.toLowerCase().trim() === normalizedSelected.toLowerCase().trim();
                            }
                            
                            return false;
                          });
                          
                          totalStock = warehouseStock ? (parseFloat(warehouseStock.availableForSale) || parseFloat(warehouseStock.stockOnHand) || 0) : 0;
                        }
                      }
                      
                      // Shown for information only — buying is allowed whatever the stock
                      const isOutOfStock = false;
                      const isSelected = bulkScannedItems.some(s => s.item._id === item._id);
                      
                      return (
                        <div
                          key={item._id}
                          onClick={() => addBulkItem(item)}
                          className={`p-3 rounded-none border transition-all ${
                            isOutOfStock
                              ? "border-[#fee2e2] bg-[#fef2f2] cursor-not-allowed opacity-50"
                              : isSelected
                              ? "border-[#2563eb] bg-[#eff6ff]"
                              : "border-[#e5e7eb] bg-white hover:border-[#2563eb] cursor-pointer"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className={`font-medium text-sm ${isOutOfStock ? "text-[#dc2626]" : "text-[#1f2937]"}`}>
                                {item.itemName}
                              </div>
                              <div className="text-xs text-[#64748b] mt-1">
                                SKU: {item.sku || "N/A"}
                              </div>
                            </div>
                            <div className="flex flex-col items-end shrink-0">
                              <div className={`text-xs ${isOutOfStock ? "text-[#dc2626]" : "text-[#64748b]"}`}>
                                {totalStock <= 0 ? "No Stock" : "Stock"}
                              </div>
                              <div className={`text-sm font-medium mt-0.5 ${isOutOfStock ? "text-[#dc2626]" : "text-[#10b981]"}`}>
                                {totalStock.toFixed(0)} pcs
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right: Selected Items */}
              <div className="w-80 flex flex-col border-l border-[#e5e7eb] bg-[#f9fafb] overflow-hidden">
                <div className="border-b border-[#e5e7eb] p-4 bg-white">
                  <h3 className="font-semibold text-sm text-[#1f2937]">Selected Items</h3>
                </div>

                {/* Selected Items List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ scrollbarWidth: 'thin', scrollbarColor: '#d3d3d3 #f5f5f5' }}>
                  {bulkScannedItems.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-[#94a3b8] text-sm">
                      No items selected
                    </div>
                  ) : (
                    bulkScannedItems.map((scanned, idx) => (
                      <div key={idx} className="p-3 rounded-none bg-white border border-[#e5e7eb]">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm text-[#1f2937] truncate">
                              {scanned.item.itemName}
                            </div>
                            <div className="text-xs text-[#64748b] mt-0.5">
                              {scanned.sku}
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              setBulkScannedItems(bulkScannedItems.filter((_, i) => i !== idx));
                            }}
                            className="text-[#ef4444] hover:text-[#dc2626] transition-colors p-1"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        {/* Quantity Controls */}
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              if (scanned.quantity > 1) {
                                const updated = [...bulkScannedItems];
                                updated[idx].quantity -= 1;
                                setBulkScannedItems(updated);
                              }
                            }}
                            className="flex-1 rounded-none border border-[#d7dcf5] bg-white px-2 py-1.5 text-sm font-medium text-[#475569] hover:bg-[#f8fafc] transition-colors"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            value={scanned.quantity}
                            onChange={(e) => {
                              const newQty = parseInt(e.target.value) || 1;
                              const updated = [...bulkScannedItems];
                              updated[idx].quantity = Math.max(1, newQty);
                              setBulkScannedItems(updated);
                            }}
                            className="w-16 rounded-none border border-[#d7dcf5] bg-white px-2 py-1.5 text-center text-sm text-[#1f2937] focus:border-[#2563eb] focus:outline-none focus:ring-1 focus:ring-[#2563eb]"
                          />
                          <button
                            onClick={() => {
                              const updated = [...bulkScannedItems];
                              updated[idx].quantity += 1;
                              setBulkScannedItems(updated);
                            }}
                            className="flex-1 rounded-none border border-[#d7dcf5] bg-white px-2 py-1.5 text-sm font-medium text-[#475569] hover:bg-[#f8fafc] transition-colors"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Footer Buttons */}
                <div className="border-t border-[#e5e7eb] p-4 bg-white flex gap-2">
                  <button
                    onClick={handleBulkAddClose}
                    className="flex-1 rounded-none border border-[#d7dcf5] bg-white px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#f8fafc] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleBulkAddItems}
                    disabled={bulkScannedItems.length === 0}
                    className="flex-1 rounded-none bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] px-4 py-2 text-sm font-medium text-white hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Add Items ({bulkScannedItems.length})
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Print Options Modal (Calibrated D123 / BOXP BP 4206e Direct Print) */}
      {printModalData && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs px-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-gradient-to-r from-slate-50 via-purple-50/30 to-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold shadow-md shadow-purple-500/20">
                  <Printer size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    Jewelry Tag Print
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200">
                      BOXP BP 4206e
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">Calibrated Dual-Wing Tag (92mm × 12mm • 203 DPI)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPrintModalData(null)}
                className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg p-1.5 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Item Details Card */}
              <div className="bg-gradient-to-br from-purple-50/80 via-white to-slate-50 border border-purple-100 rounded-xl p-4 flex items-center justify-between shadow-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-purple-700 bg-purple-100/80 px-2 py-0.5 rounded">
                      SKU: {printModalData.sku || printModalData.itemData?.sku || printModalData.designNo || "20602"}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900 text-sm">
                    {printModalData.item || printModalData.itemData?.itemName || "Jewelry Item"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">MRP Price</div>
                  <div className="text-base font-bold text-emerald-600">
                    ₹{parseFloat(printModalData.mrp || 0).toFixed(2)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Sticker Qty: <span className="font-semibold text-slate-700">{getStickerQty(printModalData)} sticker(s)</span>
                    <span className="text-slate-400"> · Item Qty: {parseFloat(printModalData.quantity) || 1}</span>
                  </div>
                </div>
              </div>

              {/* Tag Format Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2 uppercase tracking-wider">
                  Select Tag Code Format
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPrintLabelType("barcode")}
                    className={`px-3.5 py-2.5 text-xs font-medium rounded-xl border flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      printLabelType === "barcode"
                        ? "border-purple-600 bg-purple-50/80 text-purple-700 font-bold shadow-xs ring-2 ring-purple-600/10"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                    }`}
                  >
                    <Barcode size={16} className={printLabelType === "barcode" ? "text-purple-600" : "text-slate-400"} />
                    <span>1D Barcode (Code 128)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintLabelType("qr")}
                    className={`px-3.5 py-2.5 text-xs font-medium rounded-xl border flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      printLabelType === "qr"
                        ? "border-purple-600 bg-purple-50/80 text-purple-700 font-bold shadow-xs ring-2 ring-purple-600/10"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                    }`}
                  >
                    <QrCode size={16} className={printLabelType === "qr" ? "text-purple-600" : "text-slate-400"} />
                    <span>2D QR Code</span>
                  </button>
                </div>
              </div>

              {/* Tag Preview Box */}
              <div>
                <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Tag Layout Live Preview
                  </label>
                  
                  {/* Position Fine-Tuning Controls (Left/Right & Top/Bottom Spacing) */}
                  <div className="flex items-center gap-2">
                    {/* Left / Right (X-Offset) */}
                    <div className="flex items-center gap-1 text-xs bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
                      <span className="text-slate-600 font-medium text-[11px]" title="Horizontal Shift">X:</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateXOffset(printXOffset - 5)}
                        className="w-5 h-5 bg-white border border-slate-300 rounded flex items-center justify-center font-bold hover:bg-slate-100 text-slate-700 cursor-pointer shadow-2xs"
                        title="Move Left (-5 dots)"
                      >
                        −
                      </button>
                      <span className="font-mono text-xs font-bold px-0.5 text-slate-900 min-w-[36px] text-center">
                        {printXOffset >= 0 ? `+${printXOffset}` : printXOffset}px
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateXOffset(printXOffset + 5)}
                        className="w-5 h-5 bg-white border border-slate-300 rounded flex items-center justify-center font-bold hover:bg-slate-100 text-slate-700 cursor-pointer shadow-2xs"
                        title="Move Right (+5 dots)"
                      >
                        +
                      </button>
                    </div>

                    {/* Top / Bottom Spacing (Y-Offset) */}
                    <div className="flex items-center gap-1 text-xs bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
                      <span className="text-slate-600 font-medium text-[11px]" title="Vertical Shift / Top-Bottom Spacing">Y:</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateYOffset(printYOffset - 3)}
                        className="w-5 h-5 bg-white border border-slate-300 rounded flex items-center justify-center font-bold hover:bg-slate-100 text-slate-700 cursor-pointer shadow-2xs"
                        title="Move Up / Decrease Top Spacing (-3 dots)"
                      >
                        −
                      </button>
                      <span className="font-mono text-xs font-bold px-0.5 text-slate-900 min-w-[36px] text-center">
                        {printYOffset >= 0 ? `+${printYOffset}` : printYOffset}px
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateYOffset(printYOffset + 3)}
                        className="w-5 h-5 bg-white border border-slate-300 rounded flex items-center justify-center font-bold hover:bg-slate-100 text-slate-700 cursor-pointer shadow-2xs"
                        title="Move Down / Increase Top Spacing (+3 dots)"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-center overflow-hidden">
                  <div
                    className="bg-white border border-slate-300 rounded-lg shadow-sm p-2 flex items-center justify-between w-full max-w-[360px] h-[68px] text-[9px] font-sans transition-all duration-150 overflow-hidden relative"
                  >
                    <div
                      className="w-full h-full flex items-center justify-between transition-transform duration-150"
                      style={{
                        transform: `translate(${Math.round(printXOffset * 0.35)}px, ${Math.round(printYOffset * 0.35)}px)`
                      }}
                    >
                      {/* Left Wing */}
                      <div className="w-[48%] h-full flex flex-col items-center justify-center text-center border-r border-dashed border-slate-200 pr-2 overflow-hidden">
                        <div className="h-6 w-full flex items-center justify-center overflow-hidden my-0.5">
                          {modalPreviewImg ? (
                            <img
                              src={modalPreviewImg}
                              alt="Live Preview"
                              className={printLabelType === "qr" ? "h-6 w-6 object-contain" : "h-5 w-full object-fill"}
                            />
                          ) : (
                            <span className="text-[8px] text-slate-400">Loading code...</span>
                          )}
                        </div>
                        <div className="font-mono text-[8px] font-bold text-slate-800">12345678</div>
                      </div>

                      {/* Right Wing */}
                      <div className="w-[48%] h-full flex flex-col items-start justify-between pl-2 overflow-hidden">
                        <div className="font-bold text-[8.5px] text-slate-900 truncate max-w-full">
                          {printModalData.sku || printModalData.itemData?.sku || "20602"}
                        </div>
                        <div className="text-[8px] text-slate-600 truncate max-w-full">
                          {printModalData.item || printModalData.itemData?.itemName || "Gold Neck Chain"}
                        </div>
                        <div className="font-bold text-[9px] text-slate-900 mt-0.5">
                          Rs. {parseFloat(printModalData.mrp || 0).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Print Action Area (Single Direct Print Button) */}
              <div className="pt-1">
                <button
                  type="button"
                  disabled={isPrintingDirect}
                  onClick={() => handleDirectNativeThermalPrint(printModalData, printLabelType)}
                  className="w-full relative group overflow-hidden rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-[0.99] text-white p-4 shadow-lg shadow-emerald-600/25 transition-all cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed text-left flex items-center gap-3.5 border border-emerald-500"
                >
                  <div className="w-11 h-11 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 shadow-inner">
                    {isPrintingDirect ? (
                      <Loader2 size={22} className="animate-spin text-white" />
                    ) : (
                      <Zap size={22} className="text-yellow-300 fill-yellow-300" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold tracking-tight text-white">
                        {isPrintingDirect ? "Sending to Printer..." : "1-Click Direct Print to BOXP BP 4206e"}
                      </span>
                      <span className="text-[10px] bg-white/20 backdrop-blur-xs text-white px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                        100% Native
                      </span>
                    </div>
                    <p className="text-xs text-emerald-100 font-normal mt-0.5">
                      Sends exact raw ZPL directly to printer queue. Instant print without opening dialogs.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Ready to print <span className="font-semibold text-slate-700">{getStickerQty(printModalData)}</span> sticker(s)
              </span>
              <button
                type="button"
                onClick={() => setPrintModalData(null)}
                className="h-8.5 px-4 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Non-intrusive Zero-Touch Tag Print Toast Notification */}
      {tagPrintToast && createPortal(
        <div className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-3 duration-150 pointer-events-none">
          <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-2xl border text-xs font-semibold backdrop-blur-md ${
            tagPrintToast.type === "error"
              ? "bg-red-600 text-white border-red-500 shadow-red-500/20"
              : tagPrintToast.type === "loading"
              ? "bg-slate-900 text-white border-slate-700 shadow-slate-900/30"
              : "bg-emerald-600 text-white border-emerald-500 shadow-emerald-600/30"
          }`}>
            {tagPrintToast.type === "error" ? (
              <X size={16} className="text-white shrink-0" />
            ) : tagPrintToast.type === "loading" ? (
              <Loader2 size={16} className="animate-spin text-emerald-400 shrink-0" />
            ) : (
              <Check size={16} className="text-white shrink-0" />
            )}
            <span>{tagPrintToast.message}</span>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

const Bills = () => {
  const isSidebarOpen = useSidebar();
  const location = useLocation();
  const navigate = useNavigate();
  const { id } = useParams();
  const isNewBill = location.pathname === "/purchase/bills/new";
  const isEditBill = id && location.pathname.includes("/edit");
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";

  // Fetch bills from MongoDB
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedBills, setSelectedBills] = useState(new Set());
  const [showBulkUpdateModal, setShowBulkUpdateModal] = useState(false);
  const [showBulkPaymentModal, setShowBulkPaymentModal] = useState(false);
  const [showLinkPOModal, setShowLinkPOModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const { stores: listStores } = useActiveStores();
  const [emailModal, setEmailModal] = useState({ open: false, to: "", subject: "", message: "", sending: false, error: "" });
  const [downloading, setDownloading] = useState(false);
  const [statusSaving, setStatusSaving] = useState(null); // bill id whose status is being saved
  const reloadBillsRef = useRef(null);

  useEffect(() => {
    if (isNewBill || isEditBill) return; // Don't fetch if we're on the new or edit bill page

    const fetchBills = async () => {
      setLoading(true);
      try {
        // Get user info - use email as primary identifier
        const userStr = localStorage.getItem("rootfinuser");
        const user = userStr ? JSON.parse(userStr) : null;
        const userId = user?.email || null;
        const userPower = user?.power || "";

        if (!userId) {
          setBills([]);
          setLoading(false);
          return;
        }

        const params = new URLSearchParams({
          userId: userId,
        });
        if (userPower) params.append("userPower", userPower);
        if (user?.locCode) params.append("locCode", user.locCode);
        
        // Add warehouse parameter for filtering
        const fallbackLocations = getActiveStores();
        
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
        if (userWarehouse) {
          params.append("warehouse", userWarehouse);
        }
        
        const response = await fetch(`${API_URL}/api/purchase/bills?${params.toString()}`);
        if (!response.ok) throw new Error("Failed to fetch bills");
        const data = await response.json();
        setBills(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Error loading bills:", error);
        setBills([]);
      } finally {
        setLoading(false);
      }
    };

    reloadBillsRef.current = fetchBills;
    fetchBills();
  }, [isNewBill, isEditBill, API_URL]);

  // Format date from Date object or string to dd/MM/yyyy
  const formatDate = (date) => {
    if (!date) return "-";
    try {
      const d = new Date(date);
      if (isNaN(d.getTime())) return "-";
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return "-";
    }
  };

  // Calculate days between two dates (returns positive number for overdue)
  const daysBetween = (date1, date2) => {
    const d1 = new Date(date1);
    const d2 = new Date(date2);
    const diffTime = d1 - d2; // Positive if date1 is after date2
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  // Process bills for display
  let processedBills = bills.map(bill => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const dueDate = bill.dueDate ? new Date(bill.dueDate) : null;
    if (dueDate) dueDate.setHours(0, 0, 0, 0);
    
    const billDate = bill.billDate ? new Date(bill.billDate) : null;
    
    // Use manual status from database if set, otherwise calculate based on due date
    let status = bill.status?.toLowerCase() || "completed";
    let isOverdue = false;
    let overdueDays = 0;
    
    // Calculate balance due to check if bill is paid
    // Note: balanceDue is calculated from finalTotal (bills don't have a separate balanceDue field)
    const balanceDue = parseFloat(bill.finalTotal) || 0;
    
    // Check if bill is completed/paid - if status is "completed", "paid", or "cancelled", never mark as overdue
    const isCompletedStatus = bill.status === "completed" || 
                              bill.status === "paid" || 
                              bill.status === "cancelled";
    const isPaidOrCompleted = balanceDue === 0 || isCompletedStatus;
    
    // Calculate if overdue based on due date
    // But preserve explicit draft status - don't override it
    const isExplicitDraft = bill.status === "draft";
    
    // IMPORTANT: If bill status is "completed", "paid", or "cancelled", NEVER mark as overdue
    // This ensures that once a bill is saved as completed, it won't go back to overdue
    if (isCompletedStatus) {
      // Bill is already completed/paid - preserve status, don't calculate overdue
      isOverdue = false;
      overdueDays = 0;
      // Keep the completed/paid status
      status = bill.status === "paid" ? "paid" : "completed";
    } else if (dueDate && !isExplicitDraft && !isPaidOrCompleted) {
      // Only calculate overdue for bills that are NOT completed/paid
      if (dueDate < today) {
        isOverdue = true;
        overdueDays = daysBetween(today, dueDate);
        // Only set to overdue if status is "open", "sent", or not set
        // Don't override if already "completed", "paid", or "cancelled"
        if (!bill.status || bill.status === "open" || bill.status === "sent") {
          status = "overdue";
        }
      } else if (dueDate.getTime() === today.getTime()) {
        if (!bill.status) {
          status = "completed";
        }
      }
    } else if (dueDate && isExplicitDraft) {
      // Still calculate overdue days for display, but keep status as draft
      if (dueDate < today) {
        isOverdue = true;
        overdueDays = daysBetween(today, dueDate);
      }
    } else if (isPaidOrCompleted && !isCompletedStatus) {
      // If balance is 0 but status isn't explicitly completed, mark as completed
      isOverdue = false;
      overdueDays = 0;
      if (!bill.status || bill.status === "overdue") {
        status = "completed"; // Set to completed if it was overdue but balance is now 0
      }
    }

    // Normalize status values: map database values to display values
    // Map to uppercase for display
    if (status === "draft") status = "DRAFT";
    else if (status === "unpaid") status = "UNPAID";
    else if (status === "overdue") status = "OVERDUE";
    else if (status === "complete" || status === "completed" || status === "open") status = "COMPLETED"; // Treat open/completed as completed for display
    else if (status === "paid") status = "COMPLETED"; // Treat paid as completed for display
    else if (status === "sent") status = "COMPLETED";
    else if (status === "cancelled") status = "COMPLETED";
    else status = "COMPLETED"; // Default to COMPLETED
    
    // Final safeguard: If bill is paid/completed (balanceDue = 0 or status is completed/paid), ensure it's not overdue
    if (isPaidOrCompleted || isCompletedStatus) {
      if (status === "OVERDUE") {
        status = "COMPLETED"; // Override overdue if bill is paid/completed
      }
      isOverdue = false;
      overdueDays = 0;
    }

    return {
      _id: bill._id,
      date: formatDate(bill.billDate),
      branch: bill.branch || "Warehouse",
      billNumber: bill.billNumber || "",
      referenceNumber: bill.orderNumber || "",
      vendorName: bill.vendorName || "",
      status: status,
      originalStatus: bill.status || "completed", // Store original status for API
      dueDate: formatDate(bill.dueDate),
      amount: `₹${(parseFloat(bill.finalTotal) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      balanceDue: `₹${balanceDue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      isOverdue: isOverdue,
      overdueDays: overdueDays,
      finalTotal: parseFloat(bill.finalTotal) || 0,
      dueDateObj: dueDate,
      purchaseOrderId: bill.purchaseOrderId,
      purchaseReceiveId: bill.purchaseReceiveId,
      vendorId: bill.vendorId,
      items: bill.items,
      warehouse: bill.warehouse,
      locCode: bill.locCode,
      orderNumber: bill.orderNumber,
    };
  });

  // Filter bills based on search term
  if (searchTerm) {
    const searchLower = searchTerm.toLowerCase();
    processedBills = processedBills.filter(bill =>
      bill.billNumber.toLowerCase().includes(searchLower) ||
      bill.vendorName.toLowerCase().includes(searchLower) ||
      bill.referenceNumber.toLowerCase().includes(searchLower) ||
      bill.branch.toLowerCase().includes(searchLower)
    );
  }

  // Handle checkbox selection
  const handleSelectBill = (billId, event) => {
    event.stopPropagation();
    const newSelected = new Set(selectedBills);
    if (newSelected.has(billId)) {
      newSelected.delete(billId);
    } else {
      newSelected.add(billId);
    }
    setSelectedBills(newSelected);
  };

  // Handle select all
  const handleSelectAll = (event) => {
    event.stopPropagation();
    if (selectedBills.size === processedBills.length) {
      setSelectedBills(new Set());
    } else {
      setSelectedBills(new Set(processedBills.map(b => b._id)));
    }
  };

  // Clear selection
  const handleClearSelection = () => {
    setSelectedBills(new Set());
  };

  // Handle status update
  // The status dropdown (AppSelect) passes a plain { target } object, not a DOM event,
  // so calling event.stopPropagation() threw and the status was never saved.
  const handleStatusUpdate = async (billId, newStatus, event) => {
    event?.stopPropagation?.();

    const statusMap = {
      "DRAFT": "draft",
      "OVERDUE": "overdue",
      "UNPAID": "unpaid",
      "COMPLETED": "completed",
      "DUE_TODAY": "completed",
      "COMPLETE": "completed"
    };
    const backendStatus = statusMap[newStatus] || "completed";

    const userStr = localStorage.getItem("rootfinuser");
    const user = userStr ? JSON.parse(userStr) : null;
    const userId = user?.email || null;

    const originalBill = bills.find(b => b._id === billId);
    if (!originalBill) {
      alert("Bill not found");
      return;
    }
    if ((originalBill.status || "").toLowerCase() === backendStatus) return;

    const goingToDraft = backendStatus === "draft";
    const leavingDraft = (originalBill.status || "").toLowerCase() === "draft";
    if (goingToDraft || leavingDraft) {
      const ok = window.confirm(
        goingToDraft
          ? `Move bill ${originalBill.billNumber} back to Draft? Its stock and vendor payable will be reversed.`
          : `Change bill ${originalBill.billNumber} to ${newStatus.toLowerCase()}? Its stock and vendor payable will be posted.`
      );
      if (!ok) return;
    }

    setStatusSaving(billId);
    // Show the new status straight away; roll back if the save fails
    setBills(prev => prev.map(b => (b._id === billId ? { ...b, status: backendStatus } : b)));
    try {
      const response = await fetch(`${API_URL}/api/purchase/bills/${billId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...originalBill,
          status: backendStatus,
          userId: userId || originalBill.userId,
          items: originalBill.items || [],
          warehouse: originalBill.warehouse || originalBill.branch || "Warehouse",
          sourceType: originalBill.sourceType || "direct",
          finalTotal: parseFloat(originalBill.finalTotal) || 0,
          vendorId: originalBill.vendorId || null,
          locCode: originalBill.locCode || user?.locCode || "",
        }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || "Failed to update bill status");
      }
      const saved = await response.json().catch(() => null);
      if (saved?._id) setBills(prev => prev.map(b => (b._id === billId ? saved : b)));
      // Reload with the same filters the page uses
      if (reloadBillsRef.current) await reloadBillsRef.current();
    } catch (error) {
      console.error("Error updating bill status:", error);
      setBills(prev => prev.map(b => (b._id === billId ? originalBill : b)));
      alert(`Failed to update bill status: ${error.message}`);
    } finally {
      setStatusSaving(null);
    }
  };

  // Get selected bills data
  const getSelectedBillsData = () => {
    return bills.filter(bill => selectedBills.has(bill._id));
  };

  // Handle Email Bills — opens the email dialog
  const handleEmailBills = () => {
    const selected = getSelectedBillsData();
    if (selected.length === 0) {
      alert("Please select at least one bill");
      return;
    }
    setEmailModal({
      open: true,
      to: "",
      subject: selected.length === 1 ? `Bill ${selected[0].billNumber}` : `${selected.length} Bills`,
      message: "",
      sending: false,
      error: "",
    });
  };

  const handleSendEmail = async () => {
    const selected = getSelectedBillsData();
    if (!emailModal.to.trim()) {
      setEmailModal(m => ({ ...m, error: "Enter at least one recipient email." }));
      return;
    }
    setEmailModal(m => ({ ...m, sending: true, error: "" }));
    try {
      const response = await fetch(`${API_URL}/api/purchase/bills/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billIds: selected.map(b => b._id),
          to: emailModal.to,
          subject: emailModal.subject,
          message: emailModal.message,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Failed to send email");
      setEmailModal({ open: false, to: "", subject: "", message: "", sending: false, error: "" });
      alert(data.message || "Email sent.");
    } catch (error) {
      setEmailModal(m => ({ ...m, sending: false, error: error.message }));
    }
  };

  // Handle Print Bills
  // One bill: go to its page, which opens the print dialog (?print=true).
  // Several: one print window with every bill on its own page (opening a tab per bill
  // was blocked by the browser after the first one).
  const handlePrintBills = () => {
    const selected = getSelectedBillsData();
    if (selected.length === 0) {
      alert("Please select at least one bill");
      return;
    }
    if (selected.length === 1) {
      navigate(`/purchase/bills/${selected[0]._id}?print=true`);
      return;
    }
    printBills(selected, listStores);
  };

  // Handle Download Bills — saves a PDF (one bill per page)
  const handleDownloadBills = async () => {
    const selected = getSelectedBillsData();
    if (selected.length === 0) {
      alert("Please select at least one bill");
      return;
    }
    setDownloading(true);
    try {
      await downloadBillsPdf(selected, listStores);
    } catch (error) {
      console.error("Error downloading bills:", error);
      alert(`Failed to download: ${error.message}`);
    } finally {
      setDownloading(false);
    }
  };

  // Handle Mark as Received
  const handleMarkAsReceived = async () => {
    const selected = getSelectedBillsData();
    if (selected.length === 0) {
      alert("Please select at least one bill");
      return;
    }

    // Check if bills have purchase orders
    const billsWithoutPO = selected.filter(bill => !bill.purchaseOrderId);
    if (billsWithoutPO.length > 0) {
      alert(`Cannot mark as received: ${billsWithoutPO.length} bill(s) do not have a linked Purchase Order. Please link a PO first.`);
      return;
    }

    const ok = await window.rfConfirm({
      title: "Mark as Received?",
      description: `Create Purchase Receive entries for ${selected.length} selected bill(s)? This will increase stock.`,
      confirmLabel: "Mark as Received",
      variant: "primary",
    });
    if (!ok) {
      return;
    }

    try {
      const userStr = localStorage.getItem("rootfinuser");
      const user = userStr ? JSON.parse(userStr) : null;
      const userId = user?.email || null;
      let successCount = 0;
      let failCount = 0;

      for (const bill of selected) {
        try {
          if (!bill.purchaseOrderId) {
            failCount++;
            continue;
          }

          // Get the purchase order to get receive number format
          const poResponse = await fetch(`${API_URL}/api/purchase/orders/${bill.purchaseOrderId}`);
          if (!poResponse.ok) {
            throw new Error("Failed to fetch purchase order");
          }
          const purchaseOrder = await poResponse.json();

          // Generate receive number
          const receiveNumber = `GRN-${bill.billNumber}-${Date.now()}`;

          // Create a purchase receive from the bill
          const response = await fetch(`${API_URL}/api/purchase/receives`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              purchaseOrderId: bill.purchaseOrderId,
              purchaseOrderNumber: purchaseOrder.orderNumber || bill.orderNumber,
              vendorId: bill.vendorId,
              vendorName: bill.vendorName,
              receiveNumber: receiveNumber,
              receivedDate: new Date().toISOString(),
              items: (bill.items || []).map(item => ({
                itemId: item.itemId,
                itemName: item.itemName,
                itemSku: item.itemSku,
                itemDescription: item.itemDescription,
                ordered: item.quantity || 0,
                received: item.quantity || 0,
                inTransit: 0,
                quantityToReceive: 0,
                itemGroupId: item.itemGroupId,
              })),
              warehouse: bill.warehouse || "Warehouse",
              userId: userId,
              locCode: bill.locCode || "",
              notes: `Created from Bill ${bill.billNumber}`,
              status: "received",
            }),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || "Failed to create purchase receive");
          }

          const receiveData = await response.json();

          // Update bill to link the receive
          await fetch(`${API_URL}/api/purchase/bills/${bill._id}`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              ...bill,
              purchaseReceiveId: receiveData._id,
            }),
          });

          successCount++;
        } catch (error) {
          console.error(`Error creating receive for bill ${bill.billNumber}:`, error);
          failCount++;
        }
      }

      if (successCount > 0) {
        alert(`Successfully created purchase receives for ${successCount} bill(s)${failCount > 0 ? `. ${failCount} failed.` : ''}`);
        setSelectedBills(new Set());
        // Refresh bills list
        window.location.reload();
      } else {
        alert(`Failed to create purchase receives. Please try again.`);
      }
    } catch (error) {
      console.error("Error marking bills as received:", error);
      alert(`Error: ${error.message}`);
    }
  };

  // Handle Undo Receive
  const handleUndoReceive = async () => {
    const selected = getSelectedBillsData();
    if (selected.length === 0) {
      alert("Please select at least one bill");
      return;
    }

    // Check if bills have purchase receives
    const billsWithoutReceive = selected.filter(bill => !bill.purchaseReceiveId);
    if (billsWithoutReceive.length > 0) {
      alert(`Cannot undo receive: ${billsWithoutReceive.length} bill(s) do not have a linked Purchase Receive.`);
      return;
    }

    const ok = await window.rfConfirm({
      title: "Undo Receive?",
      description: `Undo receive for ${selected.length} selected bill(s)? This will decrease stock.`,
      confirmLabel: "Undo Receive",
      variant: "danger",
    });
    if (!ok) {
      return;
    }

    try {
      let successCount = 0;
      let failCount = 0;

      for (const bill of selected) {
        try {
          if (!bill.purchaseReceiveId) {
            failCount++;
            continue;
          }

          // Delete the purchase receive linked to this bill
          const deleteResponse = await fetch(`${API_URL}/api/purchase/receives/${bill.purchaseReceiveId}`, {
            method: "DELETE",
          });

          if (!deleteResponse.ok) {
            const errorData = await deleteResponse.json();
            throw new Error(errorData.message || "Failed to delete purchase receive");
          }

          // Update bill to remove the receive link
          await fetch(`${API_URL}/api/purchase/bills/${bill._id}`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              ...bill,
              purchaseReceiveId: null,
            }),
          });

          successCount++;
        } catch (error) {
          console.error(`Error undoing receive for bill ${bill.billNumber}:`, error);
          failCount++;
        }
      }

      if (successCount > 0) {
        alert(`Successfully undone receives for ${successCount} bill(s)${failCount > 0 ? `. ${failCount} failed.` : ''}`);
        setSelectedBills(new Set());
        // Refresh bills list
        window.location.reload();
      } else {
        alert(`Failed to undo receives. Please try again.`);
      }
    } catch (error) {
      console.error("Error undoing receives:", error);
      alert(`Error: ${error.message}`);
    }
  };

  // Handle Delete Bills
  const handleDeleteBills = async () => {
    const selected = getSelectedBillsData();
    if (selected.length === 0) {
      return;
    }

    try {
      let successCount = 0;
      let failCount = 0;

      for (const bill of selected) {
        try {
          const response = await fetch(`${API_URL}/api/purchase/bills/${bill._id}`, {
            method: "DELETE",
          });

          if (response.ok) {
            successCount++;
          } else {
            const errorData = await response.json();
            throw new Error(errorData.message || "Failed to delete bill");
          }
        } catch (error) {
          console.error(`Error deleting bill ${bill.billNumber}:`, error);
          failCount++;
        }
      }

      if (successCount > 0) {
        alert(`Successfully deleted ${successCount} bill(s)${failCount > 0 ? `. ${failCount} failed.` : ''}`);
        setSelectedBills(new Set());
        setShowDeleteConfirm(false);
        // Refresh bills list
        window.location.reload();
      } else {
        alert(`Failed to delete bills. Please try again.`);
      }
    } catch (error) {
      console.error("Error deleting bills:", error);
      alert(`Error: ${error.message}`);
    }
  };

  if (isNewBill || isEditBill) {
    return <NewBillForm billId={id} isEditMode={isEditBill} />;
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#212121]">
      <Header title="Bills" />
      <div className={`transition-all duration-300 flex flex-col ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
        {/* Clean Page Title Header */}
        <div className="bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[18px] font-semibold text-[#1B1B1B]">Bills</h1>
          <Link
            to="/purchase/bills/new"
            className="rf-btn-primary inline-flex items-center gap-1.5 !h-[38px] !px-5 !text-[13px]"
          >
            <Plus size={15} />
            <span>New Bills</span>
          </Link>
        </div>

        <div className="p-5 md:p-6 flex-1 space-y-4">
          {/* Toolbar Row: Search (left) & Count Pill (right) */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="relative w-full sm:w-[340px]">
              <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center">
                <Search size={15} className="text-[#212121]" />
                <span className="h-4 w-[1px] bg-[#E5E5E5] ml-2.5" />
              </div>
              <input
                type="text"
                placeholder="Search by bill number, vendor or reference"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="rf-input !pl-12 !pr-9 !h-[42px] bg-white"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#525252] cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {!loading && (
              <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-[#FDE3D9] text-[#F2572B] text-[12px] font-medium">
                {processedBills.length} {processedBills.length === 1 ? 'Bill' : 'Bills'}
              </span>
            )}
          </div>

          {/* Action Buttons Bar - Show when bills are selected */}
          {selectedBills.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-[12px] border border-[#E5E5E5] shadow-[0_1px_2px_rgba(0,0,0,0.02)] p-4">
              <div className="flex items-center gap-4">
                <span className="text-[13px] font-semibold text-[#1B1B1B]">
                  {selectedBills.size} {selectedBills.size === 1 ? 'Bill' : 'Bills'} Selected
                </span>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="text-[12px] text-[#7A7A7A] hover:text-[#1B1B1B] flex items-center gap-1 font-medium transition-colors cursor-pointer"
                >
                  <X size={14} />
                  Clear Selection
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleEmailBills()}
                  className="inline-flex h-[34px] items-center gap-1.5 px-3 text-[12px] font-medium text-[#212121] bg-[#F4F4F5] hover:bg-[#E5E5E5] rounded-[8px] transition-colors cursor-pointer"
                >
                  <Mail size={13} />
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadBills()}
                  disabled={downloading}
                  className="inline-flex h-[34px] items-center gap-1.5 px-3 text-[12px] font-medium text-[#212121] bg-[#F4F4F5] hover:bg-[#E5E5E5] rounded-[8px] transition-colors cursor-pointer"
                >
                  {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                  {downloading ? "Preparing…" : "Download"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="inline-flex h-[34px] items-center gap-1.5 px-3 text-[12px] font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-[8px] transition-colors cursor-pointer"
                >
                  <Trash2 size={13} />
                  Delete
                </button>
              </div>
            </div>
          )}

          {/* Loading / Empty / Table */}
          {loading ? (
            <div className="bg-white rounded-[16px] border border-[#E5E5E5] py-24 flex flex-col items-center justify-center gap-3">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#F2572B] border-t-transparent" />
              <p className="text-[13px] font-medium text-[#7A7A7A]">Loading bills...</p>
            </div>
          ) : processedBills.length === 0 ? (
            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-[0_1px_2px_rgba(0,0,0,0.02)] py-20 px-6 flex flex-col items-center justify-center text-center min-h-[340px]">
              {/* Purple Clipboard & Magnifier Illustration */}
              <svg
                width="170"
                height="120"
                viewBox="0 0 170 120"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="mb-5"
                aria-hidden="true"
              >
                <ellipse cx="85" cy="108" rx="62" ry="6" fill="#FDE3D9" />
                <path d="M132 104C132 90 140 80 148 76C146 88 140 97 132 104Z" fill="#C4B5FD" />
                <path d="M130 104C128 92 132 82 137 74C138 85 135 95 130 104Z" fill="#F6825F" />
                <path d="M124 104C121 96 121 89 124 83C127 89 127 97 124 104Z" fill="#DDD6FE" />
                <rect x="68" y="20" width="54" height="84" rx="8" fill="#EDE9FE" stroke="#C4B5FD" strokeWidth="2" />
                <rect x="74" y="27" width="42" height="70" rx="5" fill="#FFFFFF" />
                <rect x="85" y="14" width="20" height="10" rx="4" fill="#F2572B" />
                <circle cx="95" cy="19" r="2" fill="#FFFFFF" />
                <rect x="83" y="42" width="24" height="32" rx="3" fill="#F5F3FF" stroke="#F6825F" strokeWidth="1.5" />
                <circle cx="91" cy="54" r="1.5" fill="#F2572B" />
                <circle cx="99" cy="54" r="1.5" fill="#F2572B" />
                <path d="M90 62C92.5 59.5 97.5 59.5 100 62" stroke="#F2572B" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="107" cy="70" r="7" fill="#F2572B" />
                <path d="M104.5 67.5L109.5 72.5M109.5 67.5L104.5 72.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="66" cy="48" r="13" fill="#FDE3D9" fillOpacity="0.65" stroke="#F2572B" strokeWidth="2.5" />
                <line x1="56.5" y1="57.5" x2="47" y2="67" stroke="#F2572B" strokeWidth="3.5" strokeLinecap="round" />
                <circle cx="44" cy="42" r="8" fill="#4A160A" />
                <path d="M30 78C30 62 36 54 46 54C54 54 58 60 60 72L52 80H30V78Z" fill="#F6825F" />
                <path d="M32 78L52 78L62 96H34L32 78Z" fill="#8C2B12" />
                <rect x="34" y="96" width="28" height="8" rx="4" fill="#DDD6FE" />
              </svg>

              <h2 className="text-[16px] font-semibold text-[#1B1B1B] tracking-tight">
                {searchTerm ? "No bills found" : "No bills yet"}
              </h2>
              <p className="text-[13px] text-[#8A8A8A] mt-1.5">
                {searchTerm ? "Try adjusting your search query" : "Create your first bill to get started"}
              </p>
            </div>
          ) : (
            <div className="rounded-[12px] border border-[#E5E5E5] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse min-w-full text-left">
                  <thead style={{ position: "sticky", top: 0, zIndex: 2 }}>
                    <tr className="bg-[#1B1B1B] text-white text-[11px] uppercase tracking-wider font-semibold">
                      <th scope="col" className="px-4 py-3.5 text-center w-12">
                        <input
                          type="checkbox"
                          checked={selectedBills.size === processedBills.length && processedBills.length > 0}
                          onChange={handleSelectAll}
                          className="h-4 w-4 rounded-[4px] border-gray-500 accent-[#F2572B] cursor-pointer"
                        />
                      </th>
                      <th scope="col" className="px-4 py-3.5 text-center w-12">#</th>
                      <th scope="col" className="px-4 py-3.5 text-left">DATE</th>
                      <th scope="col" className="px-4 py-3.5 text-left">BILL #</th>
                      <th scope="col" className="px-4 py-3.5 text-left">VENDOR</th>
                      <th scope="col" className="px-4 py-3.5 text-left">STATUS</th>
                      <th scope="col" className="px-4 py-3.5 text-left">DUE DATE</th>
                      <th scope="col" className="px-4 py-3.5 text-right">AMOUNT</th>
                      <th scope="col" className="px-4 py-3.5 text-right">BALANCE DUE</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-[#F0F0F0]">
                    {processedBills.map((bill, index) => (
                      <tr
                        key={bill._id || bill.id}
                        className={`hover:bg-[#FAFAFA] transition-colors cursor-pointer group ${selectedBills.has(bill._id) ? 'bg-[#FEF3EE]' : ''}`}
                        onClick={() => {
                          if (bill._id || bill.id) {
                            navigate(`/purchase/bills/${bill._id || bill.id}`);
                          } else {
                            console.error("Bill ID is missing:", bill);
                          }
                        }}
                      >
                        <td 
                          className="px-4 py-3 whitespace-nowrap text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedBills.has(bill._id)}
                            onChange={(e) => handleSelectBill(bill._id, e)}
                            className="h-4 w-4 rounded-[4px] border-gray-300 accent-[#F2572B] cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center text-[13px] text-[#8A8A8A] font-medium">
                          {index + 1}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[13px] text-[#525252]">
                          {bill.date}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[13px]">
                          <span className="font-semibold text-[#F2572B] group-hover:text-[#D9431A] group-hover:underline">
                            {bill.billNumber}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[13px] text-[#212121] font-medium">
                          {bill.vendorName}
                        </td>
                        <td 
                          className="px-4 py-3 whitespace-nowrap text-[13px]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <AppSelect
                            value={bill.status}
                            disabled={statusSaving === bill._id}
                            onChange={(e) => handleStatusUpdate(bill._id, e.target.value, e)}
                            className={`rounded-full border-0 px-2.5 py-0.5 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-offset-1 transition-colors cursor-pointer ${
                              bill.status === "DRAFT"
                                ? "bg-[#F4F4F5] text-[#525252]"
                                : bill.status === "OVERDUE"
                                ? "bg-[#FEE2E2] text-[#DC2626]"
                                : bill.status === "UNPAID"
                                ? "bg-[#FEF3C7] text-[#B45309]"
                                : "bg-[#DCFCE7] text-[#15803D]"
                            }`}
                            style={{
                              appearance: 'none',
                              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='${bill.status === "DRAFT" ? "%23525252" : bill.status === "OVERDUE" ? "%23DC2626" : bill.status === "UNPAID" ? "%23B45309" : "%2315803D"}' d='M6 9L1 4h10z'/%3E%3C/svg%3E")`,
                              backgroundRepeat: 'no-repeat',
                              backgroundPosition: 'right 0.5rem center',
                              paddingRight: '1.5rem',
                            }}
                          >
                            <option value="DRAFT" className="bg-white text-[#525252]">Draft</option>
                            {bill.isOverdue ? (
                              <option value="OVERDUE" className="bg-white text-[#DC2626]">Overdue {bill.overdueDays > 0 ? `${bill.overdueDays}d` : ''}</option>
                            ) : (
                              <option value="OVERDUE" className="bg-white text-[#DC2626]">Overdue</option>
                            )}
                            <option value="UNPAID" className="bg-white text-[#B45309]">Unpaid</option>
                            <option value="COMPLETED" className="bg-white text-[#15803D]">Completed</option>
                          </AppSelect>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[13px] text-[#525252]">
                          {bill.dueDate}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[13px] font-semibold text-[#1B1B1B] text-right tabular-nums">
                          {bill.amount}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[13px] font-semibold text-[#1B1B1B] text-right tabular-nums">
                          {bill.balanceDue}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

      {/* Bulk Update Modal */}
      {showBulkUpdateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-none shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-[#1e293b]">Bulk Update Bills</h2>
                <button
                  onClick={() => setShowBulkUpdateModal(false)}
                  className="text-[#64748b] hover:text-[#1e293b]"
                >
                  <X size={20} />
                </button>
              </div>
              <p className="text-sm text-[#64748b] mb-4">
                Update {selectedBills.size} selected bill(s)
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#1e293b] mb-2">Status</label>
                  <AppSelect className="w-full px-3 py-2 border border-[#e2e8f0] rounded-none text-sm">
                    <option value="">No change</option>
                    <option value="completed">Completed</option>
                    <option value="draft">Draft</option>
                    <option value="closed">Closed</option>
                  </AppSelect>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1e293b] mb-2">Due Date</label>
                  <input
                    type="date"
                    className="w-full px-3 py-2 border border-[#e2e8f0] rounded-none text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowBulkUpdateModal(false)}
                  className="px-4 py-2 text-sm font-medium text-[#64748b] bg-[#f1f5f9] rounded-none hover:bg-[#e2e8f0]"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    // TODO: Implement bulk update
                    alert("Bulk update functionality - To be implemented");
                    setShowBulkUpdateModal(false);
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#2563eb] rounded-none hover:bg-[#1d4ed8]"
                >
                  Update
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Payment Modal */}
      {showBulkPaymentModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-none shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-[#1e293b]">Record Bulk Payment</h2>
                <button
                  onClick={() => setShowBulkPaymentModal(false)}
                  className="text-[#64748b] hover:text-[#1e293b]"
                >
                  <X size={20} />
                </button>
              </div>
              <p className="text-sm text-[#64748b] mb-4">
                Record payment for {selectedBills.size} selected bill(s)
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#1e293b] mb-2">Payment Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    className="w-full px-3 py-2 border border-[#e2e8f0] rounded-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1e293b] mb-2">Payment Date</label>
                  <input
                    type="date"
                    className="w-full px-3 py-2 border border-[#e2e8f0] rounded-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1e293b] mb-2">Payment Method</label>
                  <AppSelect className="w-full px-3 py-2 border border-[#e2e8f0] rounded-none text-sm">
                    <option value="cash">Cash</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="credit_card">Credit Card</option>
                  </AppSelect>
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowBulkPaymentModal(false)}
                  className="px-4 py-2 text-sm font-medium text-[#64748b] bg-[#f1f5f9] rounded-none hover:bg-[#e2e8f0]"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    // TODO: Implement bulk payment
                    alert("Bulk payment functionality - To be implemented");
                    setShowBulkPaymentModal(false);
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#2563eb] rounded-none hover:bg-[#1d4ed8]"
                >
                  Record Payment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Link to PO Modal */}
      {showLinkPOModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-none shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-[#1e293b]">Link to Purchase Order</h2>
                <button
                  onClick={() => setShowLinkPOModal(false)}
                  className="text-[#64748b] hover:text-[#1e293b]"
                >
                  <X size={20} />
                </button>
              </div>
              <p className="text-sm text-[#64748b] mb-4">
                Link {selectedBills.size} selected bill(s) to a purchase order
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#1e293b] mb-2">Purchase Order Number</label>
                  <input
                    type="text"
                    placeholder="Enter PO number"
                    className="w-full px-3 py-2 border border-[#e2e8f0] rounded-none text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowLinkPOModal(false)}
                  className="px-4 py-2 text-sm font-medium text-[#64748b] bg-[#f1f5f9] rounded-none hover:bg-[#e2e8f0]"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    // TODO: Implement link to PO
                    alert("Link to PO functionality - To be implemented");
                    setShowLinkPOModal(false);
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#2563eb] rounded-none hover:bg-[#1d4ed8]"
                >
                  Link
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Email Bills Modal */}
      {emailModal.open && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 px-4" onClick={() => !emailModal.sending && setEmailModal(m => ({ ...m, open: false }))}>
          <div className="w-full max-w-lg bg-white rounded-[16px] shadow-2xl border border-[#E5E5E5]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E5E5]">
              <h2 className="text-[16px] font-semibold text-[#212121]">
                Email {selectedBills.size === 1 ? "bill" : `${selectedBills.size} bills`}
              </h2>
              <button type="button" onClick={() => setEmailModal(m => ({ ...m, open: false }))} disabled={emailModal.sending} className="p-1.5 rounded-md hover:bg-[#F4F4F5] cursor-pointer">
                <X size={18} className="text-[#525252]" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="rf-field-label">To <span className="text-[#EF4444]">*</span></label>
                <input
                  type="text"
                  value={emailModal.to}
                  onChange={(e) => setEmailModal(m => ({ ...m, to: e.target.value, error: "" }))}
                  placeholder="vendor@example.com, accounts@example.com"
                  className="rf-input w-full"
                  autoFocus
                />
                <p className="mt-1 text-[11px] text-[#7A7A7A]">Separate several addresses with commas.</p>
              </div>
              <div>
                <label className="rf-field-label">Subject</label>
                <input
                  type="text"
                  value={emailModal.subject}
                  onChange={(e) => setEmailModal(m => ({ ...m, subject: e.target.value }))}
                  className="rf-input w-full"
                />
              </div>
              <div>
                <label className="rf-field-label">Message</label>
                <textarea
                  rows={4}
                  value={emailModal.message}
                  onChange={(e) => setEmailModal(m => ({ ...m, message: e.target.value }))}
                  placeholder="Optional note to include above the bill details"
                  className="rf-input w-full !h-auto py-2"
                />
              </div>
              {emailModal.error && (
                <p className="text-[12px] text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] px-3 py-2">{emailModal.error}</p>
              )}
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-[#E5E5E5]">
              <button type="button" onClick={() => setEmailModal(m => ({ ...m, open: false }))} disabled={emailModal.sending} className="rf-btn-cancel h-[38px] !px-4 cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleSendEmail} disabled={emailModal.sending} className="rf-btn-primary h-[38px] !px-5 cursor-pointer">
                {emailModal.sending ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                <span>{emailModal.sending ? "Sending…" : "Send"}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Confirmation Modal */}
      <RootfinConfirmModal
        open={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteBills}
        title={`Delete ${selectedBills.size === 1 ? "this bill" : `${selectedBills.size} bills`}?`}
        description={`Are you sure you want to delete ${selectedBills.size} selected bill(s)? This action cannot be undone.`}
        cancelLabel="Cancel"
        confirmLabel="Delete"
        confirmIcon={<Trash2 size={15} />}
        variant="danger"
      >
        <div className="p-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded-[12px]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A7A7A] mb-1.5">
            Deleting will also
          </p>
          <ul className="text-[12px] text-[#525252] list-disc list-inside space-y-1">
            <li>Reverse any payments made</li>
            <li>Reverse accounting journal entries</li>
            <li>Reduce billed amounts in Purchase Orders</li>
            <li>Delete linked Purchase Receives (if created from bill)</li>
            <li>Reverse stock increases (if applicable)</li>
          </ul>
        </div>
      </RootfinConfirmModal>
      </div>
    </div>
  );
};

export default Bills;

