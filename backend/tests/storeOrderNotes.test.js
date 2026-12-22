import test from "node:test";
import assert from "node:assert/strict";
import { cleanStoreOrderNotes, storeOrderHasContent, STORE_ORDER_NOTES_MAX } from "../utils/storeOrderNotes.js";

test("the typed requirement is trimmed and keeps its lines", () => {
  assert.deepEqual(cleanStoreOrderNotes("  Kurti M red - 10\r\nSaree silk - 5  \n"), { notes: "Kurti M red - 10\nSaree silk - 5" });
  assert.deepEqual(cleanStoreOrderNotes(undefined), { notes: "" });
  assert.deepEqual(cleanStoreOrderNotes(null), { notes: "" });
  assert.deepEqual(cleanStoreOrderNotes("   "), { notes: "" });
});

test("too long or non-text requirement is refused", () => {
  assert.match(cleanStoreOrderNotes("x".repeat(STORE_ORDER_NOTES_MAX + 1)).error, /too long/);
  assert.equal(cleanStoreOrderNotes("x".repeat(STORE_ORDER_NOTES_MAX)).notes.length, STORE_ORDER_NOTES_MAX);
  assert.match(cleanStoreOrderNotes({ a: 1 }).error, /text/);
});

test("an order needs a requirement or (older orders) items", () => {
  assert.equal(storeOrderHasContent("Need 10 kurtis", []), true);
  assert.equal(storeOrderHasContent("", [{ itemName: "Kurti", quantity: 2 }]), true);
  assert.equal(storeOrderHasContent("  ", []), false);
  assert.equal(storeOrderHasContent("", undefined), false);
});
