# Betting tournament decisions

All entries below are approved. Each applies to the service described in [the requirements](REQUIREMENTS.md).

## D02 — Score the positive net profit of each bet

D10 supersedes the choice of calculation engine.

- **Context.** A payout can include the returned stake. Fractional USD profits require a rounding rule.
- **Alternatives.** Award points for gross payout, stake or net profit. Round each bet or accumulate fractional remainders per player.
- **Decision.** Interpret winAmount as the full payout in the stake currency. Award floor(max(winAmount − stake, 0) × rate) points per bet. Use decimal strings at the boundary and PostgreSQL NUMERIC for monetary calculations.
- **Rationale and trade-offs.** A returned stake earns zero points. Each bet has an independent contribution that can be removed exactly. Two gains of USD 0.60 each earn zero points in total.

## D03 — Event identity, validation and final cancellation

- **Context.** The same bet can produce duplicate, conflicting or out-of-order messages.
- **Alternatives.** Ignore cancellations for unknown bets, retain a cancellation marker, or support versioned resettlement. A rollback could repeat the entire settlement payload or identify just the bet.
- **Decision.** Identify event type by RabbitMQ routing key and bets by globally unique betId. A bet.settled message requires nonempty betId and playerId, currency, nonnegative decimal-string stake and winAmount, and an ISO 8601 settledAt with time zone. A bet.rollback requires only betId. Accept zero payouts. An identical repeat succeeds without changing state. A second settlement with conflicting business data for a recorded settlement goes to the dead-letter queue (DLQ). Cancellation is final, including when it precedes settlement.
- **Rationale and trade-offs.** A cancellation marker protects against late awards. With no event version, the consumer cannot reliably distinguish a correction from stale data.

## D04 — Application boundaries and runtime

- **Context.** HTTP reads, message acknowledgements and scoring have distinct responsibilities.
- **Alternatives.** Deploy separate HTTP and consumer services, put rules in transport handlers, or separate classes in one application.
- **Decision.** Run one Node.js/NestJS application in strict TypeScript. The consumer validates and delegates to BetsService.settleBet or BetsService.cancelBet. The HTTP controller serves leaderboard reads. Run the verification producer separately. Use Docker and Docker Compose for the environment, Jest for tests, and environment variables for credentials and environment-specific settings.
- **Rationale and trade-offs.** Rules can be exercised without RabbitMQ, while one deployment keeps operations simple. HTTP and consumer capacity scale together.

## D05 — Bet storage, concurrency and database access

D11 supersedes the schema and migration tooling.

- **Context.** Multiple deliveries can race even before the first row exists. The leaderboard needs a consistent source of scores.
- **Alternatives.** Aggregate bets on read or maintain a separate player balance. Use an ORM or explicit SQL via pg.
- **Decision.** Use pg, parameterized SQL and versioned SQL migrations. Store one row keyed by betId with settlement inputs, applied rate, awarded points and is_canceled. An early cancellation needs only the key and flag. Require complete settlement data for active rows. Retain previously calculated points on cancellation and exclude canceled bets from sums. Within one transaction per event, coordinate first insertion through the unique key and serialize changes to the row before deciding the transition.
- **Rationale and trade-offs.** This handles concurrent first deliveries and keeps cancellation final. Aggregating one source of truth avoids balance drift and simplifies writes at the cost of more expensive ranking reads.

## D06 — Broker delivery, retries and acknowledgement

- **Context.** Publishing, database commit and acknowledgement can fail independently.
- **Alternatives.** Acknowledge before commit or afterwards. Retry indefinitely or bound retries and preserve failed messages. Use NestJS transport or direct amqplib access.
- **Decision.** Use amqplib, a durable queue, persistent messages, publisher confirms and routing verification. Acknowledge successful processing only after database commit. Use bounded delayed retries for transient errors and route exhausted deliveries, invalid input and conflicts to the DLQ with a reason and betId when available. Confirm reliable handoff before acknowledging the original delivery.
- **Rationale and trade-offs.** Delivery can repeat, but idempotent database transitions apply the business effect once. Direct broker access exposes confirmation and routing controls. A publisher confirmation is independent of when the leaderboard reflects the commit.

## D07 — Leaderboard membership, ordering and HTTP contract

- **Context.** Ties, zero balances and players outside the first hundred require explicit semantics.
- **Alternatives.** Share ranks or assign unique positions. Rank all known players or only positive totals. Read the top and player separately or from one snapshot.
- **Decision.** GET /leaderboard requires a nonempty X-Player-Id header, otherwise return HTTP 400. Sum active points by player and include only positive totals. Order by points descending and playerId ascending in a fixed order. Assign unique one-based positions before limiting the top to 100. Return those entries in ascending position order, with the leader first. Use one SQL statement for the top and requested player's global rank. Return HTTP 200 with top and player, each entry containing playerId, points and position. Use player: null for an unranked player, including an unknown one.
- **Rationale and trade-offs.** The cutoff stays deterministic under ties. Both parts reflect one snapshot, even during cancellations. Equal scores can receive different positions.

## D08 — TypeScript linting

