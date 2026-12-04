export const MAX_SQL_INT = 2_147_483_647;
export const ITEM_CONDITIONS = new Set(['good', 'damaged', 'maintenance']);

// Shared by HTTP writes and the migration preflight. Preserve display case.
export function normalizeText(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';
}

export function isValidItem(item) {
  return item !== null && typeof item === 'object' && !Array.isArray(item) &&
    typeof item.name === 'string' && !!item.name && [...item.name].length <= 100 &&
    typeof item.category === 'string' && !!item.category && [...item.category].length <= 50 &&
    Number.isInteger(item.quantity) && item.quantity >= 0 && item.quantity <= MAX_SQL_INT &&
    ITEM_CONDITIONS.has(item.item_condition);
}
