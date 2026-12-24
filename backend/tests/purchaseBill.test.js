import test from "node:test";
import assert from "node:assert/strict";
import Bill from "../model/Bill.js";
import { getDefaultPermissionsForRole } from "../controllers/PermissionController.js";

test("Bill schema supports stickerQuantity independent of item quantity and allows draft bills without vendorName", () => {
  const draftBill = new Bill({
    billNumber: "BILL-1001",
    billDate: new Date("2026-12-23"),
    userId: "store@example.com",
    locCode: "00094",
    status: "draft",
    items: [
      {
        itemName: "Packet Earrings",
        quantity: 10,
        stickerQuantity: 1,
        rate: 50,
        sellingPrice: 80,
        mrp: 100,
      },
      {
        itemName: "Loose Ring",
        quantity: 5,
        stickerQuantity: 0,
        rate: 100,
        sellingPrice: 150,
        mrp: 180,
      },
    ],
  });

  const draftError = draftBill.validateSync();
  assert.equal(draftError, undefined, "Draft bill should validate even before vendorName is chosen");
  assert.equal(draftBill.items[0].quantity, 10);
  assert.equal(draftBill.items[0].stickerQuantity, 1);
  assert.equal(draftBill.items[1].stickerQuantity, 0);

  const completedWithoutVendor = new Bill({
    billNumber: "BILL-1002",
    billDate: new Date("2026-12-23"),
    userId: "store@example.com",
    status: "completed",
    items: [{ itemName: "Packet Earrings", quantity: 10, stickerQuantity: 1 }],
  });

  const completedError = completedWithoutVendor.validateSync();
  assert.ok(completedError?.errors?.vendorName, "Completed bill must still require vendorName");
});

test("Default permissions enable Purchase module for both Store-level and Admin-level roles", () => {
  for (const role of ["super_admin", "admin", "warehouse_admin", "store_admin", "store_manager", "store_user", "normal_user"]) {
    const perms = getDefaultPermissionsForRole(role);
    assert.equal(perms.purchase?.enabled, true, `${role} should have purchase module enabled`);
    assert.ok(perms.purchase.subpages.includes("/purchase/vendors"), `${role} missing vendors`);
    assert.ok(perms.purchase.subpages.includes("/purchase/orders"), `${role} missing orders`);
    assert.ok(perms.purchase.subpages.includes("/purchase/bills"), `${role} missing bills`);
    assert.ok(perms.purchase.subpages.includes("/purchase/vendor-credits"), `${role} missing purchase return`);
  }
});
