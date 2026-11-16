/**
 * Coerces a numeric text field: keeps the raw value when it is a valid non-negative
 * number, otherwise returns '0'. The raw text is kept so a decimal can be typed.
 */
export function clampNonNegative(value: string): string {
  if (value === '') return '';
  const parsed = parseFloat(value);
  return isNaN(parsed) || parsed < 0 ? '0' : value;
}
