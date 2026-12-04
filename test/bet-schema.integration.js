const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const { Bet } = require('../dist/database/bet.entity');
const admin = require('../dist/database/data-source').default;

const database = 'schema_test_' + randomUUID().replaceAll('-', '');
const isolated = new DataSource({ ...admin.options, database });
let created = false;
let runner;

beforeAll(async () => {
  await admin.initialize();
  runner = admin.createQueryRunner();
  await runner.createDatabase(database);
  created = true;
  await isolated.initialize();
});

afterAll(async () => {
  try {
    if (isolated.isInitialized) await isolated.destroy();
    if (created) await runner.dropDatabase(database);
  } finally {
    if (runner) await runner.release();
    if (admin.isInitialized) await admin.destroy();
  }
});

test('applies, reverts and reapplies the migration and enforces bet constraints', async () => {
  expect(await isolated.runMigrations()).toHaveLength(1);
  expect(await isolated.runMigrations()).toHaveLength(0);
  await isolated.undoLastMigration();
  expect(await isolated.showMigrations()).toBe(true);
  expect(await isolated.runMigrations()).toHaveLength(1);
  const schemaChanges = await isolated.driver.createSchemaBuilder().log();
  expect(schemaChanges.upQueries).toEqual([]);

  const bets = isolated.getRepository(Bet);
  const marker = { betId: 'early-rollback', isCanceled: true };
  await bets.insert(marker);
  await expect(bets.insert(marker)).rejects.toMatchObject({ code: '23505' });
  await expect(bets.insert({ betId: 'incomplete' })).rejects.toMatchObject({ code: '23514' });

  const settled = {
    betId: 'settled', playerId: 'player', currency: 'USD',
    stake: '9007199254740993.00000000000000001', winAmount: '2.3',
    settledAt: new Date(), appliedRate: '1.00000000000000001', points: '0',
  };
  await bets.insert(settled);
  expect(await bets.findOneByOrFail({ betId: settled.betId })).toMatchObject({
    ...settled, isCanceled: false,
  });
  await expect(bets.update(settled.betId, { points: '1.5' })).rejects.toMatchObject({ code: '23514' });
  await bets.update(settled.betId, { isCanceled: true });
  expect(await bets.findOneByOrFail({ betId: settled.betId })).toMatchObject({ ...settled, isCanceled: true });
});

test('serializes settlement and rollback deliveries for each bet', async () => {
  await isolated.runMigrations();
  const { BetsService, ConflictingSettlementError } = require('../dist/bets.service');
  const { ExchangeRates } = require('../dist/exchange-rates');
  const { BetsRepository } = require('../dist/database/bets.repository');
  const service = new BetsService(new BetsRepository(isolated), new ExchangeRates());
  const bets = isolated.getRepository(Bet);
  const event = {
    routingKey: 'bet.settled', betId: 'duplicate', playerId: 'p', currency: 'USD',
    stake: '20', winAmount: '35', settledAt: '2026-10-10T12:00:00.123456Z',
  };
  await Promise.all(Array.from({ length: 8 }, () => service.settleBet(event)));
  expect(await bets.findOneByOrFail({ betId: event.betId })).toMatchObject({ points: '15', isCanceled: false });
  await service.settleBet({ ...event, stake: '20.00', settledAt: '2026-10-10T19:00:00.123456+07:00' });
  await expect(service.settleBet({ ...event, settledAt: '2026-10-10T12:00:00.123457Z' }))
    .rejects.toBeInstanceOf(ConflictingSettlementError);
  await service.cancelBet(event.betId);
  await service.cancelBet(event.betId);
  await service.settleBet(event);
  expect(await bets.findOneByOrFail({ betId: event.betId })).toMatchObject({ points: '15', isCanceled: true });
  await expect(service.settleBet({ ...event, playerId: 'another' })).rejects.toBeInstanceOf(ConflictingSettlementError);

  await service.cancelBet('early');
  await service.settleBet({ ...event, betId: 'early' });
  expect(await bets.findOneByOrFail({ betId: 'early' })).toMatchObject({ points: null, isCanceled: true });
  await Promise.all([service.settleBet({ ...event, betId: 'race' }), service.cancelBet('race')]);
  expect(await bets.countBy({ betId: 'race', isCanceled: true })).toBe(1);
  expect(await bets.countBy({ playerId: 'p', isCanceled: false })).toBe(0);

  const conflicting = await Promise.allSettled(['20', '21'].map(stake =>
    service.settleBet({ ...event, betId: 'conflict', stake })));
  expect(conflicting.filter(result => result.status === 'fulfilled')).toHaveLength(1);
  expect(conflicting.find(result => result.status === 'rejected').reason).toBeInstanceOf(ConflictingSettlementError);

  for (const betId of ['fraction1', 'fraction2']) {
    await service.settleBet({ ...event, betId, winAmount: '20.60' });
    expect(await bets.findOneByOrFail({ betId })).toMatchObject({ points: '0' });
  }
});
