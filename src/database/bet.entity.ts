import { Check, Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('bets')
@Check('ck_bets_bet_id', `bet_id ~ '[^[:space:]]'`)
@Check('ck_bets_player_id', `player_id ~ '[^[:space:]]'`)
@Check('ck_bets_currency', `currency ~ '[^[:space:]]'`)
@Check('ck_bets_stake', `stake >= 0 AND stake < 'Infinity'::numeric`)
@Check('ck_bets_win_amount', `win_amount >= 0 AND win_amount < 'Infinity'::numeric`)
@Check('ck_bets_settled_at', `isfinite(settled_at)`)
@Check('ck_bets_applied_rate', `applied_rate > 0 AND applied_rate < 'Infinity'::numeric`)
@Check('ck_bets_points', `points >= 0 AND points < 'Infinity'::numeric AND points = trunc(points)`)
@Check('complete_settlement_or_rollback_marker', `num_nulls(player_id, currency, stake, win_amount, settled_at, applied_rate, points) = 0
        OR (is_canceled AND num_nonnulls(player_id, currency, stake, win_amount, settled_at, applied_rate, points) = 0)`)
export class Bet {
  @PrimaryColumn('text', { name: 'bet_id', primaryKeyConstraintName: 'pk_bets' })
  betId!: string;

  @Column('boolean', { name: 'is_canceled', default: false })
  isCanceled!: boolean;

  @Column('text', { name: 'player_id', nullable: true })
  playerId!: string | null;

  @Column('text', { name: 'currency', nullable: true })
  currency!: string | null;

  @Column('numeric', { name: 'stake', nullable: true })
  stake!: string | null;

  @Column('numeric', { name: 'win_amount', nullable: true })
  winAmount!: string | null;

  @Column('timestamptz', { name: 'settled_at', nullable: true })
  settledAt!: Date | null;

  @Column('numeric', { name: 'applied_rate', nullable: true })
  appliedRate!: string | null;

  @Column('numeric', { name: 'points', nullable: true })
  points!: string | null;
}
