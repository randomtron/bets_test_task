import { LeaderboardController } from './leaderboard.controller';
import { LeaderboardRepository } from './database/leaderboard.repository';
import { BetConsumer } from './messaging/bet-consumer';
import { Module, OnApplicationShutdown } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BetsService } from './bets.service';
import { BetsRepository } from './database/bets.repository';
import { createDataSource } from './database/create-data-source';
import { ExchangeRates } from './exchange-rates';

@Module({
  controllers: [BetConsumer, LeaderboardController],
  providers: [
    ExchangeRates,
    BetsRepository,
    LeaderboardRepository,
    BetsService,
    {
      provide: DataSource,
      useFactory: () => createDataSource().initialize(),
    },
  ],
})
export class AppModule implements OnApplicationShutdown {
  constructor(private readonly database: DataSource) {}

  async onApplicationShutdown(): Promise<void> {
    await this.database.destroy();
  }
}
