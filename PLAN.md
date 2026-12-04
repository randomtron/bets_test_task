# Betting tournament implementation plan

Use this checklist to track implementation against [approved decisions](DECISIONS.md). Work only on the explicitly assigned task once its dependencies are complete. Review its decisions before starting. Check it off after its acceptance criteria and relevant checks pass. Obtain approval before starting the next task or changing the plan.

- [x] **T01 — Establish the project and local environment**
  - **Dependencies:** None. **Decisions:** D04–D06, D08.
  - **Acceptance:** The strict TypeScript NestJS project builds. Jest, lint and type-check commands are available. Docker Compose starts PostgreSQL and RabbitMQ. Connection settings and credentials come from the environment.

  - **Progress:** Build, lint, strict type checking and the Jest initialization test passed. Docker Compose started PostgreSQL and RabbitMQ and reported both services healthy.

- [x] **T02 — Define event contracts and exchange-rate configuration**
  - **Dependencies:** T01. **Decisions:** D02–D03.
  - **Acceptance:** Boundary tests accept both routing keys and their specified payloads, including a zero payout and an ID-only rollback. They reject missing IDs, invalid amounts and timestamps without a time zone. Decimal inputs retain precision. The configured rate table supports USD at 1 and identifies unknown currencies.

- [x] **T03 — Create the bet storage schema**
  - **Dependencies:** T01. **Decisions:** D05, D11.
  - **Acceptance:** Versioned TypeORM migrations apply to an empty PostgreSQL database. Database checks demonstrate unique bet identity, complete data for active bets, exact monetary storage, and support for an ID-only cancellation marker.

  - **Verification:** Run `npm run test:schema` against the Compose PostgreSQL service to verify migration application, repeat runs, rollback, schema alignment and bet constraints in a temporary database managed by TypeORM. Use `npm run db:migrate` to apply pending migrations to the configured project database.

- [x] **T04 — Implement transactional scoring and cancellation**
  - **Dependencies:** T02, T03. **Decisions:** D02–D05, D10–D11.
  - **Acceptance:** Jest checks exact conversion and per-bet rounding, including a USD 20 stake with USD 35 payout earning 15 points, two separate USD 0.60 profits earning zero, losses and returned stakes. PostgreSQL tests cover repeated settlement, conflicting settlement, repeated cancellation, late settlement and concurrent first deliveries. A canceled bet contributes zero in every delivery order.

- [x] **T05 — Connect RabbitMQ consumption and failure handling**
  - **Dependencies:** T04. **Decisions:** D03, D04, D06, D16.
  - **Acceptance:** Broker integration tests demonstrate successful routing, post-commit acknowledgement and safe redelivery after a commit followed by consumer failure. Invalid input, unknown currencies and conflicts reach the DLQ with diagnostic context. Transient failures retry with delay up to a finite limit. Failed handoff preserves the original message for redelivery.

  - **Operation:** Publish persistent JSON envelopes `{ "pattern": "<routing key>", "data": <event payload> }` to the durable direct exchange `bet.events` with routing key `bet.settled` or `bet.rollback`. The consumer reads `bet.events.tournament` and sends failed deliveries to `bet.events.tournament.dlq`. Each consumer handles one unacknowledged delivery at a time. Transient processing errors get up to three retries with a 500 ms delay. Run `npm run test:broker` against the Compose services.

- [x] **T06 — Expose the leaderboard**
  - **Dependencies:** T03. **Decisions:** D05, D07.
  - **Acceptance:** HTTP tests with PostgreSQL fixtures cover an empty leaderboard, missing or empty header, unknown player, zero or fully canceled balance, ties at the cutoff and a requested player ranked 101st. The response matches D07. One statement computes both results over the same ranked data.

  - **HTTP contract:** Send a nonempty `X-Player-Id` to `GET /leaderboard`. Each entry has a string `playerId`, an exact decimal string `points` and a numeric one-based `position`. Run `npm run test:schema` for HTTP tests against PostgreSQL.

- [x] **T07 — Supply the verification producer**
  - **Dependencies:** T02. **Decisions:** D03, D04, D06, D16.
  - **Acceptance:** A separately runnable producer publishes persistent settlement and rollback messages using the D16 envelope with pattern equal to the routing key. Against RabbitMQ it verifies routing and publisher confirmation, and reports an unroutable publication as unsuccessful.

  - **Usage:** Run `npm run build` and start the service once to declare the RabbitMQ bindings. Use `npm run produce -- bet.settled '{"betId":"b1","playerId":"p1","currency":"USD","stake":"20","winAmount":"35","settledAt":"2026-12-03T12:00:00Z"}'` and `npm run produce -- bet.rollback '{"betId":"b1"}'`. The CLI wraps the payload, publishes to `bet.events` by default and exits successfully after broker confirmation and routing. Use `--exchange <name>` for an isolated exchange.

- [x] **T08 — Verify the complete workflow and document operation**
  - **Dependencies:** T05, T06, T07. **Decisions:** D02–D07, D10–D12, D16.
  - **Acceptance:** In Compose, publish a settlement with the verification producer, observe the committed score via HTTP, then publish a rollback and observe its removal. Document configuration, migrations, startup, producer usage and checks in English. Run Jest, lint, strict type checking and build. Record any failed or unexecuted checks.
  - **Verified 2026-12-03:** Fresh Compose volumes, migration and application startup succeeded. The CLI settlement produced 15 points via HTTP. Rollback removed the player. Build, lint, type checking and all 53 tests passed (33 unit, 8 PostgreSQL/HTTP, 11 broker, 1 end-to-end). No required checks were skipped. See [README](README.md) for setup and repeatable checks.
