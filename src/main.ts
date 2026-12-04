import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { RmqOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';
import { BET_SUBSCRIPTION } from './bet.constants';
import { requiredPort } from './environment';
import { DeliveryInterceptor } from './messaging/delivery.interceptor';
import { queueOptions } from './messaging/rabbitmq.config';

async function bootstrap(): Promise<void> {
  const port = requiredPort('PORT');
  const { exchange, queue } = BET_SUBSCRIPTION;
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const events = app.connectMicroservice<RmqOptions>({
    transport: Transport.RMQ,
    options: await queueOptions(exchange, queue),
  }, { deferInitialization: true });
  events.useGlobalInterceptors(new DeliveryInterceptor(queue));
  await app.startAllMicroservices();
  await app.listen(port);
}

void bootstrap();
