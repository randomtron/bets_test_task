import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateBets1796083200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({
      name: 'bets',
      columns: [
        { name: 'bet_id', type: 'text', isPrimary: true, primaryKeyConstraintName: 'pk_bets' },
        { name: 'is_canceled', type: 'boolean', default: false },
        { name: 'player_id', type: 'text', isNullable: true },
        { name: 'currency', type: 'text', isNullable: true },
        { name: 'stake', type: 'numeric', isNullable: true },
        { name: 'win_amount', type: 'numeric', isNullable: true },
        { name: 'settled_at', type: 'timestamptz', isNullable: true },
        { name: 'applied_rate', type: 'numeric', isNullable: true },
        { name: 'points', type: 'numeric', isNullable: true },
      ],
      checks: [
        { name: 'ck_bets_bet_id', expression: `bet_id ~ '[^[:space:]]'` },
        { name: 'ck_bets_player_id', expression: `player_id ~ '[^[:space:]]'` },
        { name: 'ck_bets_currency', expression: `currency ~ '[^[:space:]]'` },
        { name: 'ck_bets_stake', expression: `stake >= 0 AND stake < 'Infinity'::numeric` },
        { name: 'ck_bets_win_amount', expression: `win_amount >= 0 AND win_amount < 'Infinity'::numeric` },
        { name: 'ck_bets_settled_at', expression: `isfinite(settled_at)` },
        { name: 'ck_bets_applied_rate', expression: `applied_rate > 0 AND applied_rate < 'Infinity'::numeric` },
        { name: 'ck_bets_points', expression: `points >= 0 AND points < 'Infinity'::numeric AND points = trunc(points)` },
        { name: 'complete_settlement_or_rollback_marker', expression: `num_nulls(player_id, currency, stake, win_amount, settled_at, applied_rate, points) = 0
        OR (is_canceled AND num_nonnulls(player_id, currency, stake, win_amount, settled_at, applied_rate, points) = 0)` },
      ],
    }));
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('bets');
  }
}
