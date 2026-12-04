const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { promisify } = require('node:util');

const betId = randomUUID();
const playerId = randomUUID();
const url = new URL('/leaderboard', 'http://127.0.0.1:' + process.env.PORT);

async function publish(key, data) {
  await promisify(execFile)(process.execPath, ['dist/producer.js', key, JSON.stringify(data)]);
}

async function waitForPlayer(matches) {
  let board;
  for (let attempt = 0; attempt < 50; attempt++) {
    const response = await fetch(url, { headers: { 'X-Player-Id': playerId }, signal: AbortSignal.timeout(2000) });
    expect(response.status).toBe(200);
    board = await response.json();
    if (matches(board.player)) return board;
    await delay(100);
  }
  throw new Error('Timed out waiting for leaderboard update. Last player: ' + JSON.stringify(board.player));
}

test('a published settlement appears in the leaderboard and rollback removes it', async () => {
  await publish('bet.settled', {
    betId, playerId, currency: 'USD', stake: '20', winAmount: '35', settledAt: new Date().toISOString(),
  });
  try {
    const { player, top } = await waitForPlayer(entry => entry?.points === '15');
    expect(player.playerId).toBe(playerId);
    expect(player.position).toBeGreaterThan(0);
    if (player.position <= 100) expect(top[player.position - 1]).toEqual(player);
    else expect(top.some(entry => entry.playerId === playerId)).toBe(false);
  } finally {
    await publish('bet.rollback', { betId });
  }
  const board = await waitForPlayer(entry => entry === null);
  expect(board.top.some(entry => entry.playerId === playerId)).toBe(false);
}, 30000);
