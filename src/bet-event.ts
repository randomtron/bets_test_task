import { BET_SETTLED, BET_ROLLBACK, SETTLEMENT_DATE_FORMAT } from './bet.constants';
import validator from 'validator';
import { isDecimal, isRecord } from './validation';

export class InvalidBetEventError extends Error {}

export interface Settlement {
  routingKey: typeof BET_SETTLED;
  betId: string;
  playerId: string;
  currency: string;
  stake: string;
  winAmount: string;
  settledAt: string;
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new InvalidBetEventError(`Missing or invalid ${field}`);
  }
  return value;
}

function amount(value: unknown, field: string): string {
  if (!isDecimal(value)) throw new InvalidBetEventError(`Invalid decimal string for ${field}`);
  return value;
}

function settlementTime(value: unknown): string {
  const timestamp = requiredString(value, 'settledAt');
  const [date, time] = timestamp.split('T');
  const hasZone = time && (time.endsWith('Z') || time.includes('+') || time.includes('-'));
  if (hasZone && !time.startsWith('24:') &&
      validator.isDate(date, { format: SETTLEMENT_DATE_FORMAT, strictMode: true }) &&
      validator.isISO8601(timestamp, { strictSeparator: true }) &&
      Number.isFinite(Date.parse(timestamp))) {
    return timestamp;
  }
  throw new InvalidBetEventError('Invalid settledAt: expected a timestamp with time zone');
}

export function parseRollback(payload: unknown) {
  if (!isRecord(payload)) throw new InvalidBetEventError('Expected a bet event object');
  return { routingKey: BET_ROLLBACK, betId: requiredString(payload.betId, 'betId') };
}

export function parseSettlement(payload: unknown): Settlement {
  if (!isRecord(payload)) throw new InvalidBetEventError('Expected a bet event object');
  return {
    routingKey: BET_SETTLED,
    betId: requiredString(payload.betId, 'betId'),
    playerId: requiredString(payload.playerId, 'playerId'),
    currency: requiredString(payload.currency, 'currency'),
    stake: amount(payload.stake, 'stake'),
    winAmount: amount(payload.winAmount, 'winAmount'),
    settledAt: settlementTime(payload.settledAt),
  };
}
