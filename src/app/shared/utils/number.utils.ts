/**
 * Coerces a numeric text field: keeps the raw value when it is a valid non-negative
 * number, otherwise returns '0'. The raw text is kept so a decimal can be typed.
 */
export function clampNonNegative(value: string): string {
  if (value === '') return '';
  const parsed = parseFloat(value);
  return isNaN(parsed) || parsed < 0 ? '0' : value;
}

/**
 * Coerces the text of an input and writes the result back to the element. A binding
 * does not refresh the element when the coerced value equals the one already stored,
 * so without the write the field would keep showing the rejected text.
 */
export function coerceInputValue(input: HTMLInputElement, coerce: (value: string) => string): string {
  const coerced = coerce(input.value);
  if (input.value !== coerced) {
    input.value = coerced;
  }
  return coerced;
}
