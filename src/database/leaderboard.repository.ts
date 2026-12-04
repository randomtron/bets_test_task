import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { LEADERBOARD_LIMIT } from '../leaderboard.constants';

interface LeaderboardEntry {
  playerId: string;
  points: string;
  position: number;
}

export interface Leaderboard {
  top: LeaderboardEntry[];
  player: LeaderboardEntry | null;
}

@Injectable()
export class LeaderboardRepository {
  constructor(private readonly database: DataSource) {}

  async getLeaderboard(playerId: string): Promise<Leaderboard> {
    const rows = await this.database.sql<LeaderboardEntry[]>`
      WITH totals AS (
        SELECT player_id, SUM(points) AS points
        FROM bets
        WHERE NOT is_canceled
        GROUP BY player_id
        HAVING SUM(points) > 0
      ), ranked AS (
        SELECT player_id, points,
               ROW_NUMBER() OVER (ORDER BY points DESC, player_id COLLATE "C") AS position
        FROM totals
      )
      SELECT player_id AS "playerId", trim_scale(points)::text AS points,
             position::double precision AS position
      FROM ranked
      WHERE position <= ${LEADERBOARD_LIMIT} OR player_id = ${playerId}
      ORDER BY position ASC
    `;

    return {
      top: rows.filter(entry => entry.position <= LEADERBOARD_LIMIT),
      player: rows.find(entry => entry.playerId === playerId) ?? null,
    };
  }
}
