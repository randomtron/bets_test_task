const { randomUUID } = require('node:crypto');
const { NestFactory } = require('@nestjs/core');
const { DataSource } = require('typeorm');
const { AppModule } = require('../dist/app.module');
const { Bet } = require('../dist/database/bet.entity');
const admin = require('../dist/database/data-source').default;

const database = 'leaderboard_test_' + randomUUID().replaceAll('-', '');
let app, runner, created, bets, url;

beforeAll(async () => {
  await admin.initialize();
  runner = admin.createQueryRunner();
  await runner.createDatabase(database);
  created = true;
  const original = process.env.POSTGRES_DB;
  try {
    process.env.POSTGRES_DB = database;
    app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  } finally {
    process.env.POSTGRES_DB = original;
  }
  const source = app.get(DataSource);
  await source.runMigrations();
  bets = source.getRepository(Bet);
  await app.listen(0, '127.0.0.1');
  url = (await app.getUrl()) + '/leaderboard';
});

afterAll(async () => {
  try {
    if (app) await app.close();
    if (created) await runner.dropDatabase(database);
  } finally {
    if (runner) await runner.release();
    if (admin.isInitialized) await admin.destroy();
  }
});

beforeEach(async () => {
  await bets.clear();
});

function bet(playerId, points, isCanceled = false) {
  return {
    betId: randomUUID(), playerId, points, isCanceled,
    currency: 'USD', stake: '0', winAmount: points, appliedRate: '1', settledAt: new Date(),
  };
}

async function leaderboard(playerId) {
  const response = await fetch(url, { headers: { 'X-Player-Id': playerId } });
  expect(response.status).toBe(200);
  return response.json();
}

test.each([undefined, '', '   '])('rejects missing or blank player ID (%p)', async playerId => {
  const headers = playerId === undefined ? {} : { 'X-Player-Id': playerId };
  expect((await fetch(url, { headers })).status).toBe(400);
});

test('returns an empty leaderboard before settlement', async () => {
  expect(await leaderboard('unknown')).toEqual({ top: [], player: null });
});

test('sums active points exactly and excludes unranked players', async () => {
  await bets.insert([
    bet('a', '9007199254740992'), bet('a', '1'), bet('a', '55', true),
    bet('b', '9'), bet('zero', '0'), bet('canceled', '20', true),
    { betId: 'early', isCanceled: true },
  ]);
  const top = [
    { playerId: 'a', points: '9007199254740993', position: 1 },
    { playerId: 'b', points: '9', position: 2 },
  ];
  expect(await leaderboard('b')).toEqual({ top, player: top[1] });
  for (const id of ['unknown', 'zero', 'canceled']) {
    expect(await leaderboard(id)).toEqual({ top, player: null });
  }
});

test('breaks ties by player ID and returns the global position beyond the cutoff', async () => {
  const entries = Array.from({ length: 101 }, (_, i) => ({
    playerId: String(i + 1).padStart(3, '0'), points: '10', position: i + 1,
  }));
  await bets.insert(entries.map(entry => bet(entry.playerId, entry.points)).reverse());
  const top = entries.slice(0, 100);
  expect(await leaderboard('100')).toEqual({ top, player: entries[99] });
  expect(await leaderboard('101')).toEqual({ top, player: entries[100] });
});
