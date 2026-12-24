import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import {
    LayoutDashboard,
    BookOpen,
    LineChart,
    ShoppingCart,
    Box,
    Truck,
    BarChart3,
    Wallet,
    SquarePen,
    Banknote,
    CalendarClock,
    ClipboardCheck,
    LockKeyhole,
    Users,
    FileText,
    RotateCcw,
    List,
    Layers,
    SlidersHorizontal,
    ArrowLeftRight,
    ShoppingBasket,
    AlertTriangle,
    Archive,
    ClipboardList,
    PackageCheck,
    ReceiptText,
    Undo2,
    Building2,
    FileSpreadsheet,
    TrendingUp,
    PieChart,
    Boxes,
    Hourglass,
    Scale,
    ShieldCheck,
    CreditCard,
    Gift,
    Award,
    Ticket,
    UserPlus,
    UserCog,
    KeyRound,
    ChevronRight,
    LogOut,
    Menu,
} from "lucide-react";
import { usePermissions } from "../utils/permissionService";
import { useHiddenPages } from "../utils/subscriptionPages";
import { isSuperAdmin, getRoleLabel, isAdminOrSuperAdmin } from "../utils/roleUtils";
import { findStore } from "../utils/storeService";

// ── Icon rail geometry and timing ──
// Colours stay on the RootFin palette: #0E0E10 rail, #F2572B accent (black on top of it,
// as before) and #F6825F as the lighter accent tint (the theme's purple-400 slot).
const RAIL_WIDTH = 80;          // fallback for the rail's right edge (5rem)
const FLYOUT_GAP = 10;          // space between the rail and a label or sub-menu
const EDGE = 12;                // a sub-menu keeps this far from the top/bottom of the screen
const PANEL_CHROME = 64;        // sub-menu height without its rows
const ROW_PITCH = 38;           // one row (36px) plus the gap under it
const CLOSE_DELAY = 160;        // mouse leave → close
const TAP_GUARD = 350;          // a click this soon after a hover-open doesn't close
const FLYOUT_ID = "rf-rail-flyout";
const ACCOUNT_ID = "rf-rail-account";

const clamp = (min, value, max) => Math.max(min, Math.min(value, max));

const railItemClass = (state) => {
    const base =
        "rf-rail-focus relative flex items-center justify-center w-[52px] h-[52px] shrink-0 rounded-[16px] cursor-pointer select-none " +
        "transition-[background-color,color,box-shadow,scale] duration-200 ease-out motion-reduce:transition-none active:scale-94";
    if (state === "active") return `${base} bg-[#F2572B] text-black shadow-[0_6px_22px_rgba(242,87,43,0.45)]`;
    if (state === "expanded") return `${base} bg-white/[0.09] text-white`;
    return `${base} text-zinc-100 hover:bg-white/[0.07]`;
};

const panelSurface =
    "rounded-[18px] bg-[#141518]/95 backdrop-blur-xl border border-white/[0.07] " +
    "shadow-[0_24px_60px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.05)]";

const panelMotion = (open) => open
    ? "opacity-100 translate-x-0 scale-100 duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
    : "opacity-0 -translate-x-2 scale-97 duration-150 ease-in pointer-events-none";

