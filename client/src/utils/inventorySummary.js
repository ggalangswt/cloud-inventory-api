export function inventorySummary(rows) {
  const summary = { records: rows.length, total: 0n, good: 0n, damaged: 0n, maintenance: 0n };
  for (const row of rows) {
    summary.total += BigInt(row.quantity);
    summary[row.item_condition] += BigInt(row.quantity);
  }
  return summary;
}
export const formatNumber = value => new Intl.NumberFormat('en-US').format(value);
