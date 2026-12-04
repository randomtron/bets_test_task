import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { Settlement } from '../bet-event';

@Injectable()
export class BetsRepository {
  constructor(private readonly database: DataSource) {}

  async saveSettlement(event: Settlement, rate: string, points: string): Promise<'accepted' | 'conflict'> {
    const { betId, playerId, currency, stake, winAmount, settledAt } = event;
    return this.database.transaction(async (manager) => {
      const inserted = await manager.sql<{ bet_id: string }[]>`
        INSERT INTO bets (bet_id, player_id, currency, stake, win_amount, settled_at, applied_rate, points)
         VALUES (${betId}, ${playerId}, ${currency}, ${stake}, ${winAmount}, ${settledAt}, ${rate}, ${points})
         ON CONFLICT (bet_id) DO NOTHING RETURNING bet_id
      `;
      if (inserted.length) return 'accepted';

      // Compare in PostgreSQL to retain NUMERIC and timestamp precision on redelivery.
      const [existing] = await manager.sql<{ compatible: boolean }[]>`
        SELECT (is_canceled AND player_id IS NULL) OR
                (player_id = ${playerId} AND currency = ${currency} AND stake = ${stake}
                 AND win_amount = ${winAmount} AND settled_at = ${settledAt})
                AS compatible
         FROM bets WHERE bet_id = ${betId} FOR UPDATE
      `;
      return existing.compatible ? 'accepted' : 'conflict';
    });
  }

  async cancelBet(betId: string): Promise<void> {
    await this.database.transaction(async (manager) => {
      await manager.sql`
        INSERT INTO bets (bet_id, is_canceled) VALUES (${betId}, true)
         ON CONFLICT (bet_id) DO UPDATE SET is_canceled = true WHERE NOT bets.is_canceled
      `;
    });
  }
}
