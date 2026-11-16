import { currencySymbol, formatMoney, formatMoneySymbolFirst } from './money.utils';

describe('money utils', () => {
  describe('formatMoney', () => {
    it('formats a euro amount with the symbol after it', () => {
      expect(formatMoney(1234.5, 'EUR')).toBe('1.234,50 €');
    });

    it('uses the currency of the amount', () => {
      expect(formatMoney(1234.5, 'USD')).toBe('1.234,50 $');
      expect(formatMoney(1234.5, 'GBP')).toBe('1.234,50 £');
    });

    it('treats a missing or malformed currency as EUR', () => {
      expect(formatMoney(10)).toBe('10,00 €');
      expect(formatMoney(10, null)).toBe('10,00 €');
      expect(formatMoney(10, 'euro')).toBe('10,00 €');
    });

    it('accepts a lower-case code', () => {
      expect(formatMoney(10, 'usd')).toBe('10,00 $');
    });

    it('formats a missing amount as zero', () => {
      expect(formatMoney(null, 'USD')).toBe('0,00 $');
      expect(formatMoney(undefined)).toBe('0,00 €');
    });
  });

  describe('formatMoneySymbolFirst', () => {
    it('puts the symbol of the currency in front', () => {
      expect(formatMoneySymbolFirst(1234.5, 'EUR')).toBe('€ 1.234,50');
      expect(formatMoneySymbolFirst(1234.5, 'USD')).toBe('$ 1.234,50');
      expect(formatMoneySymbolFirst(1234.5, 'GBP')).toBe('£ 1.234,50');
    });

    it('falls back to EUR and zero', () => {
      expect(formatMoneySymbolFirst(undefined)).toBe('€ 0,00');
    });
  });

  describe('currencySymbol', () => {
    it('returns the code for a currency without a symbol in the locale', () => {
      expect(currencySymbol('CHF')).toBe('CHF');
    });
  });
});
