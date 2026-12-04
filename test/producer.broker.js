const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { promisify } = require('node:util');
const { connect } = require('amqplib');
const { brokerOptions } = require('../dist/messaging/rabbitmq.config');

const exchange = 'producer.test.' + randomUUID();
let connection, channel, queue;

function produce(pattern, data) {
  return promisify(execFile)(process.execPath, [
    'dist/producer.js', '--exchange', exchange, pattern, JSON.stringify(data),
  ]);
}

beforeAll(async () => {
  connection = await connect(brokerOptions());
  channel = await connection.createChannel();
  await channel.assertExchange(exchange, 'direct', { durable: false });
  ({ queue } = await channel.assertQueue('', { exclusive: true }));
});

afterAll(async () => {
  try {
    if (channel) await channel.deleteExchange(exchange);
  } finally {
    if (connection) await connection.close();
  }
});

test.each([
  ['bet.settled', {
    betId: 'b1', playerId: 'p1', currency: 'USD', stake: '20',
    winAmount: '35.00000000000000001', settledAt: '2026-12-03T12:00:00Z',
  }],
  ['bet.rollback', { betId: 'b1' }],
])('CLI publishes a persistent and routable %s envelope', async (pattern, data) => {
  await channel.bindQueue(queue, exchange, pattern);
  try {
    await produce(pattern, data);
    const message = await channel.get(queue, { noAck: true });
    expect(message.fields.routingKey).toBe(pattern);
    expect(message.properties.deliveryMode).toBe(2);
    expect(JSON.parse(message.content)).toEqual({ pattern, data });
  } finally {
    await channel.unbindQueue(queue, exchange, pattern);
  }
});

test('CLI exits unsuccessfully when no queue matches the routing key', async () => {
  await expect(produce('bet.rollback', { betId: 'b1' })).rejects.toMatchObject({
    code: 1, stderr: expect.stringContaining('could not route'),
  });
});
