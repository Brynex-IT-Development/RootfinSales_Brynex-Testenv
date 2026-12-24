import { Routes, Route, useLocation, Navigate, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import usePreventNumberInputScroll from "./hooks/usePreventNumberInputScroll";
import { resolveNewRouteForPath } from "./hooks/useKeyboardFormNav";
import RootfinLoader from "./components/RootfinLoader.jsx";
import { RootfinDialogHost } from "./components/RootfinModal.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import DayBookInc from "./pages/BillWiseIncome.jsx";
import Datewisedaybook from "./pages/Datewisedaybook.jsx";
import SecurityReturn from "./pages/SecurityReturn";
import SecurityPending from "./pages/SecurityPending";
import Nav from "./components/Nav.jsx";
import DaybookGuard from "./components/DaybookGuard.jsx";
import SubscriptionNotice from "./components/SubscriptionNotice.jsx";
import NotInPlan from "./components/NotInPlan.jsx";
import { useHiddenPages } from "./utils/subscriptionPages";
import Subscription from "./pages/Subscription.jsx";
import Login from "./pages/Login.jsx";
import CloseReport from "./pages/CloseReport.jsx";
import AdminClose from "./pages/AdminClose.jsx";
import PendingDaybookClosures from "./pages/PendingDaybookClosures.jsx";
import ManageStores from "./pages/ManageStores.jsx";
import AddNewStore from "./pages/AddNewStore.jsx";
import AddNewUser from "./pages/AddNewUser.jsx";
import ExistingUsers from "./pages/ExistingUsers.jsx";
import EditUser from "./pages/EditUser.jsx";
import ResetUserPassword from "./pages/ResetUserPassword.jsx";
import Permissions from "./pages/Permissions.jsx";
import { isSuperAdmin, isAdminOrSuperAdmin } from "./utils/roleUtils.js";
import { usePermissions } from "./utils/permissionService";
import ShoeSalesItems from "./pages/ShoeSalesItems.jsx";
import ShoeSalesItemGroups from "./pages/ShoeSalesItemGroups.jsx";
import ShoeSalesItemGroupCreate from "./pages/ShoeSalesItemGroupCreate.jsx";
import ShoeSalesItemGroupDetail from "./pages/ShoeSalesItemGroupDetail.jsx";
import ShoeSalesItemCreate from "./pages/ShoeSalesItemCreate.jsx";
import ShoeSalesItemDetail from "./pages/ShoeSalesItemDetail.jsx";
import ShoeSalesItemDetailFromGroup from "./pages/ShoeSalesItemDetailFromGroup.jsx";
import ItemStockManagement from "./pages/ItemStockManagement.jsx";
import StandaloneItemStockManagement from "./pages/StandaloneItemStockManagement.jsx";
import ShoeSalesPriceLists from "./pages/ShoeSalesPriceLists.jsx";
import ShoeSalesPriceListCreate from "./pages/ShoeSalesPriceListCreate.jsx";
import InventoryAdjustments from "./pages/InventoryAdjustments.jsx";
import InventoryAdjustmentCreate from "./pages/InventoryAdjustmentCreate.jsx";
import InventoryAdjustmentDetail from "./pages/InventoryAdjustmentDetail.jsx";
import InventoryPackages from "./pages/InventoryPackages.jsx";
import InventoryPackageCreate from "./pages/InventoryPackageCreate.jsx";
import TransferOrders from "./pages/TransferOrders.jsx";
import TransferOrderCreate from "./pages/TransferOrderCreate.jsx";
import TransferOrderView from "./pages/TransferOrderView.jsx";
import StoreOrders from "./pages/StoreOrders.jsx";
import StoreOrderCreate from "./pages/StoreOrderCreate.jsx";
import StoreOrderView from "./pages/StoreOrderView.jsx";
import SalesOrders from "./pages/SalesOrders.jsx";
import SalesInvoices from "./pages/SalesInvoices.jsx";
import SalesInvoiceReturns from "./pages/SalesInvoiceReturns.jsx";
import SalesInvoiceCreate from "./pages/SalesInvoiceCreate.jsx";
import SalesInvoiceDetail from "./pages/SalesInvoiceDetail.jsx";
import DeliveryChallans from "./pages/DeliveryChallans.jsx";
import PaymentsReceived from "./pages/PaymentsReceived.jsx";
import SalesReturns from "./pages/SalesReturns.jsx";
import CreditNotes from "./pages/CreditNotes.jsx";
import Customers from "./pages/Customers.jsx";
import CustomerCreate from "./pages/CustomerCreate.jsx";
import InactiveItems from "./pages/InactiveItems.jsx";
import PurchaseVendors from "./pages/PurchaseVendors.jsx";
import PurchaseVendorCreate from "./pages/PurchaseVendorCreate.jsx";
import PurchaseVendorDetail from "./pages/PurchaseVendorDetail.jsx";
import PurchaseOrders from "./pages/PurchaseOrders.jsx";
import PurchaseOrderCreate from "./pages/PurchaseOrderCreate.jsx";
import PurchaseOrderDetail from "./pages/PurchaseOrderDetail.jsx";
import PurchaseReceives from "./pages/PurchaseReceives.jsx";
import PurchaseReceiveCreate from "./pages/PurchaseReceiveCreate.jsx";
import PurchaseReceiveDetail from "./pages/PurchaseReceiveDetail.jsx";
import Bills from "./pages/Bills.jsx";
import BillDetail from "./pages/BillDetail.jsx";
import PaymentsMade from "./pages/PaymentsMade.jsx";
import VendorCredits from "./pages/VendorCredits.jsx";
import VendorCreditDetail from "./pages/VendorCreditDetail.jsx";
import SalesReport from "./pages/SalesReport.jsx";
import SalesByInvoiceReport from "./pages/SalesByInvoiceReport.jsx";
import SalesByGroupReport from "./pages/SalesByGroupReport.jsx";
import InventoryReport from "./pages/InventoryReport.jsx";
import InventoryAgingReport from "./pages/InventoryAgingReport.jsx";
import ReorderAlerts from "./pages/ReorderAlerts.jsx";
import Income from "./pages/Income.jsx";
import Expenses from "./pages/Expenses.jsx";
import IncomeExpenseReport from "./pages/IncomeExpenseReport.jsx";
import RecordExpenses from "./pages/RecordExpenses.jsx";
import DirectIndirectExpenses from "./pages/DirectIndirectExpenses.jsx";
import LoyaltyPoints from "./pages/LoyaltyPoints.jsx";
import GiftCards from "./pages/GiftCards.jsx";
import Vouchers from "./pages/Vouchers.jsx";
import { isWarehouseStore } from "./utils/storeService";

const App = () => {
  const location = useLocation();
  console.log(location.pathname);
  const navigate = useNavigate();

  // Prevent mouse wheel from changing number input values globally
  usePreventNumberInputScroll();

  // Pages hidden by the subscription can't be opened by typing the address either
  const { isHidden: isHiddenBySubscription } = useHiddenPages();

  // Retrieve the current user from localStorage
  const currentuser = JSON.parse(localStorage.getItem("rootfinuser")); // Convert back to an object

  // Pages unticked for the user's role on the Permissions page can't be opened by
  // address or link either — only through the pages ticked for that role.
  const { hasSubpage, loaded: permissionsLoaded } = usePermissions(currentuser);
  const pageAllowed = !currentuser || hasSubpage(location.pathname);
  const userRole = (currentuser?.role || "").toLowerCase().trim();
  const userPower = (currentuser?.power || "").toLowerCase().trim();
  const userEmail = currentuser?.email?.toLowerCase().trim() || "";
  const userLocCode = (currentuser?.locCode || "").toString().trim();


  // Main system administrator - ALWAYS full admin access
  const isAdmin = 
    userRole === 'admin' || 
    userRole === 'super_admin' || 
    userRole === 'superadmin' ||
    isAdminOrSuperAdmin(currentuser);

  // Warehouse staff (central operations): warehouse role, or a warehouse-type store from the backend
  const isWarehouse = 
    userRole === 'warehouse_admin' ||
    (Boolean(userLocCode) && isWarehouseStore(userLocCode));

  // Cluster Admin / Cluster Manager (NEVER if main admin)
  const isClusterAdmin = !isAdmin && (
    userRole === "cluster_manager" || 
    userRole === "cluster_admin" || 
    userRole.includes("cluster")
  );
  const isClusterManager = isClusterAdmin;

  // Store Admin / Store Manager / Store User (NEVER if main admin or warehouse)
  const isStoreAdmin = !isAdmin && !isWarehouse && (
    userRole === "store_manager" || 
    userRole === "store_admin" || 
    userRole === "store_user" ||
    Boolean(currentuser?.storeName) ||
    Boolean(currentuser?.storeId) ||
    Boolean(userLocCode)
  );

  const isStoreOrClusterAdmin = isClusterAdmin || isStoreAdmin;

  // Allowed routes for cluster managers
  const clusterAllowedRoutes = ["/", "/datewisedaybook", "/reports/income-expense", "/reports/inventory", "/reports/sales", "/reports/sales-by-invoice", "/reports/sales-by-group"];
  const ClusterGuard = ({ children }) => {
    if (isClusterManager && !clusterAllowedRoutes.includes(location.pathname)) {
      return <Navigate to="/datewisedaybook" />;
    }
    return children;
  };

  // Login-only guard. Which pages each role may open is decided on the Permissions
  // page and enforced for every route below (see pageAllowed).
  const RequireLogin = ({ children }) => (currentuser ? children : <Navigate to="/login" />);

  // Global keyboard shortcut: C then R (sequential) to open invoice creation page
  const keySequenceRef = useRef('');
  const sequenceTimeoutRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      // Only trigger if not in an input field
      const target = e.target;
      const isInputField = target.tagName === 'INPUT' || 
                          target.tagName === 'TEXTAREA' || 
                          target.tagName === 'SELECT' ||
                          target.isContentEditable;
      
      if (isInputField) {
        // Reset sequence if user is typing in a field
        keySequenceRef.current = '';
        if (sequenceTimeoutRef.current) {
          clearTimeout(sequenceTimeoutRef.current);
          sequenceTimeoutRef.current = null;
        }
        return;
      }

      // Only process if user is logged in
      if (!currentuser) return;
      // Do not trigger navigation shortcuts while a modal or dropdown menu is open
      if (
        document.querySelector(
          '.rf-modal-backdrop, [data-kb-modal="true"], [data-kb-dropdown-menu="true"], .rf-select__menu'
        )
      ) {
        return;
      }

      const key = e.key.toLowerCase();

      // Single-key "N": open the New Bill / New Purchase Order / New Purchase Return / New Invoice
      // page corresponding to the current module (when not typing and no modifier key is pressed)
      if (key === "n" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        const targetNewRoute = resolveNewRouteForPath(location.pathname);
        if (targetNewRoute && !isHiddenBySubscription(targetNewRoute) && hasSubpage(targetNewRoute)) {
          e.preventDefault();
          e.stopPropagation();
          keySequenceRef.current = '';
          navigate(targetNewRoute);
          return;
        }
      }

      // Clear timeout if it exists
      if (sequenceTimeoutRef.current) {
        clearTimeout(sequenceTimeoutRef.current);
        sequenceTimeoutRef.current = null;
      }

      // Build sequence: first 'c', then 'r'
      if (key === 'c' && keySequenceRef.current === '') {
        keySequenceRef.current = 'c';
        // Reset sequence after 1 second if 'r' is not pressed
        sequenceTimeoutRef.current = setTimeout(() => {
          keySequenceRef.current = '';
        }, 1000);
      } else if (key === 'r' && keySequenceRef.current === 'c') {
        // Sequence complete: C then R
        e.preventDefault();
        e.stopPropagation();
        keySequenceRef.current = '';
        navigate("/sales/invoices/new");
      } else {
        // Reset sequence if wrong key is pressed
        keySequenceRef.current = '';
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (sequenceTimeoutRef.current) {
        clearTimeout(sequenceTimeoutRef.current);
        sequenceTimeoutRef.current = null;
      }
    };
  }, [navigate, currentuser, location.pathname, isHiddenBySubscription, hasSubpage]);

  // Initial page reload splash screen with animated RootFin upward-growing arrow
  const [showSplash, setShowSplash] = useState(true);
  const [fadingSplash, setFadingSplash] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFadingSplash(true), 1200);
    const hideTimer = setTimeout(() => setShowSplash(false), 1700);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  return (
    <div className="">
      <RootfinLoader visible={showSplash} fading={fadingSplash} />
      {currentuser && <Nav />} {/* Show Nav only if user is logged in */}
      {currentuser && <SubscriptionNotice />}
      <div className="w-full">
        <DaybookGuard user={currentuser} admin={isAdmin}>
        {currentuser && isHiddenBySubscription(location.pathname) ? <NotInPlan /> :
         currentuser && !permissionsLoaded ? null :
         !pageAllowed ? <Navigate to="/" replace /> : (
        <Routes>
          {/* Login Route */}
          <Route path="/login" element={!currentuser ? <Login /> : <Navigate to="/" />} />

          {/* Protected Routes (Redirect to Login if Not Authenticated) */}
          <Route path="/" element={currentuser ? <Dashboard /> : <Navigate to="/login" />} />
          <Route path="/daybook" element={currentuser ? <DayBookInc admin={isAdmin} /> : <Navigate to="/login" />} />
          <Route path="/datewisedaybook" element={currentuser ? <Datewisedaybook /> : <Navigate to="/login" />} />
          <Route path="/Income&Expenses" element={currentuser ? <ClusterGuard><SecurityReturn /></ClusterGuard> : <Navigate to="/login" />} />
          <Route path="/income" element={currentuser ? <Income /> : <Navigate to="/login" />} />
          <Route path="/expenses" element={currentuser ? <Expenses /> : <Navigate to="/login" />} />
          <Route path="/record-expense" element={<RequireLogin><RecordExpenses /></RequireLogin>} />
          <Route path="/record-expenses" element={<RequireLogin><RecordExpenses /></RequireLogin>} />
          <Route path="/record-expense/new" element={<RequireLogin><DirectIndirectExpenses initialType="direct" /></RequireLogin>} />
          <Route path="/direct-expenses" element={<RequireLogin><DirectIndirectExpenses initialType="direct" /></RequireLogin>} />
          <Route path="/indirect-expenses" element={<RequireLogin><DirectIndirectExpenses initialType="indirect" /></RequireLogin>} />
          <Route path="/CashBankLedger" element={currentuser ? <ClusterGuard><SecurityPending /></ClusterGuard> : <Navigate to="/login" />} />
          <Route path="/CloseReport" element={<RequireLogin><CloseReport /></RequireLogin>} />
          <Route path="/AdminClose" element={<RequireLogin><AdminClose /></RequireLogin>} />
          <Route path="/pending-closures" element={<RequireLogin><PendingDaybookClosures /></RequireLogin>} />
          <Route path="/ManageStores" element={isAdmin || isSuperAdmin(currentuser) ? <ManageStores /> : <Navigate to='/' />} />
          
          {/* Manage Users Routes */}
          <Route path="/manage-users/add-store" element={<Navigate to='/manage-users/add-user' replace />} />
          <Route path="/manage-users/add-user" element={<RequireLogin><AddNewUser /></RequireLogin>} />
          <Route path="/manage-users/permissions" element={isSuperAdmin(currentuser) ? <Permissions /> : <Navigate to='/' />} />
          <Route path="/manage-users/subscription" element={isSuperAdmin(currentuser) ? <Subscription /> : <Navigate to='/' />} />
          <Route path="/manage-users/existing-users" element={<RequireLogin><ExistingUsers /></RequireLogin>} />
          <Route path="/manage-users/edit-user/:id" element={<RequireLogin><EditUser /></RequireLogin>} />
          <Route path="/manage-users/reset-password" element={<RequireLogin><ResetUserPassword /></RequireLogin>} />
          
          <Route path="/shoe-sales/items" element={currentuser ? <ShoeSalesItems /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/inactive-items" element={<RequireLogin><InactiveItems /></RequireLogin>} />
          <Route path="/shoe-sales/items/:itemId/stocks" element={(isAdmin || isWarehouse) ? <StandaloneItemStockManagement /> : <Navigate to="/" />} />
          <Route path="/shoe-sales/items/:itemId/edit" element={currentuser ? <ShoeSalesItemCreate /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/items/:itemId" element={currentuser ? <ShoeSalesItemDetail /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/items/new" element={currentuser ? <ShoeSalesItemCreate /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/item-groups" element={currentuser ? <ShoeSalesItemGroups /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/item-groups/new" element={isAdmin ? <ShoeSalesItemGroupCreate /> : <Navigate to="/shoe-sales/item-groups" />} />
          <Route path="/shoe-sales/item-groups/:id/items/new" element={currentuser ? <ShoeSalesItemCreate /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/item-groups/:id/items/:itemId/edit" element={currentuser ? <ShoeSalesItemCreate /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/item-groups/:id/items/:itemId/stocks" element={(isAdmin || isWarehouse) ? <ItemStockManagement /> : <Navigate to="/" />} />
          <Route path="/shoe-sales/item-groups/:id/items/:itemId" element={currentuser ? <ShoeSalesItemDetailFromGroup /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/item-groups/:id/edit" element={currentuser ? <ShoeSalesItemGroupCreate /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/item-groups/:id" element={currentuser ? <ShoeSalesItemGroupDetail /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/price-lists" element={currentuser ? <ShoeSalesPriceLists /> : <Navigate to="/login" />} />
          <Route path="/shoe-sales/price-lists/new" element={currentuser ? <ShoeSalesPriceListCreate /> : <Navigate to="/login" />} />
          <Route path="/inventory/adjustments" element={<RequireLogin><InventoryAdjustments /></RequireLogin>} />
          <Route path="/inventory/adjustments/new" element={<RequireLogin><InventoryAdjustmentCreate /></RequireLogin>} />
          <Route path="/inventory/adjustments/:id" element={<RequireLogin><InventoryAdjustmentDetail /></RequireLogin>} />
          <Route path="/inventory/adjustments/:id/edit" element={<RequireLogin><InventoryAdjustmentCreate /></RequireLogin>} />
          <Route path="/inventory/packages" element={currentuser ? <InventoryPackages /> : <Navigate to="/login" />} />
          <Route path="/inventory/packages/new" element={currentuser ? <InventoryPackageCreate /> : <Navigate to="/login" />} />
          <Route path="/inventory/transfer-orders" element={currentuser ? <TransferOrders /> : <Navigate to="/login" />} />
          <Route path="/inventory/transfer-orders/new" element={currentuser ? <TransferOrderCreate /> : <Navigate to="/login" />} />
          <Route path="/inventory/transfer-orders/:id" element={currentuser ? <TransferOrderView /> : <Navigate to="/login" />} />
          <Route path="/inventory/transfer-orders/:id/edit" element={currentuser ? <TransferOrderCreate /> : <Navigate to="/login" />} />
          <Route path="/inventory/store-orders" element={currentuser ? <StoreOrders /> : <Navigate to="/login" />} />
          <Route path="/inventory/store-orders/new" element={currentuser ? <StoreOrderCreate /> : <Navigate to="/login" />} />
          <Route path="/inventory/store-orders/:id" element={currentuser ? <StoreOrderView /> : <Navigate to="/login" />} />
          <Route path="/inventory/store-orders/:id/edit" element={currentuser ? <StoreOrderCreate /> : <Navigate to="/login" />} />
          <Route path="/sales/customers" element={currentuser ? <Customers /> : <Navigate to="/login" />} />
          <Route path="/sales/customers/new" element={currentuser ? <CustomerCreate /> : <Navigate to="/login" />} />
          <Route path="/sales/orders" element={currentuser ? <SalesOrders /> : <Navigate to="/login" />} />
          <Route path="/sales/invoices" element={currentuser ? <SalesInvoices /> : <Navigate to="/login" />} />
          <Route path="/sales/invoices/returns" element={currentuser ? <SalesInvoiceReturns /> : <Navigate to="/login" />} />
          <Route path="/sales/invoices/new" element={currentuser ? <SalesInvoiceCreate /> : <Navigate to="/login" />} />
          <Route path="/sales/invoices/:id/edit" element={currentuser ? <SalesInvoiceCreate /> : <Navigate to="/login" />} />
          <Route path="/sales/invoices/:id" element={currentuser ? <SalesInvoiceDetail /> : <Navigate to="/login" />} />
          <Route path="/sales/delivery-challans" element={currentuser ? <DeliveryChallans /> : <Navigate to="/login" />} />
          <Route path="/sales/payments-received" element={currentuser ? <PaymentsReceived /> : <Navigate to="/login" />} />
          <Route path="/sales/returns" element={currentuser ? <SalesReturns /> : <Navigate to="/login" />} />
          <Route path="/sales/credit-notes" element={currentuser ? <CreditNotes /> : <Navigate to="/login" />} />

          <Route path="/shoe-sales/inactive" element={<RequireLogin><InactiveItems /></RequireLogin>} />

          {/* Purchase */}
          <Route path="/purchase/orders" element={<RequireLogin><PurchaseOrders /></RequireLogin>} />
          <Route path="/purchase/orders/new" element={<RequireLogin><PurchaseOrderCreate /></RequireLogin>} />
          <Route path="/purchase/orders/:id/edit" element={<RequireLogin><PurchaseOrderCreate /></RequireLogin>} />
          <Route path="/purchase/orders/:id" element={<RequireLogin><PurchaseOrderDetail /></RequireLogin>} />
          <Route path="/purchase/receives" element={<RequireLogin><PurchaseReceives /></RequireLogin>} />
          <Route path="/purchase/receives/new" element={<RequireLogin><PurchaseReceiveCreate /></RequireLogin>} />
          <Route path="/purchase/receives/:id/edit" element={<RequireLogin><PurchaseReceiveCreate /></RequireLogin>} />
          <Route path="/purchase/receives/:id" element={<RequireLogin><PurchaseReceiveDetail /></RequireLogin>} />
          <Route path="/purchase/bills/new" element={<RequireLogin><Bills /></RequireLogin>} />
          <Route path="/purchase/bills/:id/edit" element={<RequireLogin><Bills /></RequireLogin>} />
          <Route path="/purchase/bills/:id" element={<RequireLogin><BillDetail /></RequireLogin>} />
          <Route path="/purchase/bills" element={<RequireLogin><Bills /></RequireLogin>} />
          <Route path="/purchase/payments" element={<RequireLogin><PaymentsMade /></RequireLogin>} />
          <Route path="/purchase/vendor-credits/new" element={<RequireLogin><VendorCredits /></RequireLogin>} />
          <Route path="/purchase/vendor-credits/:id/edit" element={<RequireLogin><VendorCredits /></RequireLogin>} />
          <Route path="/purchase/vendor-credits/:id" element={<RequireLogin><VendorCreditDetail /></RequireLogin>} />
          <Route path="/purchase/vendor-credits" element={<RequireLogin><VendorCredits /></RequireLogin>} />
          <Route path="/purchase/vendors" element={<RequireLogin><PurchaseVendors /></RequireLogin>} />
          <Route path="/purchase/vendors/new" element={<RequireLogin><PurchaseVendorCreate /></RequireLogin>} />
          <Route path="/purchase/vendors/:id/edit" element={<RequireLogin><PurchaseVendorCreate /></RequireLogin>} />
          <Route path="/purchase/vendors/:id" element={<RequireLogin><PurchaseVendorDetail /></RequireLogin>} />

          {/* Reports */}
          <Route path="/reports/sales-by-invoice" element={currentuser ? <SalesByInvoiceReport /> : <Navigate to="/login" />} />
          <Route path="/reports/sales-by-group" element={currentuser ? <SalesByGroupReport /> : <Navigate to="/login" />} />
          <Route path="/reports/sales" element={currentuser ? <SalesReport /> : <Navigate to="/login" />} />
          <Route path="/reports/inventory" element={currentuser ? <InventoryReport /> : <Navigate to="/login" />} />
          <Route path="/reports/aging" element={currentuser ? <InventoryAgingReport /> : <Navigate to="/login" />} />
          <Route path="/reports/income-expense" element={currentuser ? <IncomeExpenseReport /> : <Navigate to="/login" />} />
          
          {/* Offers */}
          <Route path="/offers/loyalty-points" element={<RequireLogin><LoyaltyPoints /></RequireLogin>} />
          <Route path="/offers/gift-cards" element={<RequireLogin><GiftCards /></RequireLogin>} />
          <Route path="/offers/vouchers" element={<RequireLogin><Vouchers /></RequireLogin>} />

          {/* Reorder Alerts */}
          <Route path="/inventory/reorder-alerts" element={<RequireLogin><ReorderAlerts /></RequireLogin>} />

        </Routes>
        )}
        </DaybookGuard>
      </div>
      <RootfinDialogHost />
    </div>
  );
};

export default App;
