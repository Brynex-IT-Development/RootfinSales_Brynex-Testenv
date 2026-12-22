// Works out what the receiving store actually got on a transfer order.
//
// The receiving store types the quantity it counted for each line. What arrived goes
// into its stock; anything short goes back to the sending store (its stock was taken
// when the order was dispatched). Each line's `quantity` then becomes the received
// quantity and `sentQuantity` keeps what was dispatched, so edits, deletes and reports
// that read `quantity` keep matching the stock that actually moved.

const EPSILON = 1e-9;

const toNumber = (value) => {
  if (value === null || value === undefined) return NaN;
  if (typeof value === "string" && value.trim() === "") return NaN;
  return Number(value);
};

const round3 = (n) => Math.round(n * 1000) / 1000;

/** Key that ties a typed count to its order line: the line's _id, or its position. */
export const transferLineKey = (item, index) => (item?._id ? String(item._id) : `#${index}`);

const countKey = (count) => {
  if (count?.lineId !== undefined && count?.lineId !== null && String(count.lineId) !== "") return String(count.lineId);
  if (Number.isInteger(count?.index)) return `#${count.index}`;
  return null;
};

/**
 * items:  the order's lines (each with quantity, itemName, optional _id).
 * counts: [{ lineId, index, receivedQuantity }] from the receive screen, or
 *         undefined/null when an older screen sent nothing (receive everything as sent).
 *
 * Returns { lines: [{ index, sent, received, short }] } or { error, status }.
 */
export const planTransferReceive = (items, counts) => {
  const list = Array.isArray(items) ? items : [];

  if (counts === undefined || counts === null) {
    return {
      lines: list.map((item, index) => {
        const sent = Math.max(0, Number(item?.quantity) || 0);
        return { index, sent, received: sent, short: 0 };
      }),
    };
  }

  if (!Array.isArray(counts)) {
    return { status: 400, error: "Received quantities are missing. Reload the page and try again." };
  }

  const typed = new Map();
  for (const count of counts) {
    const key = countKey(count);
    if (!key) return { status: 400, error: "Received quantities are missing. Reload the page and try again." };
    typed.set(key, count.receivedQuantity);
  }

  const lineKeys = list.map(transferLineKey);
  const orderChanged =
    typed.size !== list.length || lineKeys.some((key) => !typed.has(key));
  if (orderChanged) {
    return { status: 409, error: "This transfer order was changed after you opened it. Reload the page and count again." };
  }

  const lines = [];
  for (let index = 0; index < list.length; index += 1) {
    const item = list[index];
    const name = item?.itemName || item?.itemSku || `Line ${index + 1}`;
    const sent = Math.max(0, Number(item?.quantity) || 0);
    const received = toNumber(typed.get(lineKeys[index]));

    if (!Number.isFinite(received)) {
      return { status: 400, error: `Enter the quantity received for "${name}".` };
    }
    if (received < 0) {
      return { status: 400, error: `Received quantity for "${name}" can't be negative.` };
    }
    if (received > sent + EPSILON) {
      return { status: 400, error: `"${name}": received ${received} but only ${sent} were sent.` };
    }

    const r = round3(received);
    lines.push({ index, sent, received: r, short: round3(sent - r) });
  }

  return { lines };
};