- **Context.** T01 requires a repeatable lint command for a strict TypeScript project.
- **Alternatives.** Configure ESLint with TypeScript support or select another linter.
- **Decision.** Use ESLint and typescript-eslint as development dependencies.
- **Rationale and trade-offs.** Their shared configuration supports TypeScript-specific checks alongside the compiler. Both packages require compatible versions.

## D09 — String validation with validator

- **Context.** T02 validates decimal strings and settlement timestamps at the application boundary.
- **Alternatives.** Maintain regular expressions, use validator functions directly, or define DTO classes with class-validator decorators.
- **Decision.** Use validator at runtime and @types/validator during development. Keep event-specific rules explicit and preserve the original strings.
- **Rationale and trade-offs.** Named checks simplify the parsers and fit their function-based interface. The project accepts the package's security history and tracks the resolved version in the lockfile.

## D10 — Exact arithmetic in application code

- **Context.** Comparing rates by manipulating decimal digits obscures the currency rules.
- **Alternatives.** Compare digit strings manually or use a decimal arithmetic library.
- **Decision.** Use bignumber.js for numeric operations on bets, exchange rates and points in TypeScript. Construct values from validated decimal strings. This supersedes D02's choice of calculation engine for per-bet scoring. PostgreSQL retains NUMERIC storage and leaderboard aggregation.
- **Rationale and trade-offs.** Named decimal comparisons express the rules directly and preserve precision at the cost of one runtime dependency. The scoring formula and per-bet rounding in D02 still apply.

## D11 — Manage PostgreSQL schemas and migrations with TypeORM

- **Context.** The initial schema used a custom psql migration runner.
- **Alternatives.** Maintain the SQL runner or use TypeORM entity metadata and its migration CLI.
- **Decision.** Use TypeORM with the pg driver, versioned migrations and explicit migration runs. Keep schema synchronization disabled. D11 supersedes the schema and migration tooling in D05.
- **Rationale and trade-offs.** TypeORM provides schema comparison, migration generation and history tracking. The project now depends on the ORM and must review generated migrations before applying them.

## D12 — Bet data access through a repository

- **Context.** BetsService contained scoring rules alongside PostgreSQL queries and locking.
- **Alternatives.** Keep queries in the service or isolate persistence in an injectable repository.
- **Decision.** BetsRepository owns bet queries and transaction boundaries. BetsService calculates points and reports settlement conflicts.
- **Rationale and trade-offs.** The service can express the use case without database details. Each repository operation keeps the queries for one atomic transition together.

## D13 — Register message handlers on a shared RabbitMQ connection

D16 supersedes the transport and wire format.

D15 supersedes the manual handler registration mechanism.

- **Context.** Multiple consumers need the same acknowledgement, retry, recovery and dead-letter behavior.
- **Alternatives.** Implement broker operations in each handler or compose handlers with a shared delivery component.
- **Decision.** Each MessageConsumer declares its subscription, handles decoded messages and optionally supplies diagnostic fields. Add its Nest provider class to MESSAGE_CONSUMERS. The runtime creates a confirm channel per handler and restores all subscriptions on reconnect. Give each subscription its own queue and retry exchange.
- **Rationale and trade-offs.** New handlers reuse the delivery guarantees. A private retry exchange adds a broker resource per queue and prevents other subscribers from receiving its retries. Keep shared policy values and routing keys in dedicated uppercase constants.

## D14 — Route bet messages to event-specific handlers

Superseded by D15.

- **Context.** A shared branch for settlement and rollback required changes to existing dispatch code for each new event.
- **Alternatives.** Branch in one consumer, create one broker queue per event, or dispatch by routing key within the tournament queue.
- **Decision.** Register one Nest handler per event in BET_EVENT_HANDLERS. Derive the tournament queue bindings and dispatch map from the handlers' routing keys. Reject duplicate keys during initialization.
- **Rationale and trade-offs.** Each handler owns payload validation and the call to its use case. Explicit registration keeps the event list discoverable while preserving the queue, retries and dead-letter policy.

## D15 — Declare event routes on Nest controller methods

D16 supersedes the transport and wire format.

- **Context.** Registering one provider per event made the two bet operations difficult to follow.
- **Alternatives.** Maintain an explicit registry or discover routes from Nest event patterns.
- **Decision.** Use @nestjs/microservices and declare each event with @EventPattern on BetConsumer. Nest discovers handlers and the RabbitMQ transport binds their keys to the existing tournament queue.
- **Rationale and trade-offs.** Adding a route requires one decorated method. The transport adapts raw JSON deliveries and retains confirmed handoff, retry and dead-letter behavior.

## D16 — Native NestJS RabbitMQ transport and event envelope

- **Context.** The custom transport duplicated NestJS connection and dispatch logic.
- **Alternatives.** Keep the raw JSON transport or adopt the Nest event envelope and Transport.RMQ.
- **Decision.** Use Transport.RMQ with amqp-connection-manager. Publish persistent JSON events with pattern equal to the AMQP routing key and data containing the original event fields. Keep manual acknowledgement, confirmed retries and dead-letter delivery. Retry directly to the source queue.
- **Rationale and trade-offs.** Nest manages connections and subscriptions. Producers must use the envelope. Drain or convert outstanding raw messages before switching. This supersedes the raw delivery adapter in D15 and private retry exchanges in D13.
