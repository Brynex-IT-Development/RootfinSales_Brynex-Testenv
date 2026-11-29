import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { createPortal } from "react-dom";
import JsBarcode from "jsbarcode";
import Header from "../components/Header";
import {
  ArrowLeft,
  Edit,
  Printer,
  PackageCheck,
  Scan,
  X,
  CheckCircle,
  Barcode,
  Loader2,
  Check
} from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import Head from "../components/Head";
import baseUrl from "../api/api";
import { mapLocNameToWarehouse } from "../utils/warehouseMapping";
import useSidebar from "../hooks/useSidebar";
import { isWarehouseStore, getUserStoreName, getStoreGstin, useActiveStores } from "../utils/storeService";
import { isAdminOrSuperAdmin } from "../utils/roleUtils";

const TransferOrderView = () => {
  const isSidebarOpen = useSidebar();
  const { id } = useParams();
  const navigate = useNavigate();
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
  
  // Get user info
  const userStr = localStorage.getItem("rootfinuser");
  const user = userStr ? JSON.parse(userStr) : null;
  const userLocCode = user?.locCode || "";
  const userEmail = user?.email || user?.username || "";
  const isAdminEmail = isAdminOrSuperAdmin(user);
  const isAdmin = isAdminEmail || user?.power === "admin";
  const isWarehouseUser = user?.power === "warehouse";
  
  // Fallback locations mapping
  const fallbackLocations = [];
  
  // Get location name - prioritize locCode lookup over username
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

  const userWarehouse = mapLocNameToWarehouse(userLocName);
  const isWarehouseSelection = (userWarehouse || "").toString().toLowerCase().trim() === "warehouse" ||
    isWarehouseStore(userLocCode);
  const shouldEnforceStoreContext = !isWarehouseUser && !(isAdmin && isWarehouseSelection);

  const matchesWarehouse = (orderWarehouse, targetWarehouse) => {
    if (!orderWarehouse || !targetWarehouse) return false;
    const orderWarehouseLower = orderWarehouse.toString().toLowerCase().trim();
    const targetWarehouseLower = targetWarehouse.toString().toLowerCase().trim();
    const orderBase = orderWarehouseLower.replace(/\s*(branch|warehouse)\s*$/i, "").trim();
    const targetBase = targetWarehouseLower.replace(/\s*(branch|warehouse)\s*$/i, "").trim();

    if (orderWarehouseLower === targetWarehouseLower) return true;
    if (orderBase && targetBase && orderBase === targetBase) return true;
    if (orderWarehouseLower.replace(/[\s\-_.]+/g, '') === targetWarehouseLower.replace(/[\s\-_.]+/g, '')) return true;
    if (orderWarehouseLower.includes(targetWarehouseLower) || targetWarehouseLower.includes(orderWarehouseLower)) return true;
    return false;
  };
  
  const [transferOrder, setTransferOrder] = useState(null);
  const { stores: activeStores } = useActiveStores();
  const [loading, setLoading] = useState(true);
  const [showPdfView, setShowPdfView] = useState(true);
  const [receiving, setReceiving] = useState(false);
  const [sourceStoreInfo, setSourceStoreInfo] = useState(null);
  const [destStoreInfo, setDestStoreInfo] = useState(null);
  const pdfRef = useRef(null);
  
  // QR/Barcode scanning state
  const [showScanner, setShowScanner] = useState(false);
  const [scannedItems, setScannedItems] = useState({}); // { itemSku: { count: number, itemName: string, quantity: number } }
  const [scanError, setScanError] = useState("");
  const [scanSuccess, setScanSuccess] = useState("");
  const scannerRef = useRef(null);
  const html5QrCodeRef = useRef(null);
  const externalScannerInputRef = useRef(null);
  const scannedCodeBufferRef = useRef("");
  const scanTimeoutRef = useRef(null);
  const lastScannedCodeRef = useRef(""); // Track last scanned code to prevent duplicates
  const lastScanTimeRef = useRef(0); // Track last scan time for debouncing
  
  
  // Check if current user is the destination warehouse
  const isDestinationWarehouse = () => {
    if (!transferOrder || !userLocName) {
      console.log(`❌ isDestinationWarehouse: transferOrder=${!!transferOrder}, userLocName=${userLocName}`);
      return false;
    }
    const userWarehouse = mapLocNameToWarehouse(userLocName);
    const destinationWarehouse = transferOrder.destinationWarehouse || "";
    const mappedDestinationWarehouse = mapLocNameToWarehouse(destinationWarehouse);
    
    console.log(`🔍 isDestinationWarehouse check:`);
    console.log(`   userLocName: "${userLocName}"`);
    console.log(`   userWarehouse (mapped): "${userWarehouse}"`);
    console.log(`   destinationWarehouse (raw): "${destinationWarehouse}"`);
    console.log(`   destinationWarehouse (mapped): "${mappedDestinationWarehouse}"`);
    console.log(`   Match (mapped): ${userWarehouse.toLowerCase().trim() === mappedDestinationWarehouse.toLowerCase().trim()}`);
    
    // Case-insensitive comparison with trimming
    return userWarehouse.toLowerCase().trim() === mappedDestinationWarehouse.toLowerCase().trim() ||
           userWarehouse.toLowerCase().trim() === destinationWarehouse.toLowerCase().trim() ||
           userLocName.toLowerCase().trim() === destinationWarehouse.toLowerCase().trim();
  };
  
  const canReceive = () => {
    if (!transferOrder || transferOrder.status !== "in_transit" || !isDestinationWarehouse()) {
      return false;
    }
    
    // Check if all items have been scanned
    if (!transferOrder.items || transferOrder.items.length === 0) {
      return false;
    }
    
    // Verify all items are scanned with correct quantities
    for (const item of transferOrder.items) {
      const itemSku = item.itemSku || item.itemId || "";
      const expectedQuantity = parseFloat(item.quantity) || 0;
      const scanned = scannedItems[itemSku];
      
      if (!scanned || scanned.count < expectedQuantity) {
        return false;
      }
    }
    
    return true;
  };
  
  // Handle external scanner input (keyboard wedge devices)
  const handleExternalScannerInput = (e) => {
    // Clear any existing timeout
    if (scanTimeoutRef.current) {
      clearTimeout(scanTimeoutRef.current);
    }
    
    const char = e.key;
    
    // If Enter key is pressed, process the scanned code
    if (char === "Enter") {
      e.preventDefault();
      const scannedCode = scannedCodeBufferRef.current.trim();
      
      if (scannedCode.length > 0) {
        handleScannedCode(scannedCode);
        scannedCodeBufferRef.current = "";
        // Clear the input field
        if (externalScannerInputRef.current) {
          externalScannerInputRef.current.value = "";
        }
      }
      return;
    }
    
    // Ignore special keys (Shift, Ctrl, Alt, etc.)
    if (char.length > 1) {
      return;
    }
    
    // Append character to buffer
    scannedCodeBufferRef.current += char;
    
    // Set a timeout to reset buffer if no activity (handles slow typing vs fast scanning)
    scanTimeoutRef.current = setTimeout(() => {
      scannedCodeBufferRef.current = "";
    }, 100); // 100ms timeout - scanners are typically faster than this
  };

  // Initialize scanner - external barcode scanner only
  const startScanner = async () => {
    setShowScanner(true);
    setScanError("");
    setScanSuccess("");
    scannedCodeBufferRef.current = "";

    // Wait for modal DOM to render, then focus the input
    await new Promise(resolve => setTimeout(resolve, 100));
    if (externalScannerInputRef.current) {
      externalScannerInputRef.current.focus();
      externalScannerInputRef.current.value = "";
    }
  };
  
  // Stop scanner
  const stopScanner = async () => {
    try {
      if (html5QrCodeRef.current) {
        await html5QrCodeRef.current.stop();
        html5QrCodeRef.current.clear();
        html5QrCodeRef.current = null;
      }
      
      // Clear external scanner buffer and timeout
      scannedCodeBufferRef.current = "";
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = null;
      }
      
      setShowScanner(false);
      setScanError("");
      setScanSuccess("");
    } catch (err) {
      console.error("Error stopping scanner:", err);
    }
  };
  
  // Handle scanned code
  const handleScannedCode = (scannedCode) => {
    console.log(`📱 Scanned code: "${scannedCode}"`);
    
    // Debounce: Ignore scans within 500ms of the same code
    const now = Date.now();
    if (scannedCode === lastScannedCodeRef.current && now - lastScanTimeRef.current < 500) {
      console.log(`⏭️ Ignoring duplicate scan (debounced)`);
      return;
    }
    
    lastScannedCodeRef.current = scannedCode;
    lastScanTimeRef.current = now;
    
    if (!transferOrder || !transferOrder.items) {
      setScanError("No items in transfer order");
      return;
    }
    
    // Find matching item by SKU or itemId — with fallback fuzzy matching
    const matchedItem = transferOrder.items.find(item => {
      const itemSku = (item.itemSku || "").toString().trim();
      const itemId = (item.itemId || "").toString().trim();
      const itemName = (item.itemName || "").toString().trim();
      const scannedCodeTrimmed = scannedCode.trim();
      const scannedLower = scannedCodeTrimmed.toLowerCase();

      // 1. Exact match on SKU or itemId
      if (itemSku === scannedCodeTrimmed || itemId === scannedCodeTrimmed) return true;
      if (itemSku.toLowerCase() === scannedLower || itemId.toLowerCase() === scannedLower) return true;

      // 2. SKU contains scanned code or scanned code contains SKU
      if (itemSku && (itemSku.toLowerCase().includes(scannedLower) || scannedLower.includes(itemSku.toLowerCase()))) return true;

      // 3. Match against item name — check if scanned code parts appear in the name
      // e.g. scanned "BRL8/1410" → model "1410", color "BL"=BLACK, size "8"
      if (itemName) {
        const nameLower = itemName.toLowerCase();
        // Extract model number from scanned code (digits after /)
        const modelMatch = scannedCodeTrimmed.match(/\/(\d+)$/);
        const sizeMatch = scannedCodeTrimmed.match(/([A-Z]+)(\d+)\//);
        if (modelMatch && sizeMatch) {
          const model = modelMatch[1];
          const size = sizeMatch[2];
          if (nameLower.includes(model) && nameLower.includes(`/${size}`)) return true;
          if (nameLower.includes(model) && nameLower.endsWith(`/${size}`)) return true;
        }
        // Also try: scanned code without separators vs name without separators
        const scannedNorm = scannedLower.replace(/[^a-z0-9]/g, "");
        const nameNorm = nameLower.replace(/[^a-z0-9]/g, "");
        if (scannedNorm.length > 3 && nameNorm.includes(scannedNorm)) return true;
      }

      return false;
    });
    
    if (!matchedItem) {
      setScanError(`Item not found in transfer order: ${scannedCode}`);
      setTimeout(() => setScanError(""), 3000);
      console.log(`❌ Item not found: "${scannedCode}"`);
      return;
    }
    
    const itemSku = matchedItem.itemSku || matchedItem.itemId || "";
    const expectedQuantity = parseFloat(matchedItem.quantity) || 0;
    
    // Use functional update to ensure we have the latest state
    setScannedItems(prev => {
      const currentScanned = prev[itemSku] || { count: 0, itemName: matchedItem.itemName, quantity: expectedQuantity };
      
      if (currentScanned.count >= expectedQuantity) {
        setScanError(`${matchedItem.itemName} already scanned (${currentScanned.count}/${expectedQuantity})`);
        setTimeout(() => setScanError(""), 3000);
        console.log(`⚠️ Already scanned: ${matchedItem.itemName}`);
        return prev; // Don't update state
      }
      
      // Update scanned count
      const newCount = currentScanned.count + 1;
      
      setScanSuccess(`✅ Scanned: ${matchedItem.itemName} (${newCount}/${expectedQuantity})`);
      setTimeout(() => setScanSuccess(""), 2000);
      
      console.log(`✅ Scanned successfully: ${matchedItem.itemName} (${newCount}/${expectedQuantity})`);
      console.log(`📷 Scanner should remain open for next scan`);
      
      // Refocus external scanner input for next scan
      setTimeout(() => {
        if (externalScannerInputRef.current) {
          externalScannerInputRef.current.focus();
        }
      }, 100);
      
      // Play beep sound (optional)
      try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.value = 800;
        oscillator.type = "sine";
        
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
        
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.1);
      } catch (e) {
        // Ignore audio errors
      }
      
      // Return updated state
      return {
        ...prev,
        [itemSku]: {
          ...currentScanned,
          count: newCount
        }
      };
    });
  };
  
  // Reset scanned items
  const resetScannedItems = () => {
    setScannedItems({});
    setScanError("");
    setScanSuccess("");
  };
  
  // Cleanup scanner on unmount
  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current) {
        html5QrCodeRef.current.stop().catch(() => {});
      }
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
      }
    };
  }, []);
  
  // Format date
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
  
  // Fetch transfer order
  useEffect(() => {
    const fetchTransferOrder = async () => {
      setLoading(true);
      try {
        const response = await fetch(`${API_URL}/api/inventory/transfer-orders/${id}`);
        if (!response.ok) throw new Error("Failed to fetch transfer order");
        const data = await response.json();

        // Enforce store-context access:
        // - Warehouse users can view all
        // - Admin/store users can only view orders where their selected store is source or destination
        //   (draft orders only visible to the source)
        if (shouldEnforceStoreContext && userWarehouse) {
          const matchesSource = matchesWarehouse(data?.sourceWarehouse, userWarehouse);
          const matchesDest = matchesWarehouse(data?.destinationWarehouse, userWarehouse);

          const isDraft = data?.status === 'draft';
          const canView = isDraft ? matchesSource : (matchesSource || matchesDest);

          if (!canView) {
            alert("You don't have access to view this transfer order for the currently selected store.");
            navigate("/inventory/transfer-orders");
            return;
          }
        }

        setTransferOrder(data);
        
        // Fetch store information for source and destination
        if (data.sourceWarehouse) {
          fetchStoreInfo(data.sourceWarehouse, 'source');
        }
        if (data.destinationWarehouse) {
          fetchStoreInfo(data.destinationWarehouse, 'destination');
        }
      } catch (error) {
        console.error("Error fetching transfer order:", error);
        alert("Failed to load transfer order");
        navigate("/inventory/transfer-orders");
      } finally {
        setLoading(false);
      }
    };
    
    const fetchStoreInfo = async (warehouseName, type) => {
      try {
        // Fetch all users/stores
        const response = await fetch(`${API_URL}/user/getAllUsers`);
        if (response.ok) {
          const data = await response.json();
          const stores = data.users || [];
          
          // Find matching store by warehouse name
          const store = stores.find(s => {
            const storeName = (s.username || '').toLowerCase().trim();
            const searchName = (warehouseName || '').toLowerCase().trim();
            
            // Remove common prefixes for matching
            const storeBase = storeName.replace(/^[a-z]{1,2}[.\-]\s*/i, '').trim();
            const searchBase = searchName.replace(/^[a-z]{1,2}[.\-]\s*/i, '').trim();
            
            // Try exact match first
            if (storeName === searchName) return true;
            
            // Try base name match
            if (storeBase === searchBase) return true;
            
            // Try partial match
            if (storeName.includes(searchName) || searchName.includes(storeName)) return true;
            if (storeBase.includes(searchBase) || searchBase.includes(storeBase)) return true;
            
            return false;
          });
          
          if (store) {
            if (type === 'source') {
              setSourceStoreInfo(store);
            } else {
              setDestStoreInfo(store);
            }
          }
        }
      } catch (error) {
        console.error(`Error fetching ${type} store info:`, error);
      }
    };
    
    if (id) {
      fetchTransferOrder();
    }
  }, [id, API_URL, navigate, shouldEnforceStoreContext, userWarehouse]);
  
  const handlePrint = async () => {
    if (!pdfRef.current || !transferOrder) return;

    try {
      // Dynamically import html2pdf to handle module loading
      const html2pdfModule = await import("html2pdf.js");
      const html2pdf = html2pdfModule.default || html2pdfModule;
      
      const element = pdfRef.current;
      const opt = {
        margin: [10, 10, 10, 10],
        filename: `TransferOrder_${transferOrder.transferOrderNumber || id}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };

      await html2pdf().set(opt).from(element).save();
    } catch (error) {
      console.error("Error generating PDF:", error);
      // Fallback to print dialog if PDF generation fails
      alert("PDF generation failed. Opening print dialog instead.");
      window.print();
    }
  };

  // ─── BARCODE PRINTING STATE ────────────────────────────────────
  const [catalogItems, setCatalogItems] = useState([]);
  const [tagPrintToast, setTagPrintToast] = useState(null);

  const showTagToast = (message, type = "info") => {
    setTagPrintToast({ message, type });
    setTimeout(() => setTagPrintToast(null), 3000);
  };

  // Fetch full shoe sales / jewelry items catalog to enrich transfer order items with accurate MRP, itemCode, etc.
  useEffect(() => {
    let isMounted = true;
    const fetchCatalog = async () => {
      try {
        const response = await fetch(`${API_URL}/api/shoe-sales/items?page=1&limit=10000`);
        if (response.ok && isMounted) {
          const data = await response.json();
          const itemsList = Array.isArray(data) ? data : (data.items || data.data || []);
          setCatalogItems(itemsList);
        }
      } catch (err) {
        console.error("Error loading catalog items for transfer order:", err);
      }
    };
    fetchCatalog();
    return () => {
      isMounted = false;
    };
  }, [API_URL]);

  // Helper to generate guaranteed non-repeating 10-digit sequential unique product code / SKU
  const getNextUniqueProductCode = () => {
    const STORAGE_KEY = "brynex_last_unique_code_seq";
    let lastCode = parseInt(localStorage.getItem(STORAGE_KEY), 10);
    if (isNaN(lastCode) || lastCode < 1000015000) {
      lastCode = 1000015982;
    }
    const nextCode = lastCode + 1;
    localStorage.setItem(STORAGE_KEY, nextCode.toString());
    return nextCode.toString();
  };

  // Get sequential piece codes for an item with quantity >= 1
  const getPieceCodesForItem = (item) => {
    const qty = Math.max(1, Math.round(parseFloat(item.quantity) || 1));
    const baseCodeStr = String(item.itemSku || item.sku || "").trim();
    if (qty === 1) {
      return [baseCodeStr || getNextUniqueProductCode()];
    }
    const codes = [];
    const isNumericBase = /^\d+$/.test(baseCodeStr);
    if (isNumericBase) {
      const baseNum = parseInt(baseCodeStr, 10);
      for (let i = 0; i < qty; i++) {
        codes.push(String(baseNum + i));
      }
    } else {
      for (let i = 0; i < qty; i++) {
        codes.push(baseCodeStr ? `${baseCodeStr}-${i + 1}` : getNextUniqueProductCode());
      }
    }
    return codes;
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


  // Generate standalone, clean and isolated HTML document for thermal printing (92mm x 12mm Dual-Wing - identical to Bills.jsx)
  const generateTagPrintHtml = (tagItems) => {
    const pagesHtml = tagItems
      .map(
        (tag) => `
      <div class="tag-page">
        <div class="tag-left">
          ${tag.storeName ? `<div class="store-title">${tag.storeName}</div>` : ""}
          <div class="code-wrap">
            ${tag.isQr && tag.imgData ? `<img src="${tag.imgData}" class="qr-img" alt="QR Code" />` : (tag.barcodeSvg || "")}
          </div>
          <div class="serial-code">${tag.unitCode}</div>
        </div>
        <div class="tag-right">
          <div class="sku-code">${tag.currentDNo || tag.unitCode}</div>
          <div class="item-title">${tag.itemName || "Jewelry Item"}</div>
          <div class="price-tag">Rs. ${tag.formattedPrice}</div>
        </div>
      </div>
    `
      )
      .join("");

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Print Jewelry Tags - Transfer Order</title>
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
    iframe.style.top = "-9999px";
    iframe.style.left = "-9999px";
    iframe.style.width = "3.62in";
    iframe.style.height = "0.47in";
    iframe.style.border = "none";
    iframe.style.zIndex = "-9999";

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

    iframe.onload = doPrint;
    iframe.srcdoc = htmlContent;
  };

  // Helper to ensure catalog items are loaded on demand for the items being printed
  const getCatalogForItems = async (itemsToPrint) => {
    let currentCatalog = Array.isArray(catalogItems) ? [...catalogItems] : [];

    // If catalog is empty, fetch the catalog immediately
    if (currentCatalog.length === 0) {
      try {
        const response = await fetch(`${API_URL}/api/shoe-sales/items?page=1&limit=10000`);
        if (response.ok) {
          const data = await response.json();
          const itemsList = Array.isArray(data) ? data : (data.items || data.data || []);
          if (itemsList.length > 0) {
            currentCatalog = itemsList;
            setCatalogItems(itemsList);
          }
        }
      } catch (err) {
        console.error("Error loading catalog items on demand:", err);
      }
    }

    // For any item in itemsToPrint that is still not matched in currentCatalog, fetch directly
    const itemsNeedingLookup = (itemsToPrint || []).filter(item => {
      const itemSkuNorm = String(item.itemSku || "").trim().toLowerCase();
      const itemIdNorm = String(item.itemId || "").trim().toLowerCase();
      return !currentCatalog.some(c => {
        const cSku = String(c.sku || "").trim().toLowerCase();
        const cId = String(c._id || c.id || "").trim().toLowerCase();
        if (itemSkuNorm && cSku && itemSkuNorm === cSku) return true;
        if (itemIdNorm && cId && itemIdNorm === cId) return true;
        return false;
      });
    });

    if (itemsNeedingLookup.length > 0) {
      const directFetches = await Promise.all(
        itemsNeedingLookup.map(async (m) => {
          try {
            if (m.itemId) {
              const res = await fetch(`${API_URL}/api/shoe-sales/items/${m.itemId}`);
              if (res.ok) return await res.json();
            }
            if (m.itemSku) {
              const res = await fetch(`${API_URL}/api/shoe-sales/items?search=${encodeURIComponent(m.itemSku)}`);
              if (res.ok) {
                const data = await res.json();
                const list = Array.isArray(data) ? data : (data.items || data.data || []);
                const exactSku = list.find(it => String(it.sku || "").trim().toLowerCase() === String(m.itemSku || "").trim().toLowerCase());
                if (exactSku) return exactSku;
                if (list.length > 0) return list[0];
              }
            }
          } catch (e) {
            console.error("Error fetching single item detail for print:", e);
          }
          return null;
        })
      );

      const validDirect = directFetches.filter(Boolean);
      if (validDirect.length > 0) {
        currentCatalog = [...currentCatalog, ...validDirect];
        setCatalogItems(currentCatalog);
      }
    }

    return currentCatalog;
  };

  // Build tag items list for printing (100% matched to Bills.jsx barcode layout)
  const buildTagItemsForItems = (itemsList, activeCatalog = catalogItems) => {
    const tagItems = [];
    const catalogSource = Array.isArray(activeCatalog) && activeCatalog.length > 0 ? activeCatalog : catalogItems;

    for (const item of itemsList) {
      const itemSkuNorm = String(item.itemSku || "").trim().toLowerCase();
      const itemIdNorm = String(item.itemId || "").trim().toLowerCase();
      const itemNameNorm = String(item.itemName || "").trim().toLowerCase();

      // Find in catalog items: ALWAYS match by unique SKU or ID first!
      const matched =
        (catalogSource || []).find((c) => {
          const cSku = String(c.sku || "").trim().toLowerCase();
          const cId = String(c._id || c.id || "").trim().toLowerCase();
          if (itemSkuNorm && cSku && itemSkuNorm === cSku) return true;
          if (itemIdNorm && cId && itemIdNorm === cId) return true;
          return false;
        }) ||
        (!itemSkuNorm && !itemIdNorm
          ? (catalogSource || []).find((c) => {
              const cName = String(c.itemName || c.name || "").trim().toLowerCase();
              return itemNameNorm && cName && itemNameNorm === cName;
            })
          : null);

      // Strictly show MRP only. Never show or fallback to sellingPrice or cost rate.
      const rawMrp =
        matched?.mrp !== undefined && matched?.mrp !== null && String(matched.mrp).trim() !== ""
          ? matched.mrp
          : (item?.mrp !== undefined && item?.mrp !== null && String(item.mrp).trim() !== ""
              ? item.mrp
              : 0);

      const parsedMrp = parseFloat(rawMrp);
      const resolvedMrp = !isNaN(parsedMrp) && parsedMrp >= 0 ? parsedMrp : 0;

      const uiItemCode = (
        matched?.itemCode ||
        matched?.designNo ||
        matched?.dNo ||
        (matched?.sku && !/^\d{10}$/.test(String(matched.sku).trim()) ? matched.sku : "") ||
        item.itemCode ||
        item.designNo ||
        ""
      ).trim();

      const itemName = (item.itemName || matched?.itemName || "Jewelry Item").trim();
      const formattedPrice = resolvedMrp % 1 === 0 ? resolvedMrp.toFixed(0) : resolvedMrp.toFixed(2);
      const qty = Math.max(1, Math.round(parseFloat(item.quantity) || 1));
      const pieceCodes = getPieceCodesForItem(item);

      for (let i = 0; i < qty; i++) {
        const unitCode = pieceCodes[i] || item.itemSku || getNextUniqueProductCode();
        const currentDNo = uiItemCode || unitCode;
        const barcodeSvg = generateBarcodeSvg(unitCode);

        tagItems.push({
          unitCode,
          currentDNo,
          itemName,
          storeName: "", // In Bills page, storeName is "" so there's no store header, matching Image 1
          formattedPrice,
          barcodeSvg,
          isQr: false
        });
      }
    }

    return tagItems;
  };

  // Direct print barcode for all items in this transfer order (like in Bills page)
  const handlePrintAllBarcodes = async () => {
    if (!transferOrder || !transferOrder.items || transferOrder.items.length === 0) {
      alert("No items in this transfer order to print.");
      return;
    }

    showTagToast("Preparing barcode labels...", "loading");

    const activeCatalog = await getCatalogForItems(transferOrder.items);
    const tagItems = buildTagItemsForItems(transferOrder.items, activeCatalog);
    if (tagItems.length === 0) {
      alert("No items found to generate barcodes.");
      return;
    }

    showTagToast(`Opening print dialog for ${tagItems.length} tag(s)...`, "loading");
    const htmlContent = generateTagPrintHtml(tagItems);
    printThermalHtml(htmlContent);
  };

  // Direct print barcode for a single item row (like in Bills page)
  const handlePrintSingleItemBarcode = async (item) => {
    if (!item) return;

    showTagToast("Preparing barcode label...", "loading");

    const activeCatalog = await getCatalogForItems([item]);
    const tagItems = buildTagItemsForItems([item], activeCatalog);
    if (tagItems.length === 0) {
      alert("Could not generate barcode for this item.");
      return;
    }

    const qty = Math.max(1, Math.round(parseFloat(item.quantity) || 1));
    showTagToast(`Opening print dialog for ${qty} tag(s)...`, "loading");
    const htmlContent = generateTagPrintHtml(tagItems);
    printThermalHtml(htmlContent);
  };









  const handleReceive = async () => {
    if (!canReceive()) {
      alert("You can only receive transfer orders that are in transit and destined to your warehouse.");
      return;
    }
    
    const confirmed = await window.rfConfirm({
      title: "Receive Transfer Order?",
      description: "Are you sure you want to receive this transfer order? This will update the stock in your warehouse.",
      confirmLabel: "Receive Order",
      variant: "primary",
    });
    if (!confirmed) {
      return;
    }
    
    setReceiving(true);
    try {
      const response = await fetch(`${API_URL}/api/inventory/transfer-orders/${id}/receive`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user?.email || user?._id || user?.id || "",
          "x-user-name": user?.username || user?.name || user?.email || "",
        },
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to receive transfer order");
      }
      
      const data = await response.json();
      
      // Show detailed stock update information
      if (data.stockUpdates && Array.isArray(data.stockUpdates)) {
        const successful = data.stockUpdates.filter(u => u.status === "success");
        const failed = data.stockUpdates.filter(u => u.status !== "success");
        
        let message = `Transfer order received successfully!\n\n${successful.length} items updated in ${transferOrder.destinationWarehouse}:\n\n`;
        
        // Show individual breakdown if <= 5 items, or summary for large orders (e.g. 150 items)
        if (successful.length <= 5) {
          successful.forEach(update => {
            const stockBefore = update.stockBefore !== undefined ? update.stockBefore : null;
            const stockAfter = update.stockAfter !== undefined ? update.stockAfter : null;
            const received = update.quantity || 0;
            
            if (stockBefore !== null && stockAfter !== null && stockBefore !== undefined && stockAfter !== undefined) {
              message += `✅ ${update.itemName}:\n`;
              message += `   Previous stock: ${stockBefore}\n`;
              message += `   Received: +${received}\n`;
              message += `   New total: ${stockAfter}\n\n`;
            } else {
              message += `✅ ${update.itemName}: +${received} units\n`;
            }
          });
        } else {
          message += `✅ Total ${successful.length} products added to stock.\n`;
        }
        
        if (failed.length > 0) {
          message += `\n⚠️ Failed to update (${failed.length} items):\n`;
          failed.slice(0, 5).forEach(update => {
            const errorMsg = update.error || update.message || "Unknown error";
            message += `❌ ${update.itemName}: ${errorMsg}\n`;
          });
          if (failed.length > 5) {
            message += `...and ${failed.length - 5} more items.\n`;
          }
        }
        
        message += `\n📦 Items are now available in your Items page.`;
        
        alert(message);
      } else {
        alert("Transfer order received successfully! Stock has been updated.\n\n📦 Items are now available in your Items page.");
      }
      
      // Stop scanner if active
      if (showScanner) {
        await stopScanner();
      }
      
      // Reset scanned items
      resetScannedItems();
      
      // Refresh the transfer order data
      const refreshResponse = await fetch(`${API_URL}/api/inventory/transfer-orders/${id}`);
      if (refreshResponse.ok) {
        const refreshedData = await refreshResponse.json();
        setTransferOrder(refreshedData);
      }
      
      // Dispatch event to refresh items page if it's open
      window.dispatchEvent(new CustomEvent('transferOrderReceived', { 
        detail: { destinationWarehouse: transferOrder.destinationWarehouse } 
      }));
    } catch (error) {
      console.error("Error receiving transfer order:", error);
      
      // Fallback check: if network timed out or failed to fetch, check if the server completed it
      try {
        const checkResponse = await fetch(`${API_URL}/api/inventory/transfer-orders/${id}`);
        if (checkResponse.ok) {
          const checkData = await checkResponse.json();
          if (checkData.status === "transferred") {
            setTransferOrder(checkData);
            if (showScanner) {
              await stopScanner();
            }
            resetScannedItems();
            window.dispatchEvent(new CustomEvent('transferOrderReceived', { 
              detail: { destinationWarehouse: checkData.destinationWarehouse } 
            }));
            alert(`Transfer order was received and updated successfully on the server!\n\n📦 Items are now available in ${checkData.destinationWarehouse}.`);
            return;
          }
        }
      } catch (checkErr) {
        console.warn("Fallback order status check failed:", checkErr);
      }
      
      alert(`Failed to receive transfer order: ${error.message}`);
    } finally {
      setReceiving(false);
    }
  };
  
  if (loading) {
    return (
      <div className={`transition-all duration-300 p-6 bg-[#FAFAFA] min-h-screen flex items-center justify-center ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
        <div className="text-[#64748b]">Loading transfer order...</div>
      </div>
    );
  }
  
  if (!transferOrder) {
    return (
      <div className={`transition-all duration-300 p-6 bg-[#FAFAFA] min-h-screen flex items-center justify-center ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
        <div className="text-center">
          <p className="text-[#64748b] mb-4">Transfer order not found</p>
          <Link
            to="/inventory/transfer-orders"
            className="text-[#F2572B] hover:underline"
          >
            Back to Transfer Orders
          </Link>
        </div>
      </div>
    );
  }
  
  const totalQuantity = transferOrder.items?.reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0) || 0;
  const statusLabel = transferOrder.status === "transferred" ? "Transferred" : transferOrder.status === "in_transit" ? "In Transit" : "Draft";
  
  // GSTIN of each store (from Manage Stores); blank when none is set
  const sourceGstin = (sourceStoreInfo?.gst || "").toString().trim() || getStoreGstin(activeStores, transferOrder?.sourceWarehouse);
  const destGstin = (destStoreInfo?.gst || "").toString().trim() || getStoreGstin(activeStores, transferOrder?.destinationWarehouse);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#212121]">
      <Header title="Transfer Order Details" />
      <div className={`transition-all duration-300 ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
        {/* Clean Page Title Header */}
        <div className="bg-white px-6 md:px-8 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h1 className="text-[18px] font-semibold text-[#212121]">Transfer Order Details</h1>
        </div>
        <div className="p-5 md:p-6">
      {/* Top Bar with Actions */}
      <div className="mb-4 flex items-center justify-between bg-white rounded-lg border border-[#e2e8f0] px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            to="/inventory/transfer-orders"
            state={{ refresh: true }}
            className="inline-flex items-center gap-2 rounded-md border border-[#d4dcf4] bg-white px-3 py-1.5 text-sm font-medium text-[#111827] hover:bg-[#f3f4f6]"
          >
            <ArrowLeft size={16} />
          </Link>
          {isAdmin && (
            <Link
              to={`/inventory/transfer-orders/${id}/edit`}
              className="inline-flex items-center gap-2 rounded-md border border-[#d4dcf4] bg-white px-3 py-1.5 text-sm font-medium text-[#111827] hover:bg-[#f3f4f6]"
            >
              <Edit size={16} />
              Edit
            </Link>
          )}
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-md border border-[#d4dcf4] bg-white px-3 py-1.5 text-sm font-medium text-[#111827] hover:bg-[#f3f4f6]"
          >
            <Printer size={16} />
            PDF/Print
          </button>
          <button
            type="button"
            onClick={handlePrintAllBarcodes}
            className="inline-flex items-center gap-2 rounded-md border border-purple-200 bg-purple-50 px-3.5 py-1.5 text-sm font-semibold text-purple-700 hover:bg-purple-100 hover:border-purple-300 transition-colors shadow-xs cursor-pointer"
            title="Print barcode labels directly for all items (like in Bills page)"
          >
            <Barcode size={16} className="text-purple-600" />
            Print Barcode
          </button>
          {transferOrder?.status === "in_transit" && isDestinationWarehouse() && (
            <>
              {!showScanner ? (
                <button
                  onClick={startScanner}
                  className="inline-flex items-center gap-2 rounded-md bg-[#F2572B] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#D9431A]"
                >
                  <Scan size={16} />
                  Start Scanning
                </button>
              ) : (
                <button
                  onClick={stopScanner}
                  className="inline-flex items-center gap-2 rounded-md bg-[#ef4444] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#dc2626]"
                >
                  <X size={16} />
                  Stop Scanner
                </button>
              )}
              <button
                onClick={handleReceive}
                disabled={receiving || !canReceive()}
                className="inline-flex items-center gap-2 rounded-md bg-[#10b981] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#059669] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <PackageCheck size={16} />
                {receiving ? "Receiving..." : canReceive() ? "Receive" : "Scan All Items First"}
              </button>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-[#4b5563] cursor-pointer">
            <input
              type="checkbox"
              checked={showPdfView}
              onChange={(e) => setShowPdfView(e.target.checked)}
              className="h-4 w-4 rounded border-[#d1d5db] text-[#4f46e5] focus:ring-[#4338ca]"
            />
            Show PDF View
          </label>
          <button className="inline-flex items-center gap-2 rounded-md bg-[#F2572B] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#D9431A]">
            Customize
          </button>
        </div>
      </div>
      
      {/* Document View */}
      {showPdfView && (
        <div ref={pdfRef} className="bg-white rounded-lg shadow-lg border border-[#e2e8f0] overflow-hidden print:shadow-none print:border-0" style={{ maxWidth: '210mm', margin: '0 auto', position: 'relative' }}>
          {/* Status Banner - Diagonal Overlay (Top Left) */}
          {transferOrder.status === "transferred" && (
            <div 
              className="absolute top-0 left-0 bg-[#10b981] text-white px-16 py-2 text-xs font-bold uppercase tracking-wider shadow-lg z-10"
              style={{
                transform: 'rotate(-45deg)',
                transformOrigin: 'top left',
                marginLeft: '-35px',
                marginTop: '25px',
                letterSpacing: '0.1em',
              }}
            >
              {statusLabel}
            </div>
          )}
          {transferOrder.status === "in_transit" && (
            <div 
              className="absolute top-0 left-0 bg-[#F2572B] text-white px-16 py-2 text-xs font-bold uppercase tracking-wider shadow-lg z-10"
              style={{
                transform: 'rotate(-45deg)',
                transformOrigin: 'top left',
                marginLeft: '-35px',
                marginTop: '25px',
                letterSpacing: '0.1em',
              }}
            >
              {statusLabel}
            </div>
          )}
          
          <div className="p-10 print:p-8" style={{ paddingTop: '60px' }}>
            {/* Header */}
            <div className="mb-8">
              <h1 className="text-5xl font-bold text-[#111827] mb-6" style={{ letterSpacing: '0.01em', lineHeight: '1.2' }}>Transfer Order</h1>
              
              <div className="space-y-2 text-sm">
                <div>
                  <span className="font-semibold text-[#374151]">TransferOrder# </span>
                  <span className="text-[#111827]">{transferOrder.transferOrderNumber || "-"}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#374151]">Date </span>
                  <span className="text-[#111827]">{formatDate(transferOrder.date)}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#374151]">Date of Transfer </span>
                  <span className="text-[#111827]">{formatDate(transferOrder.updatedAt)}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#374151]">Created By </span>
                  <span className="text-[#111827]">{transferOrder.createdBy || "-"}</span>
                </div>
              </div>
            </div>
            
            {/* Party Details Section - Two Columns */}
            <div className="mb-8 grid grid-cols-2 gap-4">
              {/* Source Warehouse */}
              <div className="border border-[#d1d5db] rounded p-4 bg-[#fafafa]">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6b7280] mb-3">Source Warehouse</h3>
                <div className="space-y-1 text-sm text-[#111827] leading-relaxed">
                  <div className="font-medium">{transferOrder.sourceWarehouse || "-"}</div>
                  {sourceStoreInfo?.address && (
                    <div className="text-[#6b7280]">{sourceStoreInfo.address}</div>
                  )}
                  {!sourceStoreInfo?.address && (
                    <>
                      <div className="text-[#6b7280]">Kerala</div>
                      <div className="text-[#6b7280]">India</div>
                    </>
                  )}
                  {sourceGstin && (
                    <div className="text-[#6b7280] mt-2">GSTIN {sourceGstin}</div>
                  )}
                  {sourceStoreInfo?.phone && (
                    <div className="text-[#6b7280]">{sourceStoreInfo.phone}</div>
                  )}
                </div>
              </div>
              
              {/* Destination Warehouse */}
              <div className="border border-[#d1d5db] rounded p-4 bg-[#fafafa]">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6b7280] mb-3">Destination Warehouse</h3>
                <div className="space-y-1 text-sm text-[#111827] leading-relaxed">
                  <div className="font-medium">{transferOrder.destinationWarehouse || "-"}</div>
                  {destStoreInfo?.address && (
                    <div className="text-[#6b7280]">{destStoreInfo.address}</div>
                  )}
                  {!destStoreInfo?.address && (
                    <>
                      <div className="text-[#6b7280]">Kerala</div>
                      <div className="text-[#6b7280]">India</div>
                    </>
                  )}
                  {destGstin && (
                    <div className="text-[#6b7280] mt-2">GSTIN {destGstin}</div>
                  )}
                  {destStoreInfo?.phone && (
                    <div className="text-[#6b7280]">{destStoreInfo.phone}</div>
                  )}
                </div>
              </div>
            </div>
            
            {/* Items Table */}
            <div className="mb-8">
              <table className="w-full border-collapse border border-[#d1d5db]">
                <thead>
                  <tr className="bg-[#f9fafb]">
                    <th className="border border-[#d1d5db] px-4 py-3 text-left text-xs font-semibold text-[#374151]">#</th>
                    <th className="border border-[#d1d5db] px-4 py-3 text-left text-xs font-semibold text-[#374151]">Item & Description</th>
                    <th className="border border-[#d1d5db] px-4 py-3 text-left text-xs font-semibold text-[#374151]">HSN/SAC</th>
                    <th className="border border-[#d1d5db] px-4 py-3 text-right text-xs font-semibold text-[#374151]">Qty</th>
                    <th className="border border-[#d1d5db] px-3 py-3 text-center text-xs font-semibold text-[#374151] print:hidden" data-html2canvas-ignore="true">Print Code</th>
                  </tr>
                </thead>
                <tbody>
                  {transferOrder.items && transferOrder.items.length > 0 ? (
                    transferOrder.items.map((item, index) => (
                      <tr key={index} className="hover:bg-[#f9fafb]">
                        <td className="border border-[#d1d5db] px-4 py-3 text-sm text-[#111827]">{index + 1}</td>
                        <td className="border border-[#d1d5db] px-4 py-3 text-sm text-[#111827]">
                          <div className="font-medium">{item.itemName || "-"}</div>
                          {item.itemSku && (
                            <div className="text-xs text-[#6b7280] mt-1">SKU: {item.itemSku}</div>
                          )}
                        </td>
                        <td className="border border-[#d1d5db] px-4 py-3 text-sm text-[#6b7280]">61051010</td>
                        <td className="border border-[#d1d5db] px-4 py-3 text-sm text-right text-[#111827] font-medium">
                          {parseFloat(item.quantity || 0).toFixed(2)} pcs
                        </td>
                        <td className="border border-[#d1d5db] px-3 py-2 text-center text-sm print:hidden" data-html2canvas-ignore="true">
                          <button
                            type="button"
                            onClick={() => handlePrintSingleItemBarcode(item)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-purple-700 bg-purple-50 hover:bg-purple-100 rounded border border-purple-200 transition-colors shadow-2xs cursor-pointer"
                            title={`Print barcode directly for ${item.itemName || "item"}`}
                          >
                            <Barcode size={13} className="text-purple-600" />
                            <span>Print</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="5" className="border border-[#d1d5db] px-4 py-8 text-center text-sm text-[#6b7280]">
                        No items found
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-[#f9fafb]">
                    <td colSpan="3" className="border border-[#d1d5db] px-4 py-3 text-right text-sm font-semibold text-[#374151]">
                      Total quantity
                    </td>
                    <td className="border border-[#d1d5db] px-4 py-3 text-right text-sm font-bold text-[#111827]">
                      {totalQuantity.toFixed(2)}
                    </td>
                    <td className="border border-[#d1d5db] print:hidden" data-html2canvas-ignore="true"></td>
                  </tr>
                </tfoot>
              </table>
            </div>
            
            {/* Footer Section */}
            <div className="grid grid-cols-2 gap-8 mt-8 pt-6 border-t border-[#d1d5db]">
              <div>
                <div className="mb-1">
                  <span className="text-sm font-semibold text-[#374151]">Reason </span>
                  <span className="text-sm text-[#111827]">{transferOrder.reason || "-"}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="mb-4">
                  <div className="text-sm font-semibold text-[#374151] mb-2">Authorized Signature</div>
                  <div className="border-b-2 border-[#111827] w-48 ml-auto"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Non-PDF View (if toggle is off) */}
      {!showPdfView && (
        <div className="bg-white rounded-lg shadow-lg border border-[#e2e8f0] p-8">
          <div className="mb-6">
            <div className="flex items-center justify-between mb-4">
              <h1 className="text-2xl font-bold text-[#1e293b]">
                Transfer Order: {transferOrder.transferOrderNumber}
              </h1>
              <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                transferOrder.status === "transferred"
                  ? "bg-[#ecfdf5] text-[#047857]"
                  : transferOrder.status === "in_transit"
                  ? "bg-[#dbeafe] text-[#1e40af]"
                  : "bg-[#f3f4f6] text-[#6b7280]"
              }`}>
                {statusLabel}
              </span>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-6 mb-6">
            <div>
              <span className="text-sm font-semibold text-[#64748b]">Date: </span>
              <span className="text-sm text-[#1e293b]">{formatDate(transferOrder.date)}</span>
            </div>
            <div>
              <span className="text-sm font-semibold text-[#64748b]">Created By: </span>
              <span className="text-sm text-[#1e293b]">{transferOrder.createdBy || "-"}</span>
            </div>
            <div>
              <span className="text-sm font-semibold text-[#64748b]">Source Warehouse: </span>
              <span className="text-sm text-[#1e293b]">{transferOrder.sourceWarehouse || "-"}</span>
            </div>
            <div>
              <span className="text-sm font-semibold text-[#64748b]">Destination Warehouse: </span>
              <span className="text-sm text-[#1e293b]">{transferOrder.destinationWarehouse || "-"}</span>
            </div>
          </div>
          
          {/* Scanning Progress Section */}
          {transferOrder?.status === "in_transit" && isDestinationWarehouse() && (
            <div className="mb-6 p-4 bg-[#f0f9ff] border border-[#bae6fd] rounded-lg">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-[#0369a1]">Scanning Progress</h3>
                <button
                  onClick={resetScannedItems}
                  className="text-xs text-[#0369a1] hover:text-[#075985] underline"
                >
                  Reset
                </button>
              </div>
              <div className="space-y-2">
                {transferOrder.items?.map((item, index) => {
                  const itemSku = item.itemSku || item.itemId || "";
                  const expectedQuantity = parseFloat(item.quantity) || 0;
                  const scanned = scannedItems[itemSku];
                  const scannedCount = scanned?.count || 0;
                  const isComplete = scannedCount >= expectedQuantity;
                  
                  return (
                    <div key={index} className="flex items-center justify-between p-2 bg-white rounded border border-[#bae6fd]">
                      <div className="flex-1">
                        <div className="text-sm font-medium text-[#1e293b]">{item.itemName || "-"}</div>
                        <div className="text-xs text-[#64748b]">SKU: {itemSku || "N/A"}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-sm text-[#1e293b]">
                          <span className={isComplete ? "text-[#10b981] font-semibold" : "text-[#64748b]"}>
                            {scannedCount}
                          </span>
                          <span className="text-[#64748b]"> / {expectedQuantity}</span>
                        </div>
                        {isComplete ? (
                          <CheckCircle size={20} className="text-[#10b981]" />
                        ) : (
                          <div className="w-5 h-5 border-2 border-[#94a3b8] rounded-full" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {scanSuccess && (
                <div className="mt-3 p-2 bg-[#d1fae5] border border-[#10b981] rounded text-sm text-[#047857]">
                  {scanSuccess}
                </div>
              )}
              {scanError && (
                <div className="mt-3 p-2 bg-[#fee2e2] border border-[#ef4444] rounded text-sm text-[#dc2626]">
                  {scanError}
                </div>
              )}
            </div>
          )}
          
          <div className="mb-6">
            <h3 className="text-sm font-semibold text-[#64748b] mb-3">Items</h3>
            <div className="border border-[#e2e8f0] rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-[#FAFAFA]">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-[#64748b]">Item</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-[#64748b]">Quantity</th>
                    {transferOrder?.status === "in_transit" && isDestinationWarehouse() && (
                      <th className="px-4 py-3 text-center text-xs font-semibold text-[#64748b]">Scanned</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {transferOrder.items?.map((item, index) => {
                    const itemSku = item.itemSku || item.itemId || "";
                    const scanned = scannedItems[itemSku];
                    const scannedCount = scanned?.count || 0;
                    const expectedQuantity = parseFloat(item.quantity) || 0;
                    const isComplete = scannedCount >= expectedQuantity;
                    
                    return (
                    <tr key={index} className="border-t border-[#e2e8f0]">
                        <td className="px-4 py-3 text-sm text-[#1e293b]">
                          <div>{item.itemName || "-"}</div>
                          {item.itemSku && (
                            <div className="text-xs text-[#64748b]">SKU: {item.itemSku}</div>
                          )}
                        </td>
                      <td className="px-4 py-3 text-sm text-right text-[#1e293b]">
                          {expectedQuantity.toFixed(2)} pcs
                        </td>
                        {transferOrder?.status === "in_transit" && isDestinationWarehouse() && (
                          <td className="px-4 py-3 text-sm text-center">
                            {isComplete ? (
                              <CheckCircle size={20} className="text-[#10b981] mx-auto" />
                            ) : (
                              <span className="text-[#64748b]">{scannedCount}/{expectedQuantity}</span>
                            )}
                      </td>
                        )}
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          
          {transferOrder.reason && (
            <div className="mb-4">
              <span className="text-sm font-semibold text-[#64748b]">Reason: </span>
              <span className="text-sm text-[#1e293b]">{transferOrder.reason}</span>
            </div>
          )}
        </div>
      )}
      
      {/* QR/Barcode Scanner Modal */}
      {showScanner && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4"
          onClick={(e) => {
            // Only close if clicking the backdrop, not the modal content
            if (e.target === e.currentTarget) {
              stopScanner();
            }
          }}
        >
          <div 
            className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-bold text-[#1e293b]">Scan Items</h2>
                <button
                  onClick={stopScanner}
                  className="text-[#64748b] hover:text-[#1e293b]"
                >
                  <X size={20} />
                </button>
              </div>
              
              {/* External Barcode Scanner Input */}
              <div className="mb-3">
                <input
                  ref={externalScannerInputRef}
                  type="text"
                  onKeyDown={handleExternalScannerInput}
                  placeholder="Focus here to scan with external scanner..."
                  className="w-full px-3 py-2 text-sm border border-[#d7dcf5] rounded-md focus:border-[#F2572B] focus:outline-none focus:ring-1 focus:ring-[#F2572B]"
                  autoFocus
                />
                <p className="text-xs text-[#64748b] mt-1">
                  📱 Click the input above and scan with your barcode scanner
                </p>
              </div>
              
              {scanSuccess && (
                <div className="mb-2 p-2 bg-[#d1fae5] border border-[#10b981] rounded text-xs text-[#047857]">
                  {scanSuccess}
                </div>
              )}
              
              {scanError && (
                <div className="mb-2 p-2 bg-[#fef3c7] border border-[#f59e0b] rounded text-xs text-[#92400e]">
                  <div className="font-semibold">{scanError}</div>
                </div>
              )}
              
              {/* Compact Scanning Progress */}
              <div className="mt-3">
                <h3 className="text-xs font-semibold text-[#64748b] mb-1.5">Progress</h3>
                <div className="space-y-1 max-h-[200px] overflow-y-auto">
                  {transferOrder?.items?.map((item, index) => {
                    const itemSku = item.itemSku || item.itemId || "";
                    const expectedQuantity = parseFloat(item.quantity) || 0;
                    const scanned = scannedItems[itemSku];
                    const scannedCount = scanned?.count || 0;
                    const isComplete = scannedCount >= expectedQuantity;
                    
                    return (
                      <div key={index} className="flex items-center justify-between p-1.5 bg-[#FAFAFA] rounded border border-[#e2e8f0]">
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-[#1e293b] truncate">{item.itemName || "-"}</div>
                        </div>
                        <div className="flex items-center gap-2 ml-2">
                          <div className="text-xs text-[#1e293b] whitespace-nowrap">
                            <span className={isComplete ? "text-[#10b981] font-semibold" : "text-[#64748b]"}>
                              {scannedCount}
                            </span>
                            <span className="text-[#64748b]">/{expectedQuantity}</span>
                          </div>
                          {isComplete ? (
                            <CheckCircle size={16} className="text-[#10b981] flex-shrink-0" />
                          ) : (
                            <div className="w-4 h-4 border-2 border-[#94a3b8] rounded-full flex-shrink-0" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              
              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={resetScannedItems}
                  className="px-3 py-1.5 text-xs font-medium text-[#64748b] hover:text-[#1e293b]"
                >
                  Reset
                </button>
                <button
                  onClick={stopScanner}
                  className="px-3 py-1.5 text-xs font-medium bg-[#F2572B] text-white rounded-md hover:bg-[#D9431A]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Non-intrusive Zero-Touch Tag Print Toast Notification */}
      {tagPrintToast && createPortal(
        <div className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-3 duration-150 pointer-events-none">
          <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-2xl border text-xs font-semibold backdrop-blur-md ${
            tagPrintToast.type === "success"
              ? "bg-emerald-950/90 text-emerald-100 border-emerald-500/40"
              : tagPrintToast.type === "error"
              ? "bg-rose-950/90 text-rose-100 border-rose-500/40"
              : tagPrintToast.type === "loading"
              ? "bg-indigo-950/90 text-indigo-100 border-indigo-500/40"
              : "bg-slate-900/90 text-white border-slate-700"
          }`}>
            {tagPrintToast.type === "loading" && <Loader2 size={16} className="animate-spin text-emerald-400" />}
            {tagPrintToast.type === "success" && <Check size={16} className="text-emerald-400" />}
            {tagPrintToast.type === "error" && <X size={16} className="text-rose-400" />}
            <span>{tagPrintToast.message}</span>
          </div>
        </div>,
        document.body
      )}
        </div>
      </div>
    </div>
  );
};

export default TransferOrderView;
