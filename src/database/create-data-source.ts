import { requiredEnv, requiredPort } from '../environment';
import 'reflect-metadata';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { Bet } from './bet.entity';

export function createDataSource(): DataSource {
  return new DataSource({
    type: 'postgres',
    host: requiredEnv('POSTGRES_HOST'),
    port: requiredPort('POSTGRES_PORT'),
    database: requiredEnv('POSTGRES_DB'),
    username: requiredEnv('POSTGRES_USER'),
    password: requiredEnv('POSTGRES_PASSWORD'),
    entities: [Bet],
    migrations: [join(__dirname, 'migrations', '*.js')],
    synchronize: false,
  });
}
