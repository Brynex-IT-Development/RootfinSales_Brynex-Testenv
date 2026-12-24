import { useState, useEffect } from "react";
import baseUrl from "../api/api";
import { normalizeRole, isSuperAdmin } from "./roleUtils";

export const ALL_MODULE_DEFINITIONS = [
    {
        key: "dashboard",
        label: "Dashboard",
        isStandalone: true,
        path: "/",
        subpages: [
            { path: "/", label: "Dashboard" }
        ]
    },
    {
        key: "daybook",
        label: "Day Book",
        isStandalone: true,
        path: "/daybook",
        subpages: [
            { path: "/daybook", label: "Day Book" }
        ]
    },
    {
        key: "financial_summary",
        label: "Financial Summary",
        isStandalone: true,
        path: "/datewisedaybook",
        subpages: [
            { path: "/datewisedaybook", label: "Financial Summary" }
        ]
    },
    {
        key: "sales",
        label: "Sales",
        isStandalone: false,
        subpages: [
            { path: "/sales/invoices", label: "Invoices" },
            { path: "/sales/returns", label: "Invoice Return" }
        ]
    },
    {
        key: "offers",
        label: "Offers",
        isStandalone: false,
        subpages: [
            { path: "/offers/loyalty-points", label: "Loyalty Points" },
            { path: "/offers/gift-cards", label: "Gift Cards" },
            { path: "/offers/vouchers", label: "Vouchers" }
        ]
    },
    {
        key: "inventory",
        label: "Inventory",
        isStandalone: false,
        subpages: [
            { path: "/shoe-sales/items", label: "Items" },
            { path: "/shoe-sales/item-groups", label: "Item Groups" },
            { path: "/inventory/adjustments", label: "Inventory Adjustments" },
            { path: "/inventory/transfer-orders", label: "Transfer Orders" },
            { path: "/inventory/store-orders", label: "Store Orders" },
            { path: "/inventory/reorder-alerts", label: "Reorder Alerts" },
            { path: "/shoe-sales/inactive", label: "Inactive Items" }
        ]
    },
    {
        key: "purchase",
        label: "Purchase",
        isStandalone: false,
        subpages: [
            { path: "/purchase/orders", label: "Purchase Orders" },
            { path: "/purchase/receives", label: "Purchase Receives" },
            { path: "/purchase/bills", label: "Bills" },
            { path: "/purchase/vendor-credits", label: "Purchase Return" },
            { path: "/purchase/vendors", label: "Vendors" }
        ]
    },
    {
        key: "reports",
        label: "Reports",
        isStandalone: false,
        subpages: [
            { path: "/reports/sales-by-invoice", label: "Sales by Invoice" },
            { path: "/reports/sales", label: "Sales Report" },
            { path: "/reports/sales-by-group", label: "Sales by Group" },
            { path: "/reports/inventory", label: "Inventory Report" },
            { path: "/reports/aging", label: "Aging Report" },
            { path: "/reports/income-expense", label: "Income & Expense" }
        ]
    },
    {
        key: "income",
        label: "Income",
        isStandalone: true,
        path: "/income",
        subpages: [
            { path: "/income", label: "Income" }
        ]
    },
    {
        key: "record_expense",
        label: "Record Expense",
        isStandalone: true,
        path: "/record-expense",
        subpages: [
            { path: "/record-expense", label: "Record Expense" }
        ]
    },
    {
        key: "expenses",
        label: "Expenses",
        isStandalone: true,
        path: "/expenses",
        subpages: [
            { path: "/expenses", label: "Expenses" }
        ]
    },
    {
        key: "late_closures",
        label: "Late Closures",
        isStandalone: true,
        path: "/pending-closures",
        subpages: [
            { path: "/pending-closures", label: "Late Closures" }
        ]
    },
    {
        key: "close_report",
        label: "Close Report",
        isStandalone: true,
        path: "/CloseReport",
        subpages: [
            { path: "/CloseReport", label: "Close Report" }
        ]
    },
    {
        key: "admin_close",
        label: "Admin Close",
        isStandalone: true,
        path: "/AdminClose",
        subpages: [
            { path: "/AdminClose", label: "Admin Close" }
        ]
    },
    {
        key: "manage_users",
        label: "Manage Users",
        isStandalone: false,
        subpages: [
            { path: "/manage-users/add-user", label: "Add New User" },
            { path: "/manage-users/existing-users", label: "Existing Users" },
            { path: "/manage-users/reset-password", label: "Reset Password" },
            { path: "/manage-users/permissions", label: "Permissions (Super Admin Only)" }
        ]
    }
];

