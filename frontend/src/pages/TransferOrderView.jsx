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
  X,
  Barcode,
  Loader2,
  Check,
  Search
} from "lucide-react";
import Head from "../components/Head";
import baseUrl from "../api/api";
import { mapLocNameToWarehouse } from "../utils/warehouseMapping";
import useSidebar from "../hooks/useSidebar";
import { isWarehouseStore, getUserStoreName, getStoreGstin, useActiveStores } from "../utils/storeService";
import { isAdminOrSuperAdmin } from "../utils/roleUtils";

// Ties a typed count to its order line (same rule as the backend)
const receiveLineKey = (item, index) => (item?._id ? String(item._id) : `#${index}`);

const formatQty = (n) => String(Math.round((Number(n) || 0) * 1000) / 1000);

// Count boxes take digits and one decimal point
const cleanQtyText = (text) => {
  let t = String(text || "").replace(/[^\d.]/g, "");
  const dot = t.indexOf(".");
  if (dot !== -1) t = t.slice(0, dot + 1) + t.slice(dot + 1).replace(/\./g, "");
  return t.slice(0, 9);
};

// Short beep after a scan: high = found, low = not in this order
let beepContext = null;
const scanBeep = (found) => {
  try {
    beepContext = beepContext || new (window.AudioContext || window.webkitAudioContext)();
    const osc = beepContext.createOscillator();
    const gain = beepContext.createGain();
    osc.connect(gain);
    gain.connect(beepContext.destination);
    osc.type = found ? "sine" : "square";
    osc.frequency.value = found ? 880 : 220;
    const t = beepContext.currentTime;
    const length = found ? 0.1 : 0.25;
    gain.gain.setValueAtTime(found ? 0.2 : 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + length);
    osc.start(t);
    osc.stop(t + length);
  } catch {
    /* no audio */
  }
};

// Barcode scanners type a whole code in a few milliseconds; people can't
const looksScanned = (times, text) => {
  if (times.length < 3 || times.length !== text.length) return false;
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  return gaps.reduce((sum, g) => sum + g, 0) / gaps.length <= 40;
};

// How well a scanned code / typed text matches a line: 1 best … 5 loosest, 0 none
const lineMatchTier = (line, q) => {
  const sku = String(line.item.itemSku || "").trim().toLowerCase();
  const itemId = String(line.item.itemId || "").trim().toLowerCase();
  const name = String(line.item.itemName || "").trim().toLowerCase();
  if ((sku && sku === q) || (itemId && itemId === q)) return 1;
  // Piece barcodes printed from this page: numeric SKU + 0…n-1, or SKU-1…SKU-n
  if (sku) {
    if (/^\d+$/.test(sku) && /^\d+$/.test(q) && q.length === sku.length) {
      const offset = Number(q) - Number(sku);
      if (offset >= 0 && offset < Math.max(1, Math.round(line.sent))) return 2;
    }
    if (q.startsWith(`${sku}-`) && /^\d+$/.test(q.slice(sku.length + 1))) return 2;
  }
  if (name && name === q) return 3;
  if ((sku && (sku.includes(q) || q.includes(sku))) || (name && name.includes(q))) return 4;
  const qNorm = q.replace(/[^a-z0-9]/g, "");
  if (qNorm.length > 3 && name.replace(/[^a-z0-9]/g, "").includes(qNorm)) return 5;
  return 0;
};

