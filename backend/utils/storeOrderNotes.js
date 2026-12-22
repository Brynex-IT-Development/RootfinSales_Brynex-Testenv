// A store order is the store's requirement typed as notes (older orders also carry items).

export const STORE_ORDER_NOTES_MAX = 2000;

/** Trims the typed requirement and checks its length. Returns { notes } or { error }. */
export const cleanStoreOrderNotes = (value) => {
  if (value === undefined || value === null) return { notes: "" };
  if (typeof value !== "string") return { error: "Requirement must be text." };
  const notes = value.replace(/\r\n/g, "\n").trim();
  if (notes.length > STORE_ORDER_NOTES_MAX) {
    return { error: `Requirement is too long (${notes.length} characters, max ${STORE_ORDER_NOTES_MAX}).` };
  }
  return { notes };
};

/** An order needs something to act on: the typed requirement, or (older orders) items. */
export const storeOrderHasContent = (notes, items) =>
  Boolean((notes || "").trim()) || (Array.isArray(items) && items.length > 0);
