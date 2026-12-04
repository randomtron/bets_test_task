import { parseArgs } from 'node:util';
import { connect } from 'amqplib';
import { BET_ROLLBACK, BET_SETTLED, BET_SUBSCRIPTION } from './bet.constants';
import { parseRollback, parseSettlement } from './bet-event';
import { publishConfirmed } from './messaging/publish-confirmed';
import { brokerOptions } from './messaging/rabbitmq.config';

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { exchange: { type: 'string', default: BET_SUBSCRIPTION.exchange } },
  });
  const [key, json] = positionals;
  if (positionals.length !== 2 || (key !== BET_SETTLED && key !== BET_ROLLBACK)) {
    throw new Error(`Usage: npm run produce -- <${BET_SETTLED}|${BET_ROLLBACK}> '<JSON payload>'`);
  }
  const payload: unknown = JSON.parse(json);
  const { routingKey: pattern, ...data } = key === BET_SETTLED
    ? parseSettlement(payload)
    : parseRollback(payload);

  const connection = await connect(brokerOptions());
  connection.on('error', error => console.error(error.message));
  try {
    const channel = await connection.createConfirmChannel();
    channel.on('error', error => console.error(error.message));
    const content = Buffer.from(JSON.stringify({ pattern, data }));
    await publishConfirmed(channel, values.exchange, pattern, content, { contentType: 'application/json' });
    console.log(`RabbitMQ confirmed ${pattern} for bet ${data.betId}`);
  } finally {
    await connection.close();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
