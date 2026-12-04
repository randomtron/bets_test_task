const { parseSettlement, parseRollback } = require('../dist/bet-event');

const settled = {
  betId: 'b1', playerId: 'p1', currency: 'USD',
  stake: '9007199254740993.00000000001', winAmount: '0',
  settledAt: '2024-02-29T23:59:59.123456+07:00',
};

test('preserves exact settlement values and accepts a zero payout', () => {
  expect(parseSettlement(settled)).toEqual({ ...settled, routingKey: 'bet.settled' });
});

test('accepts a rollback carrying just the bet ID', () => {
  expect(parseRollback({ betId: 'b1' })).toEqual({ routingKey: 'bet.rollback', betId: 'b1' });
});

test.each([
  ['betId', undefined], ['playerId', ' '], ['currency', ''],
  ['stake', -1], ['stake', '1e3'], ['winAmount', '-0.1'], ['winAmount', 0],
  ['settledAt', '2024-02-29T00:00:00'], ['settledAt', '2023-02-29T12:00:00Z'],
])('rejects invalid %s (%p)', (field, value) => {
  expect(() => parseSettlement({ ...settled, [field]: value })).toThrow(field);
});

test.each([{}, null])('rejects invalid rollback %p', payload => {
  expect(() => parseRollback(payload)).toThrow();
});

test.each(['+1', '.5', '1.', ' 1', '-0'])('rejects unsupported amount syntax %s', (stake) => {
  expect(() => parseSettlement({ ...settled, stake })).toThrow('stake');
});

test.each(['0001-01-01T00:00Z', '2024-02-29T12:34-0530'])('preserves timestamp %s', (settledAt) => {
  expect(parseSettlement({ ...settled, settledAt }).settledAt).toBe(settledAt);
});
