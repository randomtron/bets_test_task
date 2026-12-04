/**
 * If we acknowledge a bet before its transaction commits, a database failure
 * can lose the bet. The same risk applies if we acknowledge a failed message
 * before RabbitMQ accepts it for retry or stores it in the dead-letter queue.
 *
 * With noAck set to false, Nest leaves that decision to the application.
 * This interceptor waits for the handler to finish or for RabbitMQ to confirm
 * delivery of the copy. If forwarding fails, it requeues the original.
 *
 * Nest cannot tell which business errors are worth retrying. We retry temporary
 * failures up to a limit and send the rest to the dead-letter queue with a reason.
 */
import { CallHandler, ExecutionContext, Logger, NestInterceptor } from '@nestjs/common';
import { RmqContext } from '@nestjs/microservices';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { setTimeout as delay } from 'node:timers/promises';
import { from, lastValueFrom } from 'rxjs';
import { InvalidBetEventError } from '../bet-event';
import { ConflictingSettlementError } from '../bets.service';
import { UnknownCurrencyError } from '../exchange-rates';
import { publishConfirmed } from './publish-confirmed';
import { isRecord } from '../validation';
import {
  DEAD_LETTER_SUFFIX, FAILURE_REASON, MAX_RETRIES, ORIGINAL_ROUTING_KEY, RETRY_COUNT, RETRY_DELAY_MS,
} from './rabbitmq.constants';

export class DeliveryInterceptor implements NestInterceptor {
  private readonly logger = new Logger(DeliveryInterceptor.name);

  constructor(private readonly queue: string) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const rpc = context.switchToRpc();
    return from(this.process(rpc.getContext<RmqContext>(), rpc.getData(), next));
  }

  private async process(context: RmqContext, body: unknown, next: CallHandler): Promise<void> {
    const channel: ConfirmChannel = context.getChannelRef();
    const message = context.getMessage() as ConsumeMessage;
    const headers = message.properties.headers ?? {};
    // Nest skips its routing check for our '#' option and for direct queue deliveries.
    // Check here so a mismatch reaches the DLQ with a reason before a handler runs.
    // On retries the routing key is the queue name, so use the saved original key.
    const key = message.fields.exchange === '' && message.fields.routingKey === this.queue
      ? headers[ORIGINAL_ROUTING_KEY] : message.fields.routingKey;
    try {
      if (key !== context.getPattern()) throw new InvalidBetEventError('Event pattern and routing key must match');
      await lastValueFrom(next.handle(), { defaultValue: undefined });
    } catch (error) {
      const previous: unknown = headers[RETRY_COUNT];
      const retries = typeof previous === 'number' && Number.isSafeInteger(previous) && previous >= 0 ? previous : 0;
      const permanent = error instanceof InvalidBetEventError || error instanceof ConflictingSettlementError
        || error instanceof UnknownCurrencyError;
      const retry = !permanent && retries < MAX_RETRIES;
      const reason = error instanceof Error ? error.message : String(error);
      const betId = isRecord(body) && typeof body.betId === 'string' ? body.betId : undefined;
      this.logger.warn({ action: retry ? 'retry' : 'dead-letter', betId, retries, reason });
      if (retry) await delay(RETRY_DELAY_MS);
      try {
        const destination = retry ? this.queue : this.queue + DEAD_LETTER_SUFFIX;
        await publishConfirmed(channel, '', destination, message.content, {
          contentType: message.properties.contentType,
          messageId: message.properties.messageId,
          correlationId: message.properties.correlationId,
          headers: {
            ...headers,
            [ORIGINAL_ROUTING_KEY]: key ?? message.fields.routingKey,
            [FAILURE_REASON]: reason,
            [RETRY_COUNT]: retry ? retries + 1 : retries,
            ...(betId === undefined ? {} : { betId }),
          },
        });
      } catch (failure) {
        this.logger.error({ action: 'requeue', reason: String(failure) });
        await delay(RETRY_DELAY_MS);
        channel.nack(message, false, true);
        return;
      }
    }
    channel.ack(message);
  }
}
