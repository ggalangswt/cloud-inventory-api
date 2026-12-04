export const normalizeText = value => value.trim().replace(/\s+/gu, ' ');
export function validateForm(fields) {
  const errors = {};
  const name = normalizeText(fields.name);
  const category = normalizeText(fields.category);
  if (!name || [...name].length > 100) errors.name = 'Enter a name of 1 to 100 characters.';
  if (!category || [...category].length > 50) errors.category = 'Enter a category of 1 to 50 characters.';
  // Check the raw form string first. Number('') and parseInt would accept invalid input.
  const quantity = Number(fields.quantity);
  if (!/^\d+$/u.test(fields.quantity) || !Number.isInteger(quantity) || quantity > 2147483647) {
    errors.quantity = 'Enter a whole number from 0 to 2,147,483,647.';
  }
  if (!['good', 'damaged', 'maintenance'].includes(fields.item_condition)) errors.item_condition = 'Choose a condition.';
  return { errors, item: { name, category, quantity, item_condition: fields.item_condition } };
}
