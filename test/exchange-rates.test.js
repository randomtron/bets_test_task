const { ExchangeRates } = require('../dist/exchange-rates');

test('loads exact configured rates, defaults USD to one and identifies unknown currencies', () => {
  const rates = new ExchangeRates({ EUR: '1.0000000000000000123' });
  expect(new ExchangeRates().rateFor('USD')).toBe('1');
  expect(rates.rateFor('EUR')).toBe('1.0000000000000000123');
  expect(() => rates.rateFor('GBP')).toThrow('Unknown currency: GBP');
});

test.each([{ USD: '2' }, { EUR: 1.1 }, { EUR: '0.00' }, { EUR: '-1' }])(
  'rejects invalid exchange-rate configuration %s', (config) => {
    expect(() => new ExchangeRates(config)).toThrow();
  },
);

test('compares rates exactly across leading zeros and long fractions', () => {
  expect(new ExchangeRates({ USD: '001.000' }).rateFor('USD')).toBe('001.000');
  expect(() => new ExchangeRates({ USD: '1.00000000000000000001' })).toThrow('USD');
});
