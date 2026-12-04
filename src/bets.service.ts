import { Injectable } from '@nestjs/common';
import BigNumber from 'bignumber.js';
import { BetsRepository } from './database/bets.repository';
import type { Settlement } from './bet-event';
import { ExchangeRates } from './exchange-rates';

export class ConflictingSettlementError extends Error {}

export function calculatePoints(stake: string, winAmount: string, rate: string): string {
  const profit = BigNumber.max(0, new BigNumber(winAmount).minus(stake));
  return profit.times(rate).integerValue(BigNumber.ROUND_FLOOR).toFixed();
}

@Injectable()
export class BetsService {
  constructor(private readonly repository: BetsRepository, private readonly rates: ExchangeRates) {}

  async settleBet(event: Settlement): Promise<void> {
    const { betId, currency, stake, winAmount } = event;
    const rate = this.rates.rateFor(currency);
    const points = calculatePoints(stake, winAmount, rate);

    const outcome = await this.repository.saveSettlement(event, rate, points);
    if (outcome === 'conflict') throw new ConflictingSettlementError(`Conflicting settlement for bet ${betId}`);
  }

  cancelBet(betId: string): Promise<void> {
    return this.repository.cancelBet(betId);
  }
}
