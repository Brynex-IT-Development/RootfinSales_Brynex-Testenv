import { useState, useEffect, useRef } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { X, Edit, Check, ChevronRight, Download, Trash2, Printer, Loader2 } from "lucide-react";
import baseUrl from "../api/api";
import AttachmentDisplay from "../components/AttachmentDisplay";
import useSidebar from "../hooks/useSidebar";
import RootfinConfirmModal from "../components/RootfinModal";
import { findStore, getStoreGstin, useActiveStores } from "../utils/storeService";
import { printBills, downloadBillsPdf } from "../utils/billDocument";

const formatCurrency = (value) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value || 0);
};

const formatDate = (date) => {
  if (!date) return "";
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const daysBetween = (date1, date2) => {
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.round(Math.abs((date1 - date2) / oneDay));
};

const BillDetail = () => {
  const isSidebarOpen = useSidebar();
  const { id } = useParams();
  const navigate = useNavigate();
  const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
  const printRef = useRef(null);

  const [bill, setBill] = useState(null);
  const { stores: activeStores } = useActiveStores();
  const [vendor, setVendor] = useState(null);
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showPdfView, setShowPdfView] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, step: 1 });
  const [deleting, setDeleting] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const autoPrintDoneRef = useRef(false);

  // Handle Delete Bill
  const handleDeleteClick = () => {
    setDeleteConfirm({ show: true, step: 1 });
  };

  const handleDeleteConfirm = async () => {
    if (deleteConfirm.step === 1) {
      // First confirmation - move to second step
      setDeleteConfirm({ ...deleteConfirm, step: 2 });
      return;
    }

    // Second confirmation - proceed with deletion
    if (deleteConfirm.step === 2 && id) {
      setDeleting(true);
      try {
        const response = await fetch(`${API_URL}/api/purchase/bills/${id}`, {
          method: "DELETE",
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || "Failed to delete bill");
        }

        // Navigate back to bills list after successful deletion
        navigate("/purchase/bills");
      } catch (error) {
        console.error("Error deleting bill:", error);
        alert(`Failed to delete bill: ${error.message}`);
        setDeleting(false);
        setDeleteConfirm({ show: false, step: 1 });
      }
    }
  };

  const handleDeleteCancel = () => {
    setDeleteConfirm({ show: false, step: 1 });
  };

  // Handle Change Status from Draft to Completed
  const handleChangeStatusToCompleted = async () => {
    if (!bill || bill.status !== "draft") return;
    
    setChangingStatus(true);
    try {
      const response = await fetch(`${API_URL}/api/purchase/bills/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...bill,
          status: "completed",
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to change bill status");
      }
      
      const updatedBill = await response.json();
      console.log("Bill status changed successfully:", updatedBill);
      
      // Update the bill status in the local state
      setBill(prev => ({ ...prev, status: "completed" }));
      
      alert("Bill status changed to Completed successfully!");
      
    } catch (error) {
      console.error("Error changing bill status:", error);
      alert("Failed to change bill status: " + error.message);
    } finally {
      setChangingStatus(false);
    }
  };

  // Print this bill (same layout as printing from the Bills list)
  const handlePrint = () => {
    if (!bill) return;
    printBills([bill], activeStores);
  };

  // Download this bill as a PDF file (the old "PDF" button only opened the print dialog)
  const handleDownloadPDF = async () => {
    if (!bill) return;
    setDownloadingPdf(true);
    try {
      await downloadBillsPdf([bill], activeStores);
    } catch (error) {
      console.error("Error generating PDF:", error);
      alert("Failed to generate the PDF. Please try Print instead.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Opened from the Bills list "Print" button (?print=true): print once the bill has loaded
  useEffect(() => {
    if (!bill || autoPrintDoneRef.current || searchParams.get("print") !== "true") return;
    autoPrintDoneRef.current = true;
    const next = new URLSearchParams(searchParams);
    next.delete("print");
    setSearchParams(next, { replace: true });
    handlePrint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill, searchParams]);

  useEffect(() => {
    let isMounted = true;

    const fetchData = async () => {
      setLoading(true);
      try {
        // Get user info for sidebar
        const userStr = localStorage.getItem("rootfinuser");
        const user = userStr ? JSON.parse(userStr) : null;
        const userId = user?._id || user?.id || user?.email || user?.locCode || null;
        const locCode = user?.locCode || "";

        // Fetch the specific bill
        const billResponse = await fetch(`${API_URL}/api/purchase/bills/${id}`);
        if (!billResponse.ok) {
          const errorText = await billResponse.text();
          console.error("Error fetching bill:", billResponse.status, errorText);
          throw new Error(`Bill not found: ${billResponse.status}`);
        }
        const billData = await billResponse.json();
        console.log("Bill data loaded:", billData);
        if (isMounted) setBill(billData);

        // Fetch vendor if vendorId exists (non-blocking)
        if (billData?.vendorId) {
          fetch(`${API_URL}/api/purchase/vendors/${billData.vendorId}`)
            .then(res => res.ok ? res.json() : null)
            .then(vendorData => {
              if (vendorData && isMounted) setVendor(vendorData);
            })
            .catch(error => {
              console.error("Error fetching vendor:", error);
            });
        }

        // Fetch all bills for sidebar (non-blocking)
        const sidebarUrl = userId
          ? `${API_URL}/api/purchase/bills?userId=${encodeURIComponent(userId)}${locCode ? `&locCode=${encodeURIComponent(locCode)}` : ""}`
          : `${API_URL}/api/purchase/bills`;

        fetch(sidebarUrl)
          .then(res => res.ok ? res.json() : [])
          .then(billsData => {
            if (Array.isArray(billsData) && isMounted) {
              setBills(billsData);
            }
          })
          .catch(err => {
            console.error("Error fetching sidebar bills:", err);
          });

      } catch (error) {
        console.error("Error loading bill:", error);
        if (isMounted) setBill(null);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    if (id) {
      fetchData();
    } else {
      setLoading(false);
    }

    return () => {
      isMounted = false;
    };
  }, [id, API_URL]);

  if (loading) {
    return (
      <div className={`transition-all duration-300 min-h-screen bg-[#f5f7fb] flex items-center justify-center ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
        <div className="text-center">Loading...</div>
      </div>
    );
  }

  if (!bill) {
    return (
      <div className={`transition-all duration-300 min-h-screen bg-[#f5f7fb] flex items-center justify-center ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
        <div className="text-center">
          <p className="text-lg text-[#64748b] mb-4">Bill not found</p>
          <Link to="/purchase/bills" className="text-[#2563eb] hover:underline">
            Back to Bills
          </Link>
        </div>
      </div>
    );
  }

  // Calculate bill status
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueDate = bill.dueDate ? new Date(bill.dueDate) : null;
  if (dueDate) dueDate.setHours(0, 0, 0, 0);

  let status = "COMPLETED";
  let isOverdue = false;
  let overdueDays = 0;

  if (dueDate) {
    if (dueDate < today) {
      isOverdue = true;
      overdueDays = daysBetween(today, dueDate);
      status = "OVERDUE";
    } else if (dueDate.getTime() === today.getTime()) {
      status = "DUE_TODAY";
    }
  }

  const balanceDue = parseFloat(bill.finalTotal) || 0;

  // Process bills for sidebar
  const processedBills = bills.map((b) => {
    const bDueDate = b.dueDate ? new Date(b.dueDate) : null;
    if (bDueDate) bDueDate.setHours(0, 0, 0, 0);

    let bStatus = "COMPLETED";
    let bIsOverdue = false;
    let bOverdueDays = 0;

    if (bDueDate) {
      if (bDueDate < today) {
        bIsOverdue = true;
        bOverdueDays = daysBetween(today, bDueDate);
        bStatus = "OVERDUE";
      } else if (bDueDate.getTime() === today.getTime()) {
        bStatus = "DUE_TODAY";
      }
    }

    return {
      ...b,
      status: bStatus,
      isOverdue: bIsOverdue,
      overdueDays: bOverdueDays,
      finalTotal: parseFloat(b.finalTotal) || 0,
    };
  });

  // Company/store details come from the backend store this document belongs to
  const docStore = findStore(bill?.warehouse) || findStore(bill?.branch) || null;
  const companyName = docStore?.locName || bill?.warehouse || bill?.branch || "";
  const companyAddress = docStore?.address || "";
  const companyGSTIN = getStoreGstin(activeStores, bill?.locCode, bill?.warehouse, bill?.branch);
  const companyEmail = docStore?.email || "";
  const companyCountry = "India";

  // Get vendor details
  const vendorName = vendor?.displayName || vendor?.companyName || bill.vendorName || "";
  const vendorState = vendor?.billingState || bill.destinationOfSupply || "";
  const vendorGSTIN = vendor?.gstin || "";
  const vendorEmail = vendor?.email || "";

  // Build vendor address
  const vendorAddressParts = [
    vendor?.billingAddress,
    vendor?.billingAddress2,
    vendor?.billingCity,
    vendor?.billingState,
    vendor?.billingPinCode,
  ].filter(Boolean);
  const vendorAddress = vendorAddressParts.join(", ");

  // Calculate tax breakdown
  const taxBreakdown = {};
  bill.items?.forEach((item) => {
    if (item.isInterState && item.igstPercent > 0) {
      const key = `IGST${item.igstPercent} (${item.igstPercent}%)`;
      taxBreakdown[key] = (taxBreakdown[key] || 0) + parseFloat(item.igstAmount || 0);
    } else if (!item.isInterState) {
      if (item.cgstPercent > 0) {
        const key = `CGST${item.cgstPercent} (${item.cgstPercent}%)`;
        taxBreakdown[key] = (taxBreakdown[key] || 0) + parseFloat(item.cgstAmount || 0);
      }
      if (item.sgstPercent > 0) {
        const key = `SGST${item.sgstPercent} (${item.sgstPercent}%)`;
        taxBreakdown[key] = (taxBreakdown[key] || 0) + parseFloat(item.sgstAmount || 0);
      }
    }
  });

  return (
    <div className={`transition-all duration-300 min-h-screen bg-[#f5f7fb] flex ${isSidebarOpen ? 'ml-[240px]' : 'ml-0'}`}>
      {/* Left Sidebar - Bills List */}
      <div className="w-80 bg-white border-r border-[#e6eafb] flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-[#e6eafb]">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-semibold text-[#1f2937]">{vendorName}</h2>
          </div>
          <p className="text-2xl font-bold text-[#1f2937]">{formatCurrency(balanceDue)}</p>
        </div>

        {/* Action Buttons */}
        <div className="p-3 border-b border-[#e6eafb] bg-[#fafbff] flex items-center gap-2">
          <button 
            onClick={() => navigate(`/purchase/bills/${id}/edit`)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 active:bg-slate-100 border border-slate-200 rounded-lg shadow-xs hover:shadow-sm transition-all cursor-pointer"
            title="Edit Bill"
          >
            <Edit size={13} className="text-slate-500 shrink-0" />
            <span>Edit</span>
          </button>
          
          <button 
            onClick={handlePrint}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 active:bg-slate-100 border border-slate-200 rounded-lg shadow-xs hover:shadow-sm transition-all cursor-pointer"
            title="Print Bill"
          >
            <Printer size={13} className="text-slate-500 shrink-0" />
            <span>Print</span>
          </button>

          <button 
            onClick={handleDownloadPDF}
            disabled={downloadingPdf}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100/80 active:bg-indigo-100 border border-indigo-200/80 rounded-lg shadow-xs hover:shadow-sm transition-all cursor-pointer disabled:opacity-60"
            title="Download PDF"
          >
            {downloadingPdf ? <Loader2 size={13} className="animate-spin shrink-0" /> : <Download size={13} className="text-indigo-600 shrink-0" />}
            <span className="whitespace-nowrap">PDF</span>
          </button>

          {bill && bill.status === "draft" && (
            <button 
              onClick={handleChangeStatusToCompleted}
              disabled={changingStatus}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 active:bg-emerald-200 border border-emerald-200 rounded-lg shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              title="Change bill status from Draft to Completed"
            >
              <Check size={13} className="text-emerald-600 shrink-0" />
              <span>{changingStatus ? "..." : "Done"}</span>
            </button>
          )}

          <button 
            onClick={handleDeleteClick}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 bg-rose-50/70 hover:bg-rose-100 active:bg-rose-200 border border-rose-200 rounded-lg shadow-xs hover:shadow-sm transition-all cursor-pointer"
            title="Delete Bill"
          >
            <Trash2 size={13} className="text-rose-500 shrink-0" />
            <span>Delete</span>
          </button>
        </div>

        {/* Overdue Banner */}
        {isOverdue && (
          <div className="p-4 bg-[#dbeafe] border-b border-[#e6eafb]">
            <p className="text-sm font-medium text-[#1e40af]">
              Payment for this bill is overdue.
            </p>
          </div>
        )}

        {/* Bills List */}
        <div className="flex-1 overflow-y-auto">
          {processedBills
            .filter((b) => b.vendorName === bill.vendorName)
            .map((b) => (
              <Link
                key={b._id}
                to={`/purchase/bills/${b._id}`}
                className={`block p-4 border-b border-[#e6eafb] hover:bg-[#f9fafb] transition-colors ${
                  b._id === id ? "bg-[#eff6ff] border-l-4 border-l-[#2563eb]" : ""
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 rounded border-[#d1d9f2] text-[#4f46e5] focus:ring-[#4338ca]"
                    onClick={(e) => e.stopPropagation()}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-medium text-[#1f2937] truncate">{b.vendorName}</p>
                      <ChevronRight size={16} className="text-[#94a3b8] shrink-0" />
                    </div>
                    <p className="text-xs text-[#64748b] mb-1">
                      {b.billNumber} - {formatDate(b.billDate)}
                    </p>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-[#1f2937]">
                        {formatCurrency(b.finalTotal)}
                      </p>
                      {b.isOverdue ? (
                        <span className="text-xs font-medium text-[#dc2626] bg-[#fee2e2] px-2 py-0.5 rounded">
                          OVERDUE BY {b.overdueDays} DAYS
                        </span>
                      ) : b.status === "DUE_TODAY" ? (
                        <span className="text-xs font-medium text-[#f59e0b] bg-[#fef3c7] px-2 py-0.5 rounded">
                          DUE TODAY
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-[#10b981] bg-[#d1fae5] px-2 py-0.5 rounded">
                          COMPLETED
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto">
        {/* Header Bar */}
        <div className="sticky top-0 z-10 bg-white border-b border-[#e6eafb] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              to="/purchase/bills"
              className="p-2 hover:bg-[#f1f5f9] rounded-md transition-colors"
            >
              <X size={20} className="text-[#64748b]" />
            </Link>
            <h1 className="text-xl font-semibold text-[#1f2937]">Bill Details</h1>
          </div>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-[#475569] cursor-pointer">
              <input
                type="checkbox"
                checked={showPdfView}
                onChange={(e) => setShowPdfView(e.target.checked)}
                className="h-4 w-4 rounded border-[#d1d9f2] text-[#4f46e5] focus:ring-[#4338ca]"
              />
              Show PDF View
            </label>
          </div>
        </div>

        {/* Bill Content */}
        <div className="p-8 max-w-5xl mx-auto">
          <div ref={printRef} className="bg-white rounded-lg border border-[#e6eafb] shadow-sm">
            {/* Bill Header */}
            <div className="p-8 border-b border-[#e6eafb]">
              <div className="flex items-start justify-between mb-6">
                {/* Company Info (Top Left) */}
                <div>
                  <div className="text-sm text-[#1f2937] space-y-1 mb-4">
                    <p className="font-semibold">{companyName}</p>
                    <p>{companyAddress}</p>
                    <p>{companyCountry}</p>
                    {companyGSTIN && <p>GSTIN {companyGSTIN}</p>}
                    {companyEmail && <p>{companyEmail}</p>}
                  </div>
                </div>
                
                {/* Bill Title and Info (Top Right) */}
                <div className="text-right">
                  <h1 className="text-4xl font-bold text-[#1f2937] mb-2">BILL</h1>
                  <p className="text-sm text-[#64748b] mb-1">Bill# {bill.billNumber}</p>
                  <p className="text-lg font-semibold text-[#1f2937]">
                    Balance Due {formatCurrency(balanceDue)}
                  </p>
                </div>
              </div>

              {/* Bill From / Bill Details */}
              <div className="grid grid-cols-2 gap-8 mt-6">
                {/* Bill From (Vendor) */}
                <div>
                  <h3 className="text-sm font-semibold text-[#64748b] uppercase tracking-wide mb-2">
                    Bill From
                  </h3>
                  <div className="text-sm text-[#1f2937] space-y-1">
                    <p className="font-semibold">{vendorName}</p>
                    {vendorAddress && <p>{vendorAddress}</p>}
                    {vendorState && <p>{vendorState}</p>}
                    {vendorGSTIN && <p>GSTIN {vendorGSTIN}</p>}
                    {vendorEmail && <p>{vendorEmail}</p>}
                  </div>
                </div>

                {/* Bill Details (Dates and Terms) */}
                <div>
                  <div className="text-sm text-[#1f2937] space-y-2">
                    <div>
                      <span className="text-[#64748b]">Bill Date: </span>
                      <span className="font-medium">{formatDate(bill.billDate)}</span>
                    </div>
                    <div>
                      <span className="text-[#64748b]">Due Date: </span>
                      <span className="font-medium">
                        {bill.dueDate ? formatDate(bill.dueDate) : "-"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748b]">Terms: </span>
                      <span className="font-medium">{bill.paymentTerms || "Net 60"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Items Table */}
            <div className="p-8">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-[#e6eafb]">
                    <th className="text-left py-3 px-4 text-xs font-semibold text-[#64748b] uppercase tracking-wide border-r border-[#e6eafb]">
                      #
                    </th>
                    <th className="text-left py-3 px-4 text-xs font-semibold text-[#64748b] uppercase tracking-wide border-r border-[#e6eafb]">
                      Item & Description
                    </th>
                    <th className="text-left py-3 px-4 text-xs font-semibold text-[#64748b] uppercase tracking-wide border-r border-[#e6eafb]">
                      Size
                    </th>
                    <th className="text-left py-3 px-4 text-xs font-semibold text-[#64748b] uppercase tracking-wide border-r border-[#e6eafb]">
                      HSN/SAC
                    </th>
                    <th className="text-right py-3 px-4 text-xs font-semibold text-[#64748b] uppercase tracking-wide border-r border-[#e6eafb]">
                      Qty
                    </th>
                    <th className="text-right py-3 px-4 text-xs font-semibold text-[#64748b] uppercase tracking-wide border-r border-[#e6eafb]">
                      Sticker Qty
                    </th>
                    <th className="text-right py-3 px-4 text-xs font-semibold text-[#64748b] uppercase tracking-wide border-r border-[#e6eafb]">
                      Cost Price
                    </th>
                    <th className="text-right py-3 px-4 text-xs font-semibold text-[#64748b] uppercase tracking-wide border-r border-[#e6eafb]">
                      MRP
                    </th>
                    <th className="text-right py-3 px-4 text-xs font-semibold text-[#64748b] uppercase tracking-wide">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bill.items?.map((item, index) => (
                    <tr key={index} className="border-b border-[#e6eafb]">
                      <td className="py-3 px-4 text-sm text-[#1f2937] border-r border-[#e6eafb]">{index + 1}</td>
                      <td className="py-3 px-4 text-sm text-[#1f2937] border-r border-[#e6eafb]">
                        <div>
                          <p className="font-medium">{item.itemName || "-"}</p>
                          {item.itemDescription && (
                            <p className="text-xs text-[#64748b] mt-1">{item.itemDescription}</p>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-sm text-[#1f2937] border-r border-[#e6eafb]">{item.size || "-"}</td>
                      <td className="py-3 px-4 text-sm text-[#1f2937] border-r border-[#e6eafb]">
                        {item.hsnCode || item.taxCode || "-"}
                      </td>
                      <td className="py-3 px-4 text-sm text-[#1f2937] text-right border-r border-[#e6eafb]">
                        {item.quantity?.toFixed(2) || "0.00"} PCS
                      </td>
                      <td className="py-3 px-4 text-sm text-[#1f2937] text-right border-r border-[#e6eafb]">
                        {item.stickerQuantity !== undefined && item.stickerQuantity !== null ? item.stickerQuantity : 1}
                      </td>
                      <td className="py-3 px-4 text-sm text-[#1f2937] text-right border-r border-[#e6eafb]">
                        {formatCurrency(item.rate || item.costPrice || 0).replace('₹', '').trim()}
                      </td>
                      <td className="py-3 px-4 text-sm text-[#1f2937] text-right border-r border-[#e6eafb]">
                        {formatCurrency(item.mrp || item.sellingPrice || 0).replace('₹', '').trim()}
                      </td>
                      <td className="py-3 px-4 text-sm text-[#1f2937] text-right font-medium">
                        {formatCurrency(item.amount || item.baseAmount || 0).replace('₹', '').trim()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Summary */}
            <div className="p-8 border-t border-[#e6eafb] bg-[#fafbff]">
              <div className="max-w-md ml-auto space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-[#64748b]">Sub Total</span>
                  <span className="text-[#1f2937] font-medium">
                    {formatCurrency(bill.subTotal || 0).replace('₹', '').trim()}
                  </span>
                </div>

                {/* Tax Breakdown */}
                {Object.entries(taxBreakdown).map(([key, value]) => (
                  <div key={key} className="flex justify-between text-sm">
                    <span className="text-[#64748b]">{key}</span>
                    <span className="text-[#1f2937] font-medium">{formatCurrency(value).replace('₹', '').trim()}</span>
                  </div>
                ))}

                {/* Discount */}
                {bill.discountAmount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-[#64748b]">Discount</span>
                    <span className="text-[#1f2937] font-medium text-[#10b981]">
                      -{formatCurrency(bill.discountAmount || 0).replace('₹', '').trim()}
                    </span>
                  </div>
                )}

                {/* TDS/TCS */}
                {bill.tdsTcsAmount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-[#64748b]">
                      {bill.tdsTcsType || "TDS"} ({bill.tdsTcsTax || ""})
                    </span>
                    <span className="text-[#1f2937] font-medium text-[#dc2626]">
                      -{formatCurrency(bill.tdsTcsAmount || 0).replace('₹', '').trim()}
                    </span>
                  </div>
                )}

                {/* Adjustment */}
                {bill.adjustment !== 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-[#64748b]">Adjustment</span>
                    <span className="text-[#1f2937] font-medium">
                      {bill.adjustment > 0 ? "+" : ""}
                      {formatCurrency(bill.adjustment || 0).replace('₹', '').trim()}
                    </span>
                  </div>
                )}

                <div className="pt-3 border-t border-[#e6eafb] flex justify-between">
                  <span className="text-base font-semibold text-[#1f2937]">Total</span>
                  <span className="text-base font-semibold text-[#1f2937]">
                    {formatCurrency(bill.finalTotal || 0)}
                  </span>
                </div>

                <div className="pt-3 border-t border-[#e6eafb] flex justify-between">
                  <span className="text-base font-semibold text-[#1f2937]">Balance Due</span>
                  <span className="text-base font-semibold text-[#1f2937]">
                    {formatCurrency(balanceDue)}
                  </span>
                </div>
              </div>
            </div>

            {/* Notes */}
            {bill.notes && (
              <div className="p-8 border-t border-[#e6eafb]">
                <h3 className="text-sm font-semibold text-[#64748b] uppercase tracking-wide mb-2">
                  Notes
                </h3>
                <p className="text-sm text-[#1f2937] whitespace-pre-wrap">{bill.notes}</p>
              </div>
            )}

            {/* Attachments */}
            {bill.attachments && bill.attachments.length > 0 && (
              <div className="p-8 border-t border-[#e6eafb]">
                <h3 className="text-sm font-semibold text-[#64748b] uppercase tracking-wide mb-4">
                  Attachments
                </h3>
                <AttachmentDisplay attachments={bill.attachments} />
              </div>
            )}

            {/* Authorized Signature */}
            <div className="p-8 border-t border-[#e6eafb]">
              <div className="max-w-xs">
                <div className="border-b border-[#e6eafb] h-16"></div>
                <p className="text-xs text-[#64748b] mt-2">Authorized Signature</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <RootfinConfirmModal
        open={deleteConfirm.show}
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        title={deleteConfirm.step === 1 ? "Delete this bill?" : "Are you absolutely sure?"}
        description={
          deleteConfirm.step === 1
            ? "This action will delete the bill and reverse the stock changes. This cannot be undone."
            : "This will permanently delete the bill and affect the stock in the group. This action cannot be reversed."
        }
        cancelLabel="Cancel"
        confirmLabel={deleting ? "Deleting..." : deleteConfirm.step === 1 ? "Delete" : "Delete Permanently"}
        confirmIcon={!deleting ? <Trash2 size={15} /> : null}
        variant="danger"
        loading={deleting}
      />
    </div>
  );
};

export default BillDetail;

