import BigNumber from 'bignumber.js';
import { EXCHANGE_RATES } from './exchange-rates.config';
import { isDecimal } from './validation';

export class UnknownCurrencyError extends Error {}

export class ExchangeRates {
  private readonly rates = new Map<string, string>();

  constructor(rates: Readonly<Record<string, string>> = EXCHANGE_RATES) {
    for (const [currency, rate] of Object.entries(rates)) {
      if (!currency.trim() || !isDecimal(rate)) {
        throw new Error('Expected a currency with a positive decimal-string rate');
      }
      const value = new BigNumber(rate);
      if (!value.isFinite() || !value.isGreaterThan(0)) {
        throw new Error('Exchange rates must be positive');
      }
      if (currency === 'USD' && !value.isEqualTo(1)) {
        throw new Error('USD exchange rate must equal 1');
      }
      this.rates.set(currency, rate);
    }
  }

  rateFor(currency: string): string {
    const rate = this.rates.get(currency);
    if (rate === undefined) throw new UnknownCurrencyError(`Unknown currency: ${currency}`);
    return rate;
  }
}