// Under a received line: what was sent and how many didn't arrive
const shortNote = (item) => {
  const sent = parseFloat(item?.sentQuantity);
  const received = parseFloat(item?.quantity) || 0;
  if (!Number.isFinite(sent) || sent <= received) return null;
  return (
    <div className="mt-0.5 text-xs font-normal text-[#B45309]">
      Sent {formatQty(sent)} · Short {formatQty(sent - received)}
    </div>
  );
};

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
  
  // Receiving: the destination store types the quantity it counted for each line
  const [showReceive, setShowReceive] = useState(false);
  const [receivedCounts, setReceivedCounts] = useState({}); // line key → typed quantity
  const [scannedLines, setScannedLines] = useState({}); // line key → true once its product was scanned
  const [activeReceiveIndex, setActiveReceiveIndex] = useState(-1);
  const [findText, setFindText] = useState("");
  const [findMiss, setFindMiss] = useState(false);
  const [confirmingReceive, setConfirmingReceive] = useState(false);
  const receivingRef = useRef(false);
  const confirmReceiveRef = useRef(null);
  const receiveInputRefs = useRef([]);
  const receiveSubmitRef = useRef(null);
  const findInputRef = useRef(null);
  const openReceiveRef = useRef(null);
  const backToFindRef = useRef(false); // line reached from the find box → Enter goes back there
  const scanBurstRef = useRef({ text: "", last: 0, before: "", index: -1 });
  const findKeyTimesRef = useRef([]); // keystroke times in the scan box, to tell a scanner from typing
  const receiveDraftKey = `transfer-receive-counts:${id}`;
  
  
  // Check if current user is the destination warehouse
  const isDestinationWarehouse = () => {
    if (!transferOrder || !userLocName) return false;
    const userWarehouse = mapLocNameToWarehouse(userLocName);
    const destinationWarehouse = transferOrder.destinationWarehouse || "";
    const mappedDestinationWarehouse = mapLocNameToWarehouse(destinationWarehouse);
    // Case-insensitive comparison with trimming
    return userWarehouse.toLowerCase().trim() === mappedDestinationWarehouse.toLowerCase().trim() ||
           userWarehouse.toLowerCase().trim() === destinationWarehouse.toLowerCase().trim() ||
           userLocName.toLowerCase().trim() === destinationWarehouse.toLowerCase().trim();
  };

  const canReceiveHere = transferOrder?.status === "in_transit" && isDestinationWarehouse();

  // A half-done count (and what was scanned) survives a page reload
  const draftRef = useRef({ counts: {}, scanned: {} });
  useEffect(() => {
    let draft = { counts: {}, scanned: {} };
    try {
      const saved = JSON.parse(localStorage.getItem(receiveDraftKey) || "null");
      if (saved && typeof saved === "object") {
        draft = {
          counts: saved.counts && typeof saved.counts === "object" ? saved.counts : {},
          scanned: saved.scanned && typeof saved.scanned === "object" ? saved.scanned : {},
        };
      }
    } catch {
      /* storage unavailable */
    }
    draftRef.current = draft;
    setReceivedCounts(draft.counts);
    setScannedLines(draft.scanned);
  }, [receiveDraftKey]);

  const saveDraft = (patch) => {
    draftRef.current = { ...draftRef.current, ...patch };
    try { localStorage.setItem(receiveDraftKey, JSON.stringify(draftRef.current)); } catch { /* storage unavailable */ }
  };

  const updateCount = (key, text) => {
    const counts = { ...draftRef.current.counts, [key]: text };
    saveDraft({ counts });
    setReceivedCounts(counts);
  };

  const markScanned = (key) => {
    if (draftRef.current.scanned[key]) return;
    const scanned = { ...draftRef.current.scanned, [key]: true };
    saveDraft({ scanned });
    setScannedLines(scanned);
  };

  const clearCounts = () => {
    draftRef.current = { counts: {}, scanned: {} };
    setReceivedCounts({});
    setScannedLines({});
    try { localStorage.removeItem(receiveDraftKey); } catch { /* storage unavailable */ }
  };

  const receiveLines = (transferOrder?.items || []).map((item, index) => {
    const key = receiveLineKey(item, index);
    const sent = Math.max(0, parseFloat(item.quantity) || 0);
    const text = receivedCounts[key] ?? "";
    const filled = text.trim() !== "" && text !== ".";
    const value = filled ? Number(text) : null;
    const invalid = filled && (!Number.isFinite(value) || value > sent + 1e-9);
    const scanned = Boolean(scannedLines[key]);
    // Anything received must be scanned once; a product that didn't come at all (0) can't be
    const needsScan = !scanned && !(filled && !invalid && value === 0);
    const counted = filled && !invalid;
    return {
      item, index, key, sent, text, filled, value, invalid, scanned, needsScan, counted,
      ready: counted && !needsScan,
      short: counted ? sent - value : 0,
    };
  });
  const receiveTotals = receiveLines.reduce(
    (t, line) => {
      t.sent += line.sent;
      if (line.filled && !line.invalid) {
        t.received += line.value;
        t.short += line.short;
        t.done += 1;
      }
      return t;
    },
    { sent: 0, received: 0, short: 0, done: 0 }
  );
  const receiveLeft = receiveLines.length - receiveTotals.done;
  const receiveToScan = receiveLines.filter((line) => line.needsScan).length;
  // The Receive button only appears once every line is counted and every product received was scanned
  const receiveReady = receiveLines.length > 0 && receiveLeft === 0 && receiveToScan === 0;

  // Keyboard: the Receive button is ready for Enter as soon as the order opens
  useEffect(() => {
    if (!loading && canReceiveHere) openReceiveRef.current?.focus({ preventScroll: true });
  }, [loading, canReceiveHere]);

  const focusReceiveLine = (index) => {
    const el = receiveInputRefs.current[index];
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest" });
    el.select();
  };

  const focusFind = () => {
    findInputRef.current?.focus();
    findInputRef.current?.select();
  };

  // First line not finished: its count box, or the scan box when it still needs a scan.
  // When everything is done, the Receive button.
  const focusNextOpen = () => {
    const open = receiveLines.find((line) => !line.ready);
    if (!open) receiveSubmitRef.current?.focus();
    else if (!open.counted) focusReceiveLine(open.index);
    else focusFind();
  };

  const openReceive = () => {
    setShowReceive(true);
    setConfirmingReceive(false);
    setFindText("");
    setFindMiss(false);
    backToFindRef.current = false;
    findKeyTimesRef.current = [];
    setTimeout(focusFind, 0);
  };

  const closeReceive = () => {
    if (receivingRef.current) return;
    setShowReceive(false);
    setConfirmingReceive(false);
    setActiveReceiveIndex(-1);
    setTimeout(() => openReceiveRef.current?.focus({ preventScroll: true }), 0);
  };

  // Find a line by scanned barcode, SKU or name
  const findLine = (raw) => {
    const q = String(raw || "").trim().toLowerCase();
    if (!q) return -1;
    const tiers = [[], [], [], [], []];
    receiveLines.forEach((line, i) => {
      const tier = lineMatchTier(line, q);
      if (tier > 0) tiers[tier - 1].push(i);
    });
    for (const matches of tiers) {
      if (matches.length === 0) continue;
      return matches.find((i) => !receiveLines[i].filled) ?? matches[0];
    }
    return -1;
  };

  // scanned: the code came from a barcode scanner (typing only finds the line)
  const jumpToCode = (code, scanned = false) => {
    findKeyTimesRef.current = [];
    const index = findLine(code);
    if (index === -1) {
      if (scanned) scanBeep(false);
      setFindText(String(code || "").trim());
      setFindMiss(true);
      setTimeout(focusFind, 0);
      return;
    }
    if (scanned) {
      scanBeep(true);
      markScanned(receiveLines[index].key);
    }
    setFindText("");
    setFindMiss(false);
    backToFindRef.current = true;
    focusReceiveLine(index);
  };

  const handleFindKeyDown = (e) => {
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = performance.now();
      const times = findKeyTimesRef.current;
      if (times.length > 0 && now - times[times.length - 1] > 300) times.length = 0;
      times.push(now);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey) return;
      if (!findText.trim()) focusNextOpen();
      else jumpToCode(findText, looksScanned(findKeyTimesRef.current, findText));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      backToFindRef.current = false;
      focusReceiveLine(0);
    }
  };

  const handleCountKeyDown = (e, index) => {
    const burst = scanBurstRef.current;
    const now = performance.now();

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (burst.index === index && now - burst.last < 40) {
        burst.text += e.key;
      } else {
        burst.text = e.key;
        burst.before = receiveLines[index]?.text ?? "";
        burst.index = index;
      }
      burst.last = now;
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      // A barcode scanned into a count box: put the count back and jump to that item instead
      if (!e.shiftKey && burst.index === index && burst.text.length >= 4 && now - burst.last < 80) {
        const code = burst.text;
        burst.text = "";
        updateCount(receiveLines[index].key, burst.before);
        jumpToCode(code, true);
        return;
      }
      burst.text = "";
      if (e.shiftKey) {
        backToFindRef.current = false;
        if (index > 0) focusReceiveLine(index - 1);
        else focusFind();
        return;
      }
      if (backToFindRef.current) {
        backToFindRef.current = false;
        focusFind();
        return;
      }
      if (index < receiveLines.length - 1) focusReceiveLine(index + 1);
      else focusNextOpen();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      backToFindRef.current = false;
      if (index < receiveLines.length - 1) focusReceiveLine(index + 1);
      else focusNextOpen();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      backToFindRef.current = false;
      if (index > 0) focusReceiveLine(index - 1);
      else focusFind();
    }
  };

  const handleSubmitKeyDown = (e) => {
    if ((e.key === "Enter" && e.shiftKey) || e.key === "ArrowUp") {
      e.preventDefault();
      focusReceiveLine(receiveLines.length - 1);
    }
  };

  const handleConfirmKeyDown = (e) => {
    if ((e.key === "Enter" && e.shiftKey) || e.key === "ArrowUp") {
      e.preventDefault();
      cancelConfirmReceive();
    }
  };

  const handleReceiveModalKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (receivingRef.current) return;
      if (confirmingReceive) cancelConfirmReceive();
      else closeReceive();
      return;
    }
    if (e.key === "Tab") {
      // keep the cursor inside the window
      const last = confirmingReceive
        ? confirmReceiveRef.current
        : receiveSubmitRef.current || receiveInputRefs.current[receiveLines.length - 1];
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        focusFind();
      } else if (e.shiftKey && document.activeElement === findInputRef.current) {
        e.preventDefault();
        last?.focus();
      }
    }
  };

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









  // Receive button: every line needs a count first, then a confirm step in the same window
  const handleReceive = () => {
    if (receivingRef.current) return;
    if (!canReceiveHere) {
      alert("You can only receive transfer orders that are in transit and destined to your store.");
      return;
    }
    if (!receiveReady) {
      focusNextOpen();
      return;
    }
    setConfirmingReceive(true);
    setTimeout(() => confirmReceiveRef.current?.focus(), 0);
  };

  const cancelConfirmReceive = () => {
    setConfirmingReceive(false);
    setTimeout(() => receiveSubmitRef.current?.focus(), 0);
  };

  const submitReceive = async () => {
    if (receivingRef.current || !receiveReady || !canReceiveHere) return;
    receivingRef.current = true;

    const finishReceive = (order) => {
      if (order) setTransferOrder(order);
      clearCounts();
      setShowReceive(false);
      setConfirmingReceive(false);
      setActiveReceiveIndex(-1);
      window.dispatchEvent(new CustomEvent('transferOrderReceived', {
        detail: { destinationWarehouse: (order || transferOrder).destinationWarehouse }
      }));
    };

    setReceiving(true);
    try {
      const response = await fetch(`${API_URL}/api/inventory/transfer-orders/${id}/receive`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user?.email || user?._id || user?.id || "",
          "x-user-name": user?.username || user?.name || user?.email || "",
        },
        body: JSON.stringify({
          receivedItems: receiveLines.map((line) => ({
            lineId: line.item._id ? String(line.item._id) : undefined,
            index: line.index,
            receivedQuantity: line.value,
          })),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const err = new Error(errorData.message || "Failed to receive transfer order");
        err.status = response.status;
        throw err;
      }

      const data = await response.json();
      const added = (data.stockUpdates || []).filter(u => u.status === "success");
      const returned = (data.returnedToSource || []).filter(u => u.status === "success");
      const failed = [...(data.stockUpdates || []), ...(data.returnedToSource || [])].filter(u => u.status !== "success");

      let message = `Transfer order received.\n\n`;
      if (added.length <= 5) {
        added.forEach(update => {
          message += `✅ ${update.itemName}: +${formatQty(update.quantity)}`;
          if (update.stockBefore !== null && update.stockBefore !== undefined && update.stockAfter !== null && update.stockAfter !== undefined) {
            message += ` (stock ${formatQty(update.stockBefore)} → ${formatQty(update.stockAfter)})`;
          }
          message += `\n`;
        });
      } else {
        message += `✅ ${added.length} products added to ${transferOrder.destinationWarehouse} stock.\n`;
      }
      if (returned.length > 0) {
        const shortTotal = returned.reduce((sum, u) => sum + (Number(u.quantity) || 0), 0);
        message += `\n↩️ ${formatQty(shortTotal)} short returned to ${transferOrder.sourceWarehouse}:\n`;
        returned.slice(0, 5).forEach(u => { message += `   ${u.itemName}: ${formatQty(u.quantity)}\n`; });
        if (returned.length > 5) message += `   …and ${returned.length - 5} more.\n`;
      }
      if (failed.length > 0) {
        message += `\n⚠️ Failed to update (${failed.length}):\n`;
        failed.slice(0, 5).forEach(u => { message += `❌ ${u.itemName}: ${u.error || u.message || "Unknown error"}\n`; });
        if (failed.length > 5) message += `…and ${failed.length - 5} more.\n`;
      }

      finishReceive(data.transferOrder);
      alert(message.trim());

      // Pick up anything the server changed
      const refreshResponse = await fetch(`${API_URL}/api/inventory/transfer-orders/${id}`);
      if (refreshResponse.ok) {
        setTransferOrder(await refreshResponse.json());
      }
    } catch (error) {
      console.error("Error receiving transfer order:", error);

      // A network drop can hide a receive that did go through — check before reporting failure
      if (!error.status || error.status >= 500 || error.status === 409) {
        try {
          const checkResponse = await fetch(`${API_URL}/api/inventory/transfer-orders/${id}`);
          if (checkResponse.ok) {
            const checkData = await checkResponse.json();
            if (checkData.status === "transferred") {
              finishReceive(checkData);
              alert(`This transfer order is already received.\n\n📦 Stock is in ${checkData.destinationWarehouse}.`);
              return;
            }
          }
        } catch (checkErr) {
          console.warn("Fallback order status check failed:", checkErr);
        }
      }

      setConfirmingReceive(false);
      alert(`Failed to receive transfer order: ${error.message}`);
      setTimeout(focusNextOpen, 0);
    } finally {
      receivingRef.current = false;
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
          {canReceiveHere && (
            <button
              ref={openReceiveRef}
              type="button"
              onClick={openReceive}
              disabled={receiving}
              className="inline-flex items-center gap-2 rounded-md bg-[#10b981] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#059669] focus:outline-none focus:ring-2 focus:ring-[#10b981] focus:ring-offset-2 disabled:opacity-50"
            >
              <PackageCheck size={16} />
              {receiving ? "Receiving..." : "Scan & Receive"}
            </button>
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
                {transferOrder.receivedAt && (
                  <div>
                    <span className="font-semibold text-[#374151]">Received </span>
                    <span className="text-[#111827]">
                      {formatDate(transferOrder.receivedAt)}{transferOrder.receivedBy ? ` by ${transferOrder.receivedBy}` : ""}
                    </span>
                  </div>
                )}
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
                          {shortNote(item)}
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
          
          <div className="mb-6">
            <h3 className="text-sm font-semibold text-[#64748b] mb-3">Items</h3>
            <div className="border border-[#e2e8f0] rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-[#FAFAFA]">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-[#64748b]">Item</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-[#64748b]">Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  {transferOrder.items?.map((item, index) => (
                    <tr key={index} className="border-t border-[#e2e8f0]">
                      <td className="px-4 py-3 text-sm text-[#1e293b]">
                        <div>{item.itemName || "-"}</div>
                        {item.itemSku && (
                          <div className="text-xs text-[#64748b]">SKU: {item.itemSku}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-right text-[#1e293b]">
                        {(parseFloat(item.quantity) || 0).toFixed(2)} pcs
                        {shortNote(item)}
                      </td>
                    </tr>
                  ))}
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
      
      {/* Receive window: the receiving store types the quantity it counted per line */}
      {showReceive && canReceiveHere && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeReceive();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="receive-title"
            onKeyDown={handleReceiveModalKeyDown}
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] px-5 py-4">
              <div className="min-w-0">
                <h2 id="receive-title" className="text-base font-semibold text-[#111827]">
                  Receive {transferOrder.transferOrderNumber}
                </h2>
                <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                  {transferOrder.sourceWarehouse} → {transferOrder.destinationWarehouse}
                </p>
              </div>
              <button
                type="button"
                tabIndex={-1}
                onClick={closeReceive}
                aria-label="Close"
                className="rounded-md p-1 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="border-b border-[#E5E7EB] px-5 py-3">
              <div className="relative">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  ref={findInputRef}
                  value={findText}
                  onChange={(e) => {
                    setFindText(e.target.value);
                    setFindMiss(false);
                  }}
                  onKeyDown={handleFindKeyDown}
                  onFocus={() => {
                    setActiveReceiveIndex(-1);
                    if (confirmingReceive) setConfirmingReceive(false);
                  }}
                  placeholder="Scan or type SKU / item name"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={findMiss || undefined}
                  className={`h-10 w-full rounded-lg border pl-9 text-sm text-[#111827] outline-none placeholder:text-[#9CA3AF] ${
                    findMiss ? "border-[#EF4444] bg-[#FEF2F2] pr-36" : "border-[#D1D5DB] bg-white pr-3"
                  }`}
                />
                {findMiss && (
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 whitespace-nowrap text-xs font-medium text-[#DC2626]">
                    Not in this order
                  </span>
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-[#F9FAFB] text-xs font-semibold text-[#6B7280]">
                  <tr>
                    <th className="w-10 px-3 py-2 text-left">#</th>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="w-20 px-3 py-2 text-center">Scanned</th>
                    <th className="w-20 px-3 py-2 text-right">Sent</th>
                    <th className="w-28 px-3 py-2 text-right">Received</th>
                    <th className="w-24 px-4 py-2 text-right">Short</th>
                  </tr>
                </thead>
                <tbody>
                  {receiveLines.map((line) => {
                    const active = activeReceiveIndex === line.index;
                    return (
                      <tr
                        key={line.key}
                        className={`border-t border-[#F1F5F9] ${active ? "bg-[#FFF7F3]" : ""}`}
                        style={active ? { boxShadow: "inset 3px 0 0 #F2572B" } : undefined}
                      >
                        <td className={`px-3 py-2 text-xs tabular-nums ${active ? "font-semibold text-[#F2572B]" : "text-[#9CA3AF]"}`}>
                          {line.index + 1}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-[#111827]">{line.item.itemName || "-"}</div>
                          {line.item.itemSku && <div className="text-xs text-[#6B7280]">{line.item.itemSku}</div>}
                        </td>
                        <td className="px-3 py-2 text-center" data-scan-state={line.scanned ? "scanned" : line.needsScan ? "needed" : "none"}>
                          {line.scanned ? (
                            <Check size={16} className="mx-auto text-[#10B981]" aria-label="Scanned" />
                          ) : line.needsScan ? (
                            <Barcode size={16} className="mx-auto text-[#F59E0B]" aria-label="Not scanned" />
                          ) : (
                            <span className="text-[#D1D5DB]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[#374151]">{formatQty(line.sent)}</td>
                        <td className="px-3 py-2 text-right">
                          <input
                            ref={(el) => {
                              receiveInputRefs.current[line.index] = el;
                            }}
                            data-receive-line={line.index}
                            value={line.text}
                            onChange={(e) => updateCount(line.key, cleanQtyText(e.target.value))}
                            onKeyDown={(e) => handleCountKeyDown(e, line.index)}
                            onFocus={(e) => {
                              setActiveReceiveIndex(line.index);
                              if (confirmingReceive) setConfirmingReceive(false);
                              e.target.select();
                            }}
                            inputMode="decimal"
                            autoComplete="off"
                            aria-label={`Received quantity for ${line.item.itemName || `line ${line.index + 1}`}`}
                            aria-invalid={line.invalid || undefined}
                            className={`h-9 w-20 rounded-md border px-2 text-right text-sm tabular-nums outline-none focus:ring-2 ${
                              line.invalid
                                ? "border-[#EF4444] bg-[#FEF2F2] text-[#B91C1C] focus:ring-[#FECACA]"
                                : "border-[#D1D5DB] text-[#111827] focus:border-[#F2572B] focus:ring-[#FFE4D9]"
                            }`}
                          />
                        </td>
                        <td className="px-4 py-2 text-right text-xs font-medium tabular-nums">
                          {line.invalid ? (
                            <span className="text-[#DC2626]">Max {formatQty(line.sent)}</span>
                          ) : !line.filled ? (
                            <span className="text-[#D1D5DB]">—</span>
                          ) : line.short > 0 ? (
                            <span className="text-[#B45309]">{formatQty(line.short)}</span>
                          ) : (
                            <Check size={16} className="ml-auto text-[#10B981]" aria-label="Full" />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {confirmingReceive ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#A7F3D0] bg-[#ECFDF5] px-5 py-3">
                <div className="text-sm text-[#065F46]">
                  {receiveTotals.short > 0 ? (
                    <>
                      Received <span className="font-semibold">{formatQty(receiveTotals.received)}</span> of{" "}
                      {formatQty(receiveTotals.sent)} pcs ·{" "}
                      <span className="font-semibold text-[#B45309]">{formatQty(receiveTotals.short)} short</span> go back to{" "}
                      {transferOrder.sourceWarehouse}
                    </>
                  ) : (
                    <>
                      All <span className="font-semibold">{formatQty(receiveTotals.sent)}</span> pcs received
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={cancelConfirmReceive}
                    disabled={receiving}
                    className="rounded-md px-3 py-2 text-sm font-medium text-[#4B5563] hover:bg-white/70"
                  >
                    Back
                  </button>
                  <button
                    ref={confirmReceiveRef}
                    type="button"
                    data-confirms-itself="true"
                    onClick={submitReceive}
                    onKeyDown={handleConfirmKeyDown}
                    disabled={receiving}
                    className="inline-flex items-center gap-2 rounded-md bg-[#059669] px-4 py-2 text-sm font-semibold text-white hover:bg-[#047857] focus:outline-none focus:ring-2 focus:ring-[#059669] focus:ring-offset-2 disabled:opacity-70"
                  >
                    {receiving ? <Loader2 size={16} className="animate-spin" /> : <PackageCheck size={16} />}
                    {receiving ? "Receiving..." : "Confirm receive"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] bg-[#F9FAFB] px-5 py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums text-[#6B7280]">
                  <span>
                    Sent <span className="font-semibold text-[#111827]">{formatQty(receiveTotals.sent)}</span>
                  </span>
                  <span>
                    Received <span className="font-semibold text-[#111827]">{formatQty(receiveTotals.received)}</span>
                  </span>
                  {receiveTotals.short > 0 && (
                    <span className="text-[#B45309]">
                      Short <span className="font-semibold">{formatQty(receiveTotals.short)}</span>
                    </span>
                  )}
                  {receiveLeft > 0 && <span>{receiveLeft} left</span>}
                  {receiveToScan > 0 && <span className="text-[#B45309]">{receiveToScan} to scan</span>}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={closeReceive}
                    className="rounded-md px-3 py-2 text-sm font-medium text-[#4B5563] hover:bg-[#F3F4F6]"
                  >
                    Cancel
                  </button>
                  {receiveReady && (
                    <button
                      ref={receiveSubmitRef}
                      type="button"
                      onClick={handleReceive}
                      onKeyDown={handleSubmitKeyDown}
                      className="inline-flex items-center gap-2 rounded-md bg-[#10b981] px-4 py-2 text-sm font-semibold text-white hover:bg-[#059669] focus:outline-none focus:ring-2 focus:ring-[#10b981] focus:ring-offset-2"
                    >
                      <PackageCheck size={16} />
                      Receive
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body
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
