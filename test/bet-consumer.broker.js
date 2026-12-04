const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { connect } = require('amqplib');
const { DataSource } = require('typeorm');
const { BetConsumer } = require('../dist/messaging/bet-consumer');
const { brokerOptions, queueOptions } = require('../dist/messaging/rabbitmq.config');
const { Transport } = require('@nestjs/microservices');
const { BetsService } = require('../dist/bets.service');
const { BetsRepository } = require('../dist/database/bets.repository');
const { ExchangeRates } = require('../dist/exchange-rates');
const { Bet } = require('../dist/database/bet.entity');
const admin = require('../dist/database/data-source').default;

const id = randomUUID().replaceAll('-', '');
const exchange = 'test.' + id;
const queue = exchange + '.tournament';
const dlq = queue + '.dlq';
const database = 'broker_test_' + id;
const isolated = new DataSource({ ...admin.options, database });
const service = new BetsService(new BetsRepository(isolated), new ExchangeRates());
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { DeliveryInterceptor } = require('../dist/messaging/delivery.interceptor');
class BrokerTestModule {}
Module({ controllers: [BetConsumer], providers: [{ provide: BetsService, useValue: service }] })(BrokerTestModule);
const delivery = new DeliveryInterceptor(queue);
let app;
const settlement = { betId: 'b', playerId: 'p', currency: 'USD', stake: '20', winAmount: '35', settledAt: '2026-10-10T12:00:00Z' };
let connection, publisher, runner, created;

async function until(probe) {
  for (let i = 0; i < 150; i++) {
    const result = await probe();
    if (result) return result;
    await delay(25);
  }
  throw new Error('Timed out waiting for broker or database');
}

async function publish(body, key = 'bet.settled') {
  publisher.publish(exchange, key, Buffer.from(JSON.stringify({ pattern: key, data: body })), { persistent: true, mandatory: true });
  await publisher.waitForConfirms();
}

async function start() {
  app = await NestFactory.create(BrokerTestModule, { logger: false });
  const events = app.connectMicroservice({
    transport: Transport.RMQ, options: await queueOptions(exchange, queue),
  }, { deferInitialization: true });
  events.useGlobalInterceptors(delivery);
  await app.startAllMicroservices();
}

beforeAll(async () => {
  await admin.initialize();
  runner = admin.createQueryRunner();
  await runner.createDatabase(database);
  created = true;
  await isolated.initialize();
  await isolated.runMigrations();
  connection = await connect(brokerOptions());
  publisher = await connection.createConfirmChannel();
  await start();
});

afterAll(async () => {
  try {
    if (publisher) {
      await publisher.deleteQueue(queue);
      await publisher.deleteQueue(dlq);

      await publisher.deleteExchange(exchange);
    }
  } finally {
    if (app) await app.close();
    if (connection) await connection.close();
    if (isolated.isInitialized) await isolated.destroy();
    if (created) await runner.dropDatabase(database);
    if (runner) await runner.release();
    if (admin.isInitialized) await admin.destroy();
  }
});

test('redelivery after commit and loss of the acknowledgement awards points once', async () => {
  const original = delivery.intercept.bind(delivery);
  const deliveries = [];
  const spy = jest.spyOn(delivery, 'intercept').mockImplementation((context, next) => {
    const rmq = context.switchToRpc().getContext();
    deliveries.push(rmq.getMessage().fields.redelivered);
    if (deliveries.length === 1) {
      const channel = rmq.getChannelRef();
      jest.spyOn(channel, 'ack').mockImplementationOnce(() => channel.close());
    }
    return original(context, next);
  });
  await publish(settlement);
  await until(() => isolated.getRepository(Bet).countBy({ betId: 'b' }));
  await app.close();
  await start();
  await until(() => deliveries.includes(true));
  spy.mockRestore();
  expect(await isolated.getRepository(Bet).findOneByOrFail({ betId: 'b' })).toMatchObject({ points: '15' });
  expect(await isolated.getRepository(Bet).countBy({ betId: 'b' })).toBe(1);
  await publish({ betId: 'b' }, 'bet.rollback');
  await until(() => isolated.getRepository(Bet).countBy({ betId: 'b', isCanceled: true }));
});

test('invalid events, unknown currency and conflicts retain payload and diagnostics in DLQ', async () => {
  await publish({ ...settlement, betId: 'conflicting' });
  for (const body of [
    { betId: 'missing-player' },
    { ...settlement, betId: 'currency', currency: 'unknown' },
    { ...settlement, betId: 'conflicting', winAmount: '40' },
  ]) {
    await publish(body);
    const dead = await until(() => publisher.get(dlq, { noAck: true }));
    expect(JSON.parse(dead.content)).toEqual({ pattern: 'bet.settled', data: body });
    expect(dead.properties.headers).toMatchObject({
      betId: body.betId, 'original-routing-key': 'bet.settled',
      'retry-count': 0, 'failure-reason': expect.any(String),
    });
  }
});

test('temporary failures are delayed and exhausted deliveries reach the DLQ', async () => {
  const calls = [];
  const spy = jest.spyOn(service, 'settleBet').mockImplementation(async () => {
    calls.push(Date.now());
    throw new Error('database unavailable');
  });
  try {
    await publish({ ...settlement, betId: 'retry' });
    const dead = await until(() => publisher.get(dlq, { noAck: true }));
    expect(dead.properties.headers).toMatchObject({ 'retry-count': 3, betId: 'retry' });
    expect(calls).toHaveLength(4);
    expect(calls[3] - calls[0]).toBeGreaterThanOrEqual(1400);
  } finally {
    spy.mockRestore();
  }
});

test('an unroutable handoff preserves the original until the DLQ is restored', async () => {
  const original = delivery.intercept.bind(delivery);
  let returned = false;
  jest.spyOn(delivery, 'intercept').mockImplementationOnce((context, next) => {
    context.switchToRpc().getContext().getChannelRef().once('return', () => { returned = true; });
    return original(context, next);
  });
  await publisher.deleteQueue(dlq);
  await publish({ betId: 'retained' });
  await until(() => returned);
  await publisher.assertQueue(dlq, { durable: true, arguments: { 'x-queue-type': 'quorum' } });
  const dead = await until(() => publisher.get(dlq, { noAck: true }));
  expect(JSON.parse(dead.content).data).toEqual({ betId: 'retained' });
});

test('a retry is private to the failing subscriber on a shared exchange', async () => {
  const otherQueue = queue + '.observer';
  const transient = jest.spyOn(service, 'settleBet').mockRejectedValueOnce(new Error('temporary failure'));
  try {
    await publisher.assertQueue(otherQueue, { exclusive: true });
    await publisher.bindQueue(otherQueue, exchange, 'bet.settled');
    await publish({ ...settlement, betId: 'shared' });
    await until(() => isolated.getRepository(Bet).countBy({ betId: 'shared' }));
    expect(transient).toHaveBeenCalledTimes(2);
    expect((await publisher.checkQueue(otherQueue)).messageCount).toBe(1);
  } finally {
    transient.mockRestore();
    await publisher.deleteQueue(otherQueue);
  }
});

test.each(['broken JSON', JSON.stringify(settlement), JSON.stringify({ pattern: 'bet.rollback', data: settlement })])(
  'preserves invalid or mismatched envelopes in the DLQ', async content => {
    publisher.publish(exchange, 'bet.settled', Buffer.from(content));
    const dead = await until(() => publisher.get(dlq, { noAck: true }));
    expect(dead.content.toString()).toBe(content);
    expect(dead.properties.headers['retry-count']).toBe(0);
  },
);
