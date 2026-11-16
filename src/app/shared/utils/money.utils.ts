const LOCALE = 'de-DE';
const DEFAULT_CURRENCY = 'EUR';

function normalizeCurrency(currency: string | null | undefined): string {
  const code = (currency ?? '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : DEFAULT_CURRENCY;
}

/** Symbol of an ISO 4217 code, for example "$" for USD. Orders without a currency are EUR. */
export function currencySymbol(currency: string | null | undefined): string {
  const code = normalizeCurrency(currency);
  const part = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: code })
    .formatToParts(0)
    .find(p => p.type === 'currency');
  return part?.value ?? code;
}

/** Amount with the currency symbol after it, for example "1.234,50 $". */
export function formatMoney(amount: number | null | undefined, currency?: string | null): string {
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: normalizeCurrency(currency) })
    .format(amount ?? 0);
}

/** Amount with the currency symbol in front, for example "$ 1.234,50". */
export function formatMoneySymbolFirst(amount: number | null | undefined, currency?: string | null): string {
  const digits = (amount ?? 0).toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currencySymbol(currency)} ${digits}`;
}
