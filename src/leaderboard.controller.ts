import { BadRequestException, Controller, Get, Headers } from '@nestjs/common';
import { LeaderboardRepository, type Leaderboard } from './database/leaderboard.repository';
import { PLAYER_ID_HEADER } from './leaderboard.constants';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboard: LeaderboardRepository) {}

  @Get()
  getLeaderboard(@Headers(PLAYER_ID_HEADER) playerId?: string): Promise<Leaderboard> {
    if (!playerId?.trim()) throw new BadRequestException('X-Player-Id is required');
    return this.leaderboard.getLeaderboard(playerId);
  }
}
