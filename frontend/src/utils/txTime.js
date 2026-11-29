// Time a transaction was actually entered, shown in Indian time.
//
// `date` on a transaction is the business date and is stored as midnight UTC
// (which reads as 5:30 AM in India), so it can't be used for the time.
// `createdAt` is set by the database when the entry is saved, so it's preferred.
// `date` is only used when it carries a real (non-midnight) time.
export const getTxTime = (tx) => {
  if (!tx) return "";
  const candidates = [tx.createdAt, tx.date];
  for (const c of candidates) {
    if (!c) continue;
    const d = new Date(c);
    if (isNaN(d.getTime())) continue;
    const isMidnightUtc =
      d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
    if (c === tx.date && isMidnightUtc) continue;
    return d
      .toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" })
      .toLowerCase();
  }
  return "";
};
