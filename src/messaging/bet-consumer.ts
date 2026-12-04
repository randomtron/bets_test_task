import { Controller } from '@nestjs/common';
import { EventPattern } from '@nestjs/microservices';
import { BET_ROLLBACK, BET_SETTLED } from '../bet.constants';
import { InvalidBetEventError, parseRollback, parseSettlement } from '../bet-event';
import { BetsService } from '../bets.service';
import { FALLBACK_PATTERN } from './rabbitmq.constants';

@Controller()
export class BetConsumer {
  constructor(private readonly bets: BetsService) {}

  @EventPattern(BET_SETTLED)
  settle(body: unknown): Promise<void> {
    return this.bets.settleBet(parseSettlement(body));
  }

  @EventPattern(BET_ROLLBACK)
  rollback(body: unknown): Promise<void> {
    return this.bets.cancelBet(parseRollback(body).betId);
  }

  @EventPattern(FALLBACK_PATTERN)
  invalidEvent(): never {
    throw new InvalidBetEventError('Invalid event envelope or unknown pattern');
  }
}
