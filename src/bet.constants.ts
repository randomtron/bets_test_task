export const BET_SETTLED = 'bet.settled';
export const BET_ROLLBACK = 'bet.rollback';
export const BET_SUBSCRIPTION = {
  exchange: 'bet.events',
  queue: 'bet.events.tournament',
} as const;
export const SETTLEMENT_DATE_FORMAT = 'YYYY-MM-DD';