export const getDefaultPermissionsForRole = (role) => {
    const normalized = normalizeRole(role);

    const fullModule = (key, excludePaths = []) => {
        const mod = ALL_MODULE_DEFINITIONS.find(m => m.key === key);
        if (!mod) return { enabled: true, subpages: [] };
        return {
            enabled: true,
            subpages: mod.subpages.map(s => s.path).filter(p => !excludePaths.includes(p))
        };
    };

    const standaloneEnabled = (path) => ({ enabled: true, subpages: [path] });
    const standaloneDisabled = (path) => ({ enabled: false, subpages: [path] });
    const disabledModule = () => ({ enabled: false, subpages: [] });

    switch (normalized) {
        case "super_admin":
            return {
                dashboard: standaloneEnabled("/"),
                daybook: standaloneEnabled("/daybook"),
                financial_summary: standaloneEnabled("/datewisedaybook"),
                sales: fullModule("sales"),
                offers: fullModule("offers"),
                inventory: fullModule("inventory"),
                purchase: fullModule("purchase"),
                reports: fullModule("reports"),
                income: standaloneEnabled("/income"),
                record_expense: standaloneEnabled("/record-expense"),
                expenses: standaloneEnabled("/expenses"),
                late_closures: standaloneEnabled("/pending-closures"),
                close_report: standaloneEnabled("/CloseReport"),
                admin_close: standaloneEnabled("/AdminClose"),
                manage_users: fullModule("manage_users"),
                manageUsers: fullModule("manage_users")
            };

        case "warehouse_admin":
        case "admin":
            return {
                dashboard: standaloneEnabled("/"),
                daybook: standaloneEnabled("/daybook"),
                financial_summary: standaloneEnabled("/datewisedaybook"),
                sales: fullModule("sales"),
                offers: fullModule("offers"),
                inventory: fullModule("inventory"),
                purchase: fullModule("purchase"),
                reports: fullModule("reports"),
                income: standaloneEnabled("/income"),
                record_expense: standaloneEnabled("/record-expense"),
                expenses: standaloneEnabled("/expenses"),
                late_closures: standaloneEnabled("/pending-closures"),
                close_report: standaloneEnabled("/CloseReport"),
                admin_close: standaloneEnabled("/AdminClose"),
                manage_users: fullModule("manage_users", ["/manage-users/permissions"]),
                manageUsers: fullModule("manage_users", ["/manage-users/permissions"])
            };

        case "financial_admin":
            return {
                dashboard: standaloneEnabled("/"),
                daybook: standaloneEnabled("/daybook"),
                financial_summary: standaloneEnabled("/datewisedaybook"),
                sales: disabledModule(),
                offers: disabledModule(),
                inventory: disabledModule(),
                purchase: disabledModule(),
                reports: fullModule("reports"),
                income: standaloneEnabled("/income"),
                record_expense: standaloneEnabled("/record-expense"),
                expenses: standaloneEnabled("/expenses"),
                late_closures: standaloneEnabled("/pending-closures"),
                close_report: standaloneEnabled("/CloseReport"),
                admin_close: standaloneEnabled("/AdminClose"),
                manage_users: disabledModule(),
                manageUsers: disabledModule()
            };

        case "cluster_admin":
            return {
                dashboard: standaloneEnabled("/"),
                daybook: standaloneDisabled("/daybook"),
                financial_summary: standaloneEnabled("/datewisedaybook"),
                sales: disabledModule(),
                offers: disabledModule(),
                inventory: disabledModule(),
                purchase: disabledModule(),
                reports: fullModule("reports"),
                income: standaloneDisabled("/income"),
                record_expense: standaloneDisabled("/record-expense"),
                expenses: standaloneDisabled("/expenses"),
                late_closures: standaloneDisabled("/pending-closures"),
                close_report: standaloneDisabled("/CloseReport"),
                admin_close: standaloneDisabled("/AdminClose"),
                manage_users: disabledModule(),
                manageUsers: disabledModule()
            };

        case "store_admin":
            return {
                dashboard: standaloneEnabled("/"),
                daybook: standaloneEnabled("/daybook"),
                financial_summary: standaloneDisabled("/datewisedaybook"),
                sales: fullModule("sales"),
                offers: fullModule("offers"),
                inventory: {
                    enabled: true,
                    subpages: [
                        "/shoe-sales/items",
                        "/shoe-sales/item-groups",
                        "/inventory/transfer-orders",
                        "/inventory/store-orders"
                    ]
                },
                purchase: fullModule("purchase"),
                reports: {
                    enabled: true,
                    subpages: [
                        "/reports/income-expense"
                    ]
                },
                income: standaloneEnabled("/income"),
                record_expense: standaloneDisabled("/record-expense"),
                expenses: standaloneEnabled("/expenses"),
                late_closures: standaloneDisabled("/pending-closures"),
                close_report: standaloneDisabled("/CloseReport"),
                admin_close: standaloneDisabled("/AdminClose"),
                manage_users: disabledModule(),
                manageUsers: disabledModule()
            };

        case "normal_user":
        default:
            return {
                dashboard: standaloneEnabled("/"),
                daybook: standaloneEnabled("/daybook"),
                financial_summary: standaloneDisabled("/datewisedaybook"),
                sales: {
                    enabled: true,
                    subpages: ["/sales/invoices"]
                },
                offers: fullModule("offers"),
                inventory: {
                    enabled: true,
                    subpages: [
                        "/shoe-sales/items",
                        "/shoe-sales/item-groups"
                    ]
                },
                purchase: fullModule("purchase"),
                reports: disabledModule(),
                income: standaloneEnabled("/income"),
                record_expense: standaloneDisabled("/record-expense"),
                expenses: standaloneEnabled("/expenses"),
                late_closures: standaloneDisabled("/pending-closures"),
                close_report: standaloneDisabled("/CloseReport"),
                admin_close: standaloneDisabled("/AdminClose"),
                manage_users: disabledModule(),
                manageUsers: disabledModule()
            };
    }
};

