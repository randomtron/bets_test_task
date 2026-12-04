const { calculatePoints } = require('../dist/bets.service');

test.each([
  ['20', '35', '1', '15'], ['10', '0', '1', '0'], ['20', '20', '1', '0'],
  ['0', '0.60', '1', '0'], ['0', '0.60', '2', '1'],
  ['9007199254740993', '9007199254740993.999999999999999999', '1', '0'],
])('scores stake %s and payout %s at %s', (stake, payout, rate, expected) => {
  expect(calculatePoints(stake, payout, rate)).toBe(expected);
});
