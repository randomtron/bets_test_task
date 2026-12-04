# Betting tournament — local setup

Open two terminals in the project root. Use Node.js 26, npm, curl and a running Docker engine with Docker Compose. The commands below work in Bash and Zsh.

## 1. Configure the project once

In terminal 1, install dependencies and create `.env` if needed.

```sh
npm ci
test -f .env || cp .env.example .env
```

Open `.env` and fill in the four blank values from [.env.example](.env.example).

| Variable | Value |
| --- | --- |
| `POSTGRES_USER` | Local database username |
| `POSTGRES_PASSWORD` | Password for that user |
| `RABBITMQ_DEFAULT_USER` | Local broker username |
| `RABBITMQ_DEFAULT_PASS` | Password for that user |

Keep the example hosts and ports for a local run. If you already have Docker volumes, use the credentials from their first startup. Keep `.env` private.

## 2. Start the service

In terminal 1, run these commands in order.

```sh
docker compose up -d --wait
npm run db:migrate
npm start
```

Compose starts PostgreSQL and RabbitMQ. The migration command builds the API and CLI, then applies pending TypeORM migrations. Wait for `Nest application successfully started` and leave this terminal open.

## 3. Check the leaderboard

In terminal 2, use the HTTP port from `.env` (3000 by default).

```sh
curl -sS -H 'X-Player-Id: alice' http://127.0.0.1:3000/leaderboard
```

An empty database returns `{"top":[],"player":null}`. The header is required.

## 4. Publish a winning bet

In terminal 2, send a USD 20 stake with a total payout of USD 35.

```sh
npm run produce -- bet.settled '{
  "betId": "demo-1",
  "playerId": "alice",
  "currency": "USD",
  "stake": "20",
  "winAmount": "35",
  "settledAt": "2026-12-03T12:00:00Z"
}'
curl -sS -H 'X-Player-Id: alice' http://127.0.0.1:3000/leaderboard
```

The CLI adds the NestJS envelope and waits for RabbitMQ to confirm publication. Processing is asynchronous. Repeat the HTTP request if the result has yet to appear.

On a fresh database, Alice earns 15 points and takes first place.

```json
{
  "top": [{ "playerId": "alice", "points": "15", "position": 1 }],
  "player": { "playerId": "alice", "points": "15", "position": 1 }
}
```

The API returns the top 100 and the requested player's global position. Points are strings to preserve precision. USD is configured out of the box. To add currencies, edit [exchange-rates.config.ts](src/exchange-rates.config.ts), rebuild and restart.

## 5. Cancel the bet

```sh
npm run produce -- bet.rollback '{"betId":"demo-1"}'
curl -sS -H 'X-Player-Id: alice' http://127.0.0.1:3000/leaderboard
```

Once the cancellation commits, the example returns `{"top":[],"player":null}`. Cancellation is final. **Use a new bet ID each time you repeat the example.**

To run the same check automatically, use `npm run test:e2e` while the service is running. It generates fresh IDs.

## 6. Stop or restart

Press **Ctrl+C** in terminal 1, then run `docker compose down`. Docker keeps the data in named volumes. To restart, repeat step 2.

## Troubleshooting

- **Container startup fails.** Check `docker compose ps` and `docker compose logs postgres rabbitmq`. If a port is occupied, change the corresponding port in `.env` and repeat step 2.
- **Publication fails.** Check that Nest started successfully. It creates the queue bindings on startup.
- **The score stays unchanged.** Check the Nest logs for the bet ID, an unknown currency or a conflicting settlement. Failed events go to `bet.events.tournament.dlq`.

For development, run `npm run lint`, `npm run typecheck`, `npm run build` and `npm test`. With Compose running, use `npm run test:schema` and `npm run test:broker` for integration tests. Run the commands sequentially.

[Requirements](REQUIREMENTS.md) · [Decisions](DECISIONS.md) · [Implementation plan](PLAN.md)
