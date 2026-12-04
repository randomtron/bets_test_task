import type { ConfirmChannel, Options } from 'amqplib';

// Use one pending publication per channel. RabbitMQ returns unroutable messages
// before confirming them, so a positive confirmation alone is insufficient.
export async function publishConfirmed(
  channel: ConfirmChannel,
  exchange: string,
  routingKey: string,
  content: Buffer,
  options: Options.Publish,
): Promise<void> {
  let returned = false;
  const onReturn = () => { returned = true; };
  channel.on('return', onReturn);
  try {
    await new Promise<void>((resolve, reject) => {
      channel.publish(exchange, routingKey, content, { ...options, persistent: true, mandatory: true },
        error => error ? reject(error) : resolve());
    });
    if (returned) throw new Error(`RabbitMQ could not route message with key ${routingKey}`);
  } finally {
    channel.off('return', onReturn);
  }
}
