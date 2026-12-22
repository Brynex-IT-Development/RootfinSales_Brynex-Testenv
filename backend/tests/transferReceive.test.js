import test from "node:test";
import assert from "node:assert/strict";
import { planTransferReceive, transferLineKey } from "../utils/transferReceive.js";

const items = [
  { _id: "a1", itemName: "Kurti Red M", quantity: 10 },
  { _id: "b2", itemName: "Saree Blue", quantity: 4 },
  { _id: "c3", itemName: "Dupatta", quantity: 1 },
];
const counts = (a, b, c) => [
  { lineId: "a1", receivedQuantity: a },
  { lineId: "b2", receivedQuantity: b },
  { lineId: "c3", receivedQuantity: c },
];

test("older screens that send no counts receive everything as sent", () => {
  const { lines, error } = planTransferReceive(items, undefined);
  assert.equal(error, undefined);
  assert.deepEqual(lines.map((l) => [l.sent, l.received, l.short]), [[10, 10, 0], [4, 4, 0], [1, 1, 0]]);
});

test("typed counts give received and short per line", () => {
  const { lines, error } = planTransferReceive(items, counts(8, 4, 0));
  assert.equal(error, undefined);
  assert.deepEqual(lines.map((l) => [l.sent, l.received, l.short]), [[10, 8, 2], [4, 4, 0], [1, 0, 1]]);
});

test("counts typed as text are accepted", () => {
  const { lines } = planTransferReceive(items, counts("10", "3", "1"));
  assert.deepEqual(lines.map((l) => l.received), [10, 3, 1]);
});

test("every line needs a count", () => {
  for (const blank of ["", "  ", null, undefined, "abc"]) {
    const res = planTransferReceive(items, counts(10, blank, 1));
    assert.equal(res.status, 400, String(blank));
    assert.match(res.error, /Saree Blue/);
  }
});

test("can't receive more than was sent, or a negative amount", () => {
  assert.match(planTransferReceive(items, counts(11, 4, 1)).error, /only 10 were sent/);
  assert.match(planTransferReceive(items, counts(8901234, 4, 1)).error, /only 10 were sent/); // stray barcode scan
  assert.match(planTransferReceive(items, counts(-1, 4, 1)).error, /negative/);
});

test("a changed order (lines added, removed or replaced) is refused", () => {
  assert.equal(planTransferReceive(items, counts(10, 4, 1).slice(0, 2)).status, 409);
  assert.equal(planTransferReceive(items, [...counts(10, 4, 1), { lineId: "d4", receivedQuantity: 1 }]).status, 409);
  assert.equal(planTransferReceive(items, [{ lineId: "a1", receivedQuantity: 1 }, { lineId: "b2", receivedQuantity: 1 }, { lineId: "zz", receivedQuantity: 1 }]).status, 409);
});

test("lines without an _id are matched by position", () => {
  const legacy = [{ itemName: "A", quantity: 2 }, { itemName: "B", quantity: 3 }];
  assert.equal(transferLineKey(legacy[1], 1), "#1");
  const { lines } = planTransferReceive(legacy, [{ index: 0, receivedQuantity: 2 }, { index: 1, receivedQuantity: 1 }]);
  assert.deepEqual(lines.map((l) => l.short), [0, 2]);
});

test("a count that isn't a list is refused", () => {
  assert.equal(planTransferReceive(items, { a1: 1 }).status, 400);
});