const CACHE_KEY = "rootfin_role_permissions";

// The Dashboard ("/") is the home page every role lands on after login and it can
// never be blocked, so it is always granted regardless of saved role permissions.
export const ALWAYS_ON_MODULES = ["dashboard"];

// Only the Super Admin always has every page (so the Permissions page can never be locked
// away). Every other role — Admin and Warehouse Admin included — gets exactly the pages
// ticked for it on the Permissions page.
export const FULL_ACCESS_ROLES = ["super_admin"];

// Role used for permission lookups: the role, or the legacy `power` field for older
// accounts that only have that (e.g. power "admin" with no role).
const permissionRoleOf = (user) => normalizeRole(user?.role || user?.power);

// Permissions saved before the Day Book moved from "/" to "/daybook" store the
// Day Book page as "/" (the Dashboard's path). Read them as "/daybook".
const normalizeRolePermissions = (perms) => {
    if (!perms || typeof perms !== "object") return perms;
    const daybook = perms.daybook;
    if (!daybook || !Array.isArray(daybook.subpages) || !daybook.subpages.includes("/")) return perms;
    return {
        ...perms,
        daybook: {
            ...daybook,
            subpages: [...new Set(daybook.subpages.map((p) => (p === "/" ? "/daybook" : p)))]
        }
    };
};

const normalizeAllPermissions = (all) => {
    if (!all || typeof all !== "object") return all;
    return Object.fromEntries(Object.entries(all).map(([role, perms]) => [role, normalizeRolePermissions(perms)]));
};