const Nav = () => {
    const location = useLocation();
    const currentuser = JSON.parse(localStorage.getItem("rootfinuser")); // Convert back to an object

    // Check user roles and access control
    const userRole = (currentuser?.role || "").toLowerCase().trim();
    const userPower = (currentuser?.power || "").toLowerCase().trim();


    // Main system administrator - ALWAYS full admin access
    const isAdmin =
        userRole === 'admin' ||
        userRole === 'warehouse_admin' ||
        userRole === 'super_admin' ||
        userRole === 'superadmin' ||
        userPower === 'admin' ||
        userPower === 'super_admin' ||
        isAdminOrSuperAdmin(currentuser);

    // Which pages each role sees is decided only on the Permissions page (hasModule /
    // hasSubpage below), so ticking or unticking a page there changes this menu.

    const activePath = location.pathname;

    const { hasModule, hasSubpage, isSuperAdminUser } = usePermissions(currentuser);
    // Pages hidden by the subscription are hidden for everyone, admins included
    const { isHidden: isHiddenBySubscription } = useHiddenPages();

    const handleLogout = () => {
        try {
            localStorage.removeItem("rootfinuser");
            localStorage.removeItem("rootfin_auth_token");
            window.location.reload();
        } catch (error) {
            console.error("Logout error:", error);
        }
    };

    const isSuper = isSuperAdmin(currentuser);
    // Username is just a store name (from the backend store list), not a person
    const isLocationName = Boolean(findStore(currentuser?.username));
    const userDisplayName = isSuper ? "Brynex Admin" : ((!isLocationName && currentuser?.username) || currentuser?.name || (isAdmin ? "Brynex Admin" : "User"));
    const userEmailDisplay = currentuser?.email || "admin@gmail.com";
    const getUserRoleTitle = () => {
        if (isSuperAdmin(currentuser)) return "Super Administrator";
        if (isAdmin) return "Administrator";
        return getRoleLabel(currentuser?.role);
    };
    const userInitial = (userDisplayName || "A").charAt(0).toUpperCase();

    // Only the Super Admin sees every sub-page; every other role (Admin and Warehouse
    // Admin included) sees just the pages ticked for it on the Permissions page.
    const allowAllSubpages = isSuper;
    const checkSubpage = (path) => !isHiddenBySubscription(path) && (allowAllSubpages || hasSubpage(path));

    const salesLinks = [
        { to: "/sales/invoices", label: "Invoices", Icon: FileText },
        { to: "/sales/returns", label: "Invoice Return", Icon: RotateCcw }
    ].filter(link => checkSubpage(link.to));

    const offersLinks = [
        { to: "/offers/loyalty-points", label: "Loyalty Points", Icon: Award },
        { to: "/offers/gift-cards", label: "Gift Cards", Icon: Gift },
        { to: "/offers/vouchers", label: "Vouchers", Icon: Ticket }
    ].filter(link => checkSubpage(link.to));

    const inventoryLinks = [
        { to: "/shoe-sales/items", label: "Items", Icon: List },
        { to: "/shoe-sales/item-groups", label: "Item Groups", Icon: Layers },
        { to: "/inventory/adjustments", label: "Inventory Adjustments", Icon: SlidersHorizontal },
        { to: "/inventory/transfer-orders", label: "Transfer Orders", Icon: ArrowLeftRight },
        { to: "/inventory/store-orders", label: "Store Orders", Icon: ShoppingBasket },
        { to: "/inventory/reorder-alerts", label: "Reorder Alerts", Icon: AlertTriangle },
        { to: "/shoe-sales/inactive", label: "Inactive", Icon: Archive }
    ].filter(link => checkSubpage(link.to));

    const purchaseLinks = [
        { to: "/purchase/orders", label: "Purchase Orders", Icon: ClipboardList },
        { to: "/purchase/receives", label: "Purchase Receives", Icon: PackageCheck },
        { to: "/purchase/bills", label: "Bills", Icon: ReceiptText },
        { to: "/purchase/vendor-credits", label: "Purchase Return", Icon: Undo2 },
        { to: "/purchase/vendors", label: "Vendors", Icon: Building2 },
    ].filter(link => checkSubpage(link.to));

    const reportsLinks = [
        { to: "/reports/sales-by-invoice", label: "Sales by Invoice", Icon: FileSpreadsheet },
        { to: "/reports/sales", label: "Sales Report", Icon: TrendingUp },
        { to: "/reports/sales-by-group", label: "Sales by Group", Icon: PieChart },
        { to: "/reports/inventory", label: "Inventory Report", Icon: Boxes },
        { to: "/reports/aging", label: "Aging Report", Icon: Hourglass },
        { to: "/reports/income-expense", label: "Income & Expense", Icon: Scale }
    ].filter(link => checkSubpage(link.to));

    const manageUsersLinks = [
        ...(isSuperAdminUser ? [
            { to: "/manage-users/permissions", label: "Permissions", Icon: ShieldCheck },
            { to: "/manage-users/subscription", label: "Subscription", Icon: CreditCard },
        ] : []),
        { to: "/manage-users/add-user", label: "Add New User", Icon: UserPlus },
        { to: "/manage-users/existing-users", label: "Existing Users", Icon: UserCog },
        { to: "/manage-users/reset-password", label: "Reset Password", Icon: KeyRound },
    ].filter(link => checkSubpage(link.to));

    // Menu, in its original order. Single links: { key, label, Icon, to, matches? }.
    // Groups: { key, label, Icon, links, prefixes } (prefixes keep sub-pages highlighted).
    // `show` carries the same module/permission rules the menu always had.
    const menuItems = [
        // Dashboard - Home (always listed: every role lands here after login)
        { key: "dashboard", label: "Dashboard", Icon: LayoutDashboard, to: "/", matches: [""], show: true },
        { key: "daybook", label: "Day Book", Icon: BookOpen, to: "/daybook", show: hasModule("daybook") },
        { key: "financialSummary", label: "Financial Summary", Icon: LineChart, to: "/datewisedaybook", show: hasModule("financial_summary") },
        { key: "sales", label: "Sales", Icon: ShoppingCart, links: salesLinks, prefixes: ["/sales/"], show: hasModule("sales") && salesLinks.length > 0 },
        { key: "offers", label: "Offers", Icon: Gift, links: offersLinks, prefixes: ["/offers/"], show: hasModule("offers") && offersLinks.length > 0 },
        { key: "inventory", label: "Inventory", Icon: Box, links: inventoryLinks, prefixes: ["/inventory/", "/shoe-sales/"], show: hasModule("inventory") && inventoryLinks.length > 0 },
        { key: "purchase", label: "Purchase", Icon: Truck, links: purchaseLinks, prefixes: ["/purchase/"], show: hasModule("purchase") && purchaseLinks.length > 0 },
        { key: "reports", label: "Reports", Icon: BarChart3, links: reportsLinks, prefixes: ["/reports/"], show: hasModule("reports") && reportsLinks.length > 0 },
        { key: "income", label: "Income", Icon: Wallet, to: "/income", show: hasModule("income") },
        {
            key: "recordExpense", label: "Record Expense", Icon: SquarePen, to: "/record-expense",
            matches: ["/record-expenses", "/record-expense/new", "/direct-expenses", "/indirect-expenses"],
            show: hasModule("record_expense"),
        },
        { key: "expenses", label: "Expenses", Icon: Banknote, to: "/expenses", show: hasModule("expenses") },
        { key: "lateClosures", label: "Late Closures", Icon: CalendarClock, to: "/pending-closures", show: hasModule("late_closures") },
        { key: "closeReport", label: "Close Report", Icon: ClipboardCheck, to: "/CloseReport", show: hasModule("close_report") },
        { key: "adminClose", label: "Admin Close", Icon: LockKeyhole, to: "/AdminClose", show: hasModule("admin_close") },
        {
            key: "manageUsers", label: "Manage Users", Icon: Users, links: manageUsersLinks, prefixes: ["/manage-users/"],
            show: (hasModule("manage_users") || hasModule("manageUsers")) && manageUsersLinks.length > 0,
        },
    ].filter((item) => item.show && !(item.to && isHiddenBySubscription(item.to)));

    const groupsByKey = Object.fromEntries(menuItems.filter((item) => item.links).map((item) => [item.key, item]));

    const isItemActive = (item) => item.links
        ? item.links.some((link) => link.to === activePath) || item.prefixes.some((prefix) => activePath.startsWith(prefix))
        : activePath === item.to || Boolean(item.matches?.includes(activePath));

    // ── Drawer below lg (unchanged mechanism: floating menu button + backdrop) ──
    const [mobileOpen, setMobileOpen] = useState(false);

    // ── Flyout state ──
    const asideRef = useRef(null);
    const panelRef = useRef(null);
    const accountBtnRef = useRef(null);
    const accountPanelRef = useRef(null);
    const logoutRef = useRef(null);
    const itemRefs = useRef({});
    const closeTimerRef = useRef(null);
    const openKeyRef = useRef(null);            // mirrors flyout.open/key synchronously for event handlers
    const hoverOpenRef = useRef({ key: null, t: 0 });

    // The panel stays mounted after closing so it can animate out.
    const [flyout, setFlyout] = useState({ key: null, top: 0, left: RAIL_WIDTH + FLYOUT_GAP, open: false, follow: false, openId: 0 });
    const [tip, setTip] = useState(null);       // { key, label, sub?, top, left }
    const [account, setAccount] = useState({ open: false, bottom: EDGE, left: RAIL_WIDTH + FLYOUT_GAP });

    const flyoutLeft = () => (asideRef.current?.getBoundingClientRect().right ?? RAIL_WIDTH) + FLYOUT_GAP;

    const cancelClose = useCallback(() => clearTimeout(closeTimerRef.current), []);

    const closeFlyout = useCallback(() => {
        clearTimeout(closeTimerRef.current);
        if (!openKeyRef.current) return;
        openKeyRef.current = null;
        setFlyout((prev) => ({ ...prev, open: false, follow: false }));
    }, []);

    const scheduleClose = useCallback(() => {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(closeFlyout, CLOSE_DELAY);
    }, [closeFlyout]);

    const closeAccount = useCallback(() => setAccount((prev) => (prev.open ? { ...prev, open: false } : prev)), []);

    const panelTopFor = (key) => {
        const btn = itemRefs.current[key];
        const group = groupsByKey[key];
        if (!btn || !group) return null;
        const rect = btn.getBoundingClientRect();
        const panelHeight = PANEL_CHROME + group.links.length * ROW_PITCH;
        return clamp(EDGE, rect.top - 6, window.innerHeight - panelHeight - EDGE);
    };

    const focusRow = (which) => {
        const rows = panelRef.current ? [...panelRef.current.querySelectorAll("[data-rail-row]")] : [];
        (which === "last" ? rows[rows.length - 1] : rows[0])?.focus();
    };

    const openGroup = (key, focusWhich) => {
        const top = panelTopFor(key);
        if (top === null) return;
        clearTimeout(closeTimerRef.current);
        const left = flyoutLeft();
        const wasOpenKey = openKeyRef.current;
        openKeyRef.current = key;
        setTip(null);
        closeAccount();
        setFlyout((prev) => ({
            key,
            top,
            left,
            open: true,
            // Glide (animate `top`) only when switching groups while the panel is open.
            follow: wasOpenKey === key ? prev.follow : Boolean(wasOpenKey),
            // New keys for the rows on every open or switch, so the cascade replays.
            openId: wasOpenKey === key ? prev.openId : prev.openId + 1,
        }));
        if (focusWhich) requestAnimationFrame(() => focusRow(focusWhich));
    };

    const showTip = (key, label, el, sub) => {
        closeFlyout();
        const rect = el.getBoundingClientRect();
        setTip({ key, label, sub, top: rect.top + rect.height / 2, left: flyoutLeft() });
    };
    const hideTip = () => setTip(null);

    // ── Group icon handlers ──
    const handleGroupEnter = (key) => {
        if (openKeyRef.current !== key) hoverOpenRef.current = { key, t: performance.now() };
        openGroup(key);
    };

    const handleGroupClick = (event, key) => {
        // Enter/Space arrive as a click with detail 0: open and move into the panel.
        if (event.detail === 0) {
            openGroup(key, "first");
            return;
        }
        if (openKeyRef.current === key) {
            // A tap fires mouseenter then click; don't let that click undo the open.
            const hover = hoverOpenRef.current;
            if (hover.key === key && performance.now() - hover.t < TAP_GUARD) return;
            closeFlyout();
        } else {
            openGroup(key);
        }
    };

    const handleGroupKeyDown = (event, key) => {
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
            event.preventDefault();
            openGroup(key, "first");
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            openGroup(key, "last");
        }
    };

    // ── Panel handlers ──
    const handlePanelKeyDown = (event) => {
        const rows = [...panelRef.current.querySelectorAll("[data-rail-row]")];
        if (!rows.length) return;
        const index = rows.indexOf(document.activeElement);
        const key = openKeyRef.current;
        const btn = key ? itemRefs.current[key] : null;
        switch (event.key) {
            case "ArrowDown":
                event.preventDefault();
                rows[index < 0 ? 0 : (index + 1) % rows.length].focus();
                break;
            case "ArrowUp":
                event.preventDefault();
                rows[index <= 0 ? rows.length - 1 : index - 1].focus();
                break;
            case "Home":
                event.preventDefault();
                rows[0].focus();
                break;
            case "End":
                event.preventDefault();
                rows[rows.length - 1].focus();
                break;
            case "ArrowLeft":
                event.preventDefault();
                closeFlyout();
                btn?.focus();
                break;
            case "Tab": {
                // The panel lives at the end of <body>; Tab carries on through the rail instead.
                event.preventDefault();
                closeFlyout();
                if (!btn) break;
                if (event.shiftKey) {
                    btn.focus();
                } else {
                    const focusables = [...asideRef.current.querySelectorAll("a[href], button:not([disabled])")];
                    (focusables[focusables.indexOf(btn) + 1] || btn).focus();
                }
                break;
            }
            default:
                break;
        }
    };

    // Focus leaving the panel closes it. Focus moving to the panel's own icon is left to that
    // icon's click/keys (which close it themselves), so a click on it toggles instead of reopening.
    const handlePanelBlur = (event) => {
        const next = event.relatedTarget;
        const ownIcon = openKeyRef.current ? itemRefs.current[openKeyRef.current] : null;
        if (next && next !== ownIcon && !panelRef.current?.contains(next)) closeFlyout();
    };

    // ── Account (avatar) ──
    const openAccount = (focusLogout) => {
        closeFlyout();
        setTip(null);
        const rect = accountBtnRef.current.getBoundingClientRect();
        setAccount({ open: true, bottom: Math.max(EDGE, window.innerHeight - rect.bottom), left: flyoutLeft() });
        if (focusLogout) requestAnimationFrame(() => logoutRef.current?.focus());
    };

    const handleAccountBlur = (event) => {
        const next = event.relatedTarget;
        if (next && !accountPanelRef.current?.contains(next) && next !== accountBtnRef.current) closeAccount();
    };

    // Pages size themselves from the `sidebar-open` body class (they render ml-[240px]);
    // index.css remaps that offset to --sidebar-rail-width on desktop and 0 on mobile.
    useEffect(() => {
        document.body.classList.add("sidebar-open");
        document.body.classList.remove("sidebar-closed");
        window.dispatchEvent(new CustomEvent("sidebar-changed", { detail: { isOpen: true } }));
    }, []);

    // Close the drawer when the screen grows to desktop size.
    useEffect(() => {
        const mq = window.matchMedia("(min-width: 1024px)");
        const handleChange = (e) => { if (e.matches) setMobileOpen(false); };
        mq.addEventListener("change", handleChange);
        return () => mq.removeEventListener("change", handleChange);
    }, []);

    // Any route change closes the sub-menu, label, account menu and drawer.
    useEffect(() => {
        closeFlyout();
        closeAccount();
        setTip(null);
        setMobileOpen(false);
    }, [location.pathname, closeFlyout, closeAccount]);

    // Lock body scroll while the drawer is open.
    useEffect(() => {
        if (!mobileOpen) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [mobileOpen]);

    // Escape: sub-menu first (focus back to its icon), then account menu, then drawer.
    useEffect(() => {
        const handleKey = (e) => {
            if (e.key !== "Escape") return;
            setTip(null);
            const active = document.activeElement;
            const key = openKeyRef.current;
            if (key) {
                const focusWasHere = asideRef.current?.contains(active) || panelRef.current?.contains(active);
                closeFlyout();
                if (focusWasHere) itemRefs.current[key]?.focus();
                return;
            }
            if (account.open) {
                const focusWasHere = accountPanelRef.current?.contains(active) || active === accountBtnRef.current;
                closeAccount();
                if (focusWasHere) accountBtnRef.current?.focus();
                return;
            }
            if (mobileOpen) setMobileOpen(false);
        };
        document.addEventListener("keydown", handleKey);
        return () => document.removeEventListener("keydown", handleKey);
    }, [account.open, mobileOpen, closeFlyout, closeAccount]);

    // A press outside the rail and its panels closes them.
    useEffect(() => {
        if (!flyout.open && !account.open) return;
        const handlePointerDown = (e) => {
            const target = e.target;
            if (openKeyRef.current && !asideRef.current?.contains(target) && !panelRef.current?.contains(target)) {
                closeFlyout();
            }
            if (!accountPanelRef.current?.contains(target) && !accountBtnRef.current?.contains(target)) {
                closeAccount();
            }
        };
        document.addEventListener("pointerdown", handlePointerDown);
        return () => document.removeEventListener("pointerdown", handlePointerDown);
    }, [flyout.open, account.open, closeFlyout, closeAccount]);

    // Positions are measured once; a resized window would leave them stale.
    useEffect(() => {
        const handleResize = () => {
            closeFlyout();
            closeAccount();
            setTip(null);
        };
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [closeFlyout, closeAccount]);

    useEffect(() => () => clearTimeout(closeTimerRef.current), []);

    // Scrolling the rail moves the icons, so keep the open panel lined up with its icon.
    const handleNavScroll = () => {
        setTip(null);
        const key = openKeyRef.current;
        if (!key) return;
        const top = panelTopFor(key);
        if (top !== null) setFlyout((prev) => ({ ...prev, top, follow: false }));
    };

    if (location.pathname === "/login") return null;

    const panelGroup = flyout.key ? groupsByKey[flyout.key] : null;
    const PanelIcon = panelGroup?.Icon;

    return (
        <div className="rf-sidebar-root print:hidden">
            {/* Mobile menu button */}
            {!mobileOpen && (
                <div className="lg:hidden fixed top-3 left-3 z-[99998]">
                    <button
                        type="button"
                        onClick={() => setMobileOpen(true)}
                        aria-label="Open menu"
                        className="sidebar-button rf-nav-press w-10 h-10 rounded-xl bg-[#15171D] text-[#F2572B] flex items-center justify-center shadow-lg cursor-pointer"
                    >
                        <Menu size={20} />
                    </button>
                </div>
            )}

            {/* Mobile backdrop */}
            <div
                onClick={() => setMobileOpen(false)}
                aria-hidden="true"
                className={`rf-nav-backdrop lg:hidden fixed inset-0 z-[99998] bg-black/50 backdrop-blur-[1px] ${
                    mobileOpen ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
            />

            {/* Icon rail */}
            <aside
                ref={asideRef}
                aria-label="Main navigation"
                className={`rf-sidebar rf-nav fixed top-0 left-0 h-full w-[var(--sidebar-rail-width,5rem)] z-[99999] flex flex-col items-center overflow-hidden bg-[#0E0E10] text-white border-r border-white/[0.06] shadow-2xl ${
                    mobileOpen ? "translate-x-0" : "-translate-x-full"
                } lg:translate-x-0`}
            >
                {/* Logo */}
                <div className="shrink-0 pt-5 pb-6 flex justify-center">
                    <Link
                        to="/"
                        aria-label="RootFin Home"
                        className="rf-rail-focus rf-nav-logo flex items-center justify-center w-11 h-11 rounded-full bg-[#F2572B] text-black text-[19px] font-extrabold leading-none select-none shadow-[0_0_26px_rgba(242,87,43,0.5)]"
                    >
                        R
                    </Link>
                </div>

                {/* Menu */}
                <nav
                    onScroll={handleNavScroll}
                    className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                    <ul className="flex flex-col items-center gap-1.5 py-1.5">
                        {menuItems.map((item) => {
                            const { key, label, Icon } = item;
                            const active = isItemActive(item);

                            if (!item.links) {
                                return (
                                    <li key={key}>
                                        <Link
                                            ref={(el) => { itemRefs.current[key] = el; }}
                                            to={item.to}
                                            aria-label={label}
                                            aria-current={active ? "page" : undefined}
                                            onMouseEnter={(e) => showTip(key, label, e.currentTarget)}
                                            onMouseLeave={hideTip}
                                            onFocus={(e) => showTip(key, label, e.currentTarget)}
                                            onBlur={hideTip}
                                            className={railItemClass(active ? "active" : "idle")}
                                        >
                                            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                                        </Link>
                                    </li>
                                );
                            }

                            const expanded = flyout.open && flyout.key === key;
                            return (
                                <li key={key}>
                                    <button
                                        ref={(el) => { itemRefs.current[key] = el; }}
                                        type="button"
                                        aria-label={label}
                                        aria-haspopup="true"
                                        aria-expanded={expanded}
                                        aria-controls={FLYOUT_ID}
                                        onMouseEnter={() => handleGroupEnter(key)}
                                        onMouseLeave={scheduleClose}
                                        onClick={(e) => handleGroupClick(e, key)}
                                        onKeyDown={(e) => handleGroupKeyDown(e, key)}
                                        className={`sidebar-button ${railItemClass(active ? "active" : expanded ? "expanded" : "idle")}`}
                                    >
                                        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </nav>

                {/* User */}
                <div className="shrink-0 pt-3 pb-4 flex justify-center">
                    <button
                        ref={accountBtnRef}
                        type="button"
                        aria-label={`Account: ${userDisplayName}`}
                        aria-haspopup="dialog"
                        aria-expanded={account.open}
                        aria-controls={ACCOUNT_ID}
                        onMouseEnter={(e) => { if (!account.open) showTip("account", userDisplayName, e.currentTarget, userEmailDisplay); }}
                        onMouseLeave={hideTip}
                        onFocus={(e) => { if (!account.open) showTip("account", userDisplayName, e.currentTarget, userEmailDisplay); }}
                        onBlur={(e) => { hideTip(); handleAccountBlur(e); }}
                        onClick={(e) => (account.open ? closeAccount() : openAccount(e.detail === 0))}
                        className={`sidebar-button rf-rail-focus flex items-center justify-center w-14 h-14 rounded-full cursor-pointer transition-[background-color,scale] duration-200 ease-out motion-reduce:transition-none active:scale-94 ${
                            account.open ? "bg-[#232429]" : "bg-[#1c1d21] hover:bg-[#232429]"
                        }`}
                    >
                        <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#F2572B] to-[#D9431A] flex items-center justify-center">
                            <span className="text-black font-bold text-[14px] leading-none">{userInitial}</span>
                        </span>
                    </button>
                </div>
            </aside>

            {/* Label for single links and the avatar */}
            {tip && createPortal(
                <div
                    className="fixed z-[100001] -translate-y-1/2 pointer-events-none print:hidden"
                    style={{ top: tip.top, left: tip.left }}
                >
                    <div
                        key={tip.key}
                        role="tooltip"
                        className="rounded-[12px] border border-white/[0.07] bg-[#141518]/95 backdrop-blur-xl px-3 py-2 text-[12px] font-medium text-white whitespace-nowrap shadow-[0_12px_32px_rgba(0,0,0,0.45)] motion-safe:animate-[rf-rail-tip-in_160ms_cubic-bezier(0.16,1,0.3,1)_both]"
                    >
                        {tip.label}
                        {tip.sub && <div className="mt-0.5 text-[11px] font-normal text-zinc-400">{tip.sub}</div>}
                    </div>
                </div>,
                document.body
            )}

            {/* Sub-menu panel (portal, so the scrolling rail can't clip it) */}
            {createPortal(
                <div
                    ref={panelRef}
                    id={FLYOUT_ID}
                    role="group"
                    aria-label={panelGroup ? panelGroup.label : undefined}
                    inert={!flyout.open}
                    onMouseEnter={cancelClose}
                    onMouseLeave={scheduleClose}
                    onKeyDown={handlePanelKeyDown}
                    onBlur={handlePanelBlur}
                    style={{ top: flyout.top, left: flyout.left }}
                    className={`fixed z-[100000] w-[248px] max-h-[calc(100vh-24px)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden p-1.5 origin-top-left print:hidden motion-reduce:transition-none ${panelSurface} ${
                        flyout.follow ? "transition-[opacity,translate,scale,top]" : "transition-[opacity,translate,scale]"
                    } ${panelMotion(flyout.open)}`}
                >
                    {panelGroup && (
                        <>
                            <div className="flex items-center gap-3 h-[46px] px-2.5">
                                <span className="flex items-center justify-center w-7 h-7 shrink-0 rounded-[8px] bg-[#F2572B]/15">
                                    <PanelIcon size={15} strokeWidth={1.75} className="text-[#F6825F]" aria-hidden="true" />
                                </span>
                                <span className="flex-1 min-w-0 truncate text-[13px] font-semibold text-white">{panelGroup.label}</span>
                                <span className="text-[11px] text-zinc-500 tabular-nums" aria-hidden="true">{panelGroup.links.length}</span>
                            </div>
                            <div className="mx-2.5 h-px bg-linear-to-r from-white/[0.08] to-transparent" aria-hidden="true" />

                            <ul className="flex flex-col gap-0.5 pt-1.5">
                                {panelGroup.links.map((link, index) => {
                                    const current = activePath === link.to;
                                    const RowIcon = link.Icon;
                                    return (
                                        <li
                                            key={`${flyout.openId}:${link.to}`}
                                            className="motion-safe:animate-[rf-rail-row-in_280ms_cubic-bezier(0.16,1,0.3,1)_both]"
                                            style={{ animationDelay: `${Math.min(index, 8) * 18}ms` }}
                                        >
                                            <Link
                                                to={link.to}
                                                data-rail-row=""
                                                aria-current={current ? "page" : undefined}
                                                className={`group/row flex items-center gap-3 h-9 px-2.5 rounded-[10px] text-[13px] focus-visible:outline-none transition-colors duration-150 motion-reduce:transition-none ${
                                                    current
                                                        ? "bg-[#F2572B]/[0.14] text-white font-medium"
                                                        : "text-zinc-300 hover:bg-white/5 hover:text-white focus-visible:bg-white/[0.06] focus-visible:text-white"
                                                }`}
                                            >
                                                <RowIcon
                                                    size={16}
                                                    strokeWidth={1.75}
                                                    aria-hidden="true"
                                                    className={`shrink-0 transition-colors duration-150 motion-reduce:transition-none ${
                                                        current
                                                            ? "text-[#F6825F]"
                                                            : "text-zinc-500 group-hover/row:text-zinc-200 group-focus-visible/row:text-zinc-200"
                                                    }`}
                                                />
                                                <span className="flex-1 min-w-0 truncate">{link.label}</span>
                                                {current ? (
                                                    <span
                                                        aria-hidden="true"
                                                        className="w-1.5 h-1.5 shrink-0 mr-1 rounded-full bg-[#F6825F] shadow-[0_0_8px_rgba(246,130,95,0.8)]"
                                                    />
                                                ) : (
                                                    <ChevronRight
                                                        size={14}
                                                        aria-hidden="true"
                                                        className="shrink-0 text-zinc-400 opacity-0 -translate-x-1 transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none group-hover/row:opacity-100 group-hover/row:translate-x-0 group-focus-visible/row:opacity-100 group-focus-visible/row:translate-x-0"
                                                    />
                                                )}
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </>
                    )}
                </div>,
                document.body
            )}

            {/* Account panel (keeps the existing role line and Logout) */}
            {createPortal(
                <div
                    ref={accountPanelRef}
                    id={ACCOUNT_ID}
                    role="dialog"
                    aria-label="Account"
                    inert={!account.open}
                    onBlur={handleAccountBlur}
                    style={{ bottom: account.bottom, left: account.left }}
                    className={`fixed z-[100000] w-[248px] p-3 origin-bottom-left print:hidden transition-[opacity,translate,scale] motion-reduce:transition-none ${panelSurface} ${panelMotion(account.open)}`}
                >
                    <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F2572B] to-[#D9431A] flex items-center justify-center shrink-0">
                            <span className="text-black font-bold text-base">{userInitial}</span>
                        </span>
                        <div className="flex flex-col min-w-0">
                            <span className="text-[13px] font-semibold text-white truncate">{userDisplayName}</span>
                            <span className="text-[11px] font-medium text-purple-400 truncate">{getUserRoleTitle()}</span>
                            <span className="text-[11px] text-zinc-500 truncate">{userEmailDisplay}</span>
                        </div>
                    </div>
                    <button
                        ref={logoutRef}
                        type="button"
                        onClick={handleLogout}
                        className="sidebar-button rf-rail-focus mt-3 w-full flex items-center justify-center gap-2 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
                    >
                        <LogOut size={14} aria-hidden="true" />
                        Logout
                    </button>
                </div>,
                document.body
            )}
        </div>
    );
};

export default Nav;
