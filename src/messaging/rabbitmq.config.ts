import { RmqOptions } from '@nestjs/microservices';
import { connect } from 'amqplib';
import { requiredEnv, requiredPort } from '../environment';
import { isRecord } from '../validation';
import {
  DEAD_LETTER_SUFFIX, FALLBACK_PATTERN, PREFETCH_COUNT, QUEUE_OPTIONS, SOURCE_QUEUE_OPTIONS,
} from './rabbitmq.constants';

export function brokerOptions() {
  return {
    protocol: 'amqp',
    hostname: requiredEnv('RABBITMQ_HOST'),
    port: requiredPort('RABBITMQ_PORT'),
    username: requiredEnv('RABBITMQ_DEFAULT_USER'),
    password: requiredEnv('RABBITMQ_DEFAULT_PASS'),
  };
}

export async function queueOptions(exchange: string, queue: string): Promise<RmqOptions['options']> {
  const connection = await connect(brokerOptions());
  try {
    const channel = await connection.createChannel();
    await channel.assertQueue(queue + DEAD_LETTER_SUFFIX, QUEUE_OPTIONS);
  } finally {
    await connection.close();
  }

  return {
    urls: [brokerOptions()],
    exchange,
    exchangeType: 'direct',
    queue,
    queueOptions: SOURCE_QUEUE_OPTIONS,
    noAck: false,
    prefetchCount: PREFETCH_COUNT,
    wildcards: true,
    // Nest normally rejects a routing mismatch before interceptors run. With '#',
    // DeliveryInterceptor can record the reason and confirm delivery to the DLQ.
    routingKey: FALLBACK_PATTERN,
    deserializer: {
      deserialize(packet: unknown) {
        if (isRecord(packet) && typeof packet.pattern === 'string' && 'data' in packet) {
          return { pattern: packet.pattern, data: packet.data };
        }
        return { pattern: FALLBACK_PATTERN, data: packet };
      },
    },
  };
}