export const getCachedPermissions = () => {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) return normalizeAllPermissions(JSON.parse(raw));
    } catch (e) {
        // ignore JSON parse error
    }
    return null;
};

// Nav and App both read permissions; share one request when they ask at the same time.
let inflightFetch = null;
export const fetchAllPermissions = () => {
    if (!inflightFetch) {
        inflightFetch = fetchAllPermissionsFromServer().finally(() => { inflightFetch = null; });
    }
    return inflightFetch;
};

const fetchAllPermissionsFromServer = async () => {
    const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
    try {
        const res = await fetch(`${API_URL}/api/permissions`);
        if (res.ok) {
            const data = await res.json();
            if (data.permissions) {
                const permissions = normalizeAllPermissions(data.permissions);
                localStorage.setItem(CACHE_KEY, JSON.stringify(permissions));
                window.dispatchEvent(new CustomEvent("rootfin-permissions-updated", { detail: permissions }));
                return permissions;
            }
        }
    } catch (err) {
        console.warn("Could not fetch permissions from server, using local defaults:", err.message);
    }
    return getCachedPermissions();
};

export const saveRolePermissions = async (role, permissions, updatedBy = "super_admin") => {
    const API_URL = baseUrl?.baseUrl?.replace(/\/$/, "") || "http://localhost:7000";
    const normalized = normalizeRole(role);

    try {
        const res = await fetch(`${API_URL}/api/permissions/${normalized}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ permissions, updatedBy })
        });

        // Update local cache regardless
        const currentCache = getCachedPermissions() || {};
        currentCache[normalized] = permissions;
        localStorage.setItem(CACHE_KEY, JSON.stringify(currentCache));
        window.dispatchEvent(new CustomEvent("rootfin-permissions-updated", { detail: currentCache }));

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.message || "Failed to update permissions on server");
        }

        return true;
    } catch (err) {
        console.error("saveRolePermissions error:", err);
        throw err;
    }
};

export const hasModuleAccess = (user, moduleKey) => {
    if (!user) return false;
    if (isSuperAdmin(user)) return true;
    if (ALWAYS_ON_MODULES.includes(moduleKey)) return true;

    const role = permissionRoleOf(user);
    const cached = getCachedPermissions();
    const rolePerms = cached?.[role] || getDefaultPermissionsForRole(role);

    // Support alias keys
    const normalizedKey = moduleKey === "manageUsers" ? "manage_users" : moduleKey;

    // Check direct module permission
    if (rolePerms?.[normalizedKey] !== undefined) {
        return Boolean(rolePerms[normalizedKey]?.enabled);
    }
    if (rolePerms?.[moduleKey] !== undefined) {
        return Boolean(rolePerms[moduleKey]?.enabled);
    }

    // Backwards compatibility for financial_summary from legacy daybook
    if (normalizedKey === "financial_summary") {
        const daybook = rolePerms?.daybook;
        if (daybook?.enabled && Array.isArray(daybook.subpages)) {
            return daybook.subpages.includes("/datewisedaybook");
        }
    }

    // Backwards compatibility for standalone finance keys from legacy finance
    const standaloneFinanceKeys = ["income", "record_expense", "expenses", "late_closures", "close_report", "admin_close"];
    if (standaloneFinanceKeys.includes(normalizedKey)) {
        const finance = rolePerms?.finance;
        if (finance?.enabled) {
            const pathMap = {
                income: "/income",
                record_expense: "/record-expense",
                expenses: "/expenses",
                late_closures: "/pending-closures",
                close_report: "/CloseReport",
                admin_close: "/AdminClose"
            };
            const p = pathMap[normalizedKey];
            if (p && Array.isArray(finance.subpages) && finance.subpages.includes(p)) return true;
        }
    }

    return false;
};

// Routes that open the same page as a Permissions-page entry under another address.
// They follow that entry's tick, so an unticked page can't be reached through them.
const PERMISSION_PATH_ALIASES = {
    "/record-expenses": "/record-expense",
    "/direct-expenses": "/record-expense",
    "/indirect-expenses": "/record-expense",
    "/shoe-sales/inactive-items": "/shoe-sales/inactive",
    "/manage-users/edit-user": "/manage-users/existing-users",
    "/purchase/payments": "/purchase/bills"
};

const resolvePermissionPath = (path) => {
    for (const [alias, target] of Object.entries(PERMISSION_PATH_ALIASES)) {
        if (path === alias || path.startsWith(alias + "/")) return target;
    }
    return path;
};

export const hasSubpageAccess = (user, rawPath) => {
    if (!user) return false;
    const path = resolvePermissionPath(rawPath || "/");

    // Special rule: Permissions page can ONLY be accessed by super admin
    if (path === "/manage-users/permissions") {
        return isSuperAdmin(user);
    }

    if (isSuperAdmin(user)) return true;
    if (path === "/") return true; // Dashboard (always on)

    const role = permissionRoleOf(user);
    const cached = getCachedPermissions();
    const rolePerms = cached?.[role] || getDefaultPermissionsForRole(role);

    // Find which module contains this path
    for (const modDef of ALL_MODULE_DEFINITIONS) {
        const sub = modDef.subpages.find(s => s.path === path || path.startsWith(s.path + "/"));
        if (sub) {
            const modPerm = rolePerms?.[modDef.key] || (modDef.key === "manage_users" ? rolePerms?.manageUsers : undefined);
            if (!modPerm || !modPerm.enabled) return false;
            if (Array.isArray(modPerm.subpages)) {
                return modPerm.subpages.includes(sub.path);
            }
            return true;
        }
    }

    // Fallback: check legacy daybook module
    if (path === "/datewisedaybook" && rolePerms?.daybook?.enabled && rolePerms?.daybook?.subpages?.includes("/datewisedaybook")) {
        return true;
    }

    // Fallback: check legacy finance module
    const legacyFinance = rolePerms?.finance;
    if (legacyFinance?.enabled && Array.isArray(legacyFinance.subpages)) {
        if (legacyFinance.subpages.includes(path)) return true;
    }

    // Default allow for paths not governed by modules
    return true;
};

export const usePermissions = (user) => {
    const [permissions, setPermissions] = useState(() => getCachedPermissions() || {});
    // False only on a browser that has never loaded the permissions, until the first
    // server answer (or failure) — so routes aren't blocked by the built-in defaults.
    const [loaded, setLoaded] = useState(() => getCachedPermissions() !== null);

    useEffect(() => {
        let alive = true;
        // Re-read the permissions from the server when the menu mounts, whenever the tab
        // comes back into focus, and every minute — so pages unticked on the Permissions
        // page disappear from an open session too, not only after a full reload.
        const refresh = () => fetchAllPermissions().then(data => {
            if (!alive) return;
            if (data) setPermissions(data);
            setLoaded(true);
        });
        refresh();

        const handleUpdate = (e) => {
            if (e.detail) {
                setPermissions(e.detail);
            }
        };
        const handleVisible = () => {
            if (document.visibilityState === "visible") refresh();
        };
        const timer = window.setInterval(refresh, 60000);

        window.addEventListener("rootfin-permissions-updated", handleUpdate);
        window.addEventListener("focus", refresh);
        document.addEventListener("visibilitychange", handleVisible);
        return () => {
            alive = false;
            window.clearInterval(timer);
            window.removeEventListener("rootfin-permissions-updated", handleUpdate);
            window.removeEventListener("focus", refresh);
            document.removeEventListener("visibilitychange", handleVisible);
        };
    }, []);

    const role = permissionRoleOf(user);
    const activeRolePerms = permissions[role] || getDefaultPermissionsForRole(role);

    return {
        loaded,
        allPermissions: permissions,
        rolePermissions: activeRolePerms,
        hasModule: (modKey) => hasModuleAccess(user, modKey),
        hasSubpage: (path) => hasSubpageAccess(user, path),
        isSuperAdminUser: isSuperAdmin(user)
    };
};
