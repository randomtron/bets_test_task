# AGENTS.md

## Project Context

This project is a betting tournament backend service.

- `REQUIREMENTS.md` contains the original project requirements.
- `DECISIONS.md` contains architectural and technical decisions with their rationale.
- `PLAN.md` contains the approved implementation plan.

## Technology Stack

- Node.js
- TypeScript
- NestJS
- PostgreSQL
- RabbitMQ
- Docker and Docker Compose
- Jest

Additional technologies and major dependencies must be justified before introduction.

## Code Standards

- Use TypeScript strict mode.
- Avoid `any` unless explicitly justified.
- Follow NestJS conventions.
- Follow SOLID, DDD, GRASP principles.
- Use meaningful and consistent naming.
- Prefer readable and maintainable code over clever solutions.
- Avoid unnecessary abstractions and overengineering.
- Write code, comments, and documentation in English.
- Comment non-obvious decisions rather than obvious code behavior.
- Keys, passwords, and credentials should not be hardcoded. They should be stored in environment variables.

## Engineering Principles

- Maintain a clear separation of concerns.
- Keep business logic independent of transport mechanisms where practical.
- Validate external input at application boundaries.
- Ensure idempotent event processing.
- Ensure database consistency under concurrent event processing.
- Use appropriate database transactions.
- Avoid floating-point arithmetic for monetary calculations.
- Use database migrations.
- Keep credentials and environment-specific settings outside the source code.
- Handle errors explicitly and provide meaningful structured logs.

## Development Workflow

- Review project requirements and existing decisions before starting a task.
- Identify ambiguous requirements before implementing them.
- Propose solutions and explain their trade-offs.
- Ask for approval before making significant architectural or business logic decisions.
- Follow the approved implementation plan.
- Keep changes focused on the current task.
- Add relevant automated tests alongside implementation.
- Run relevant checks after completing each task.
- Record approved technical and architectural decisions in `DECISIONS.md`.
- Keep documentation consistent with the actual implementation.
- Do not modify project requirements without explicit approval.
- Do not create Git commits or push changes unless explicitly requested.
- Get approval before adding any dependencies to the project. Do not add them on your own.

## Decision Management

- Identify significant architectural, technical, and business logic decisions during planning and implementation.
- Discuss significant decisions with the user before implementing them.
- Once a decision is explicitly approved, immediately record it in `DECISIONS.md` before proceeding with implementation.
- Each decision must include:
  - Unique ID and title.
  - Context and problem.
  - Considered alternatives.
  - Accepted decision.
  - Rationale and trade-offs.
- Do not record routine implementation details.
- Do not treat proposed decisions as approved.
- If an existing decision is reconsidered, mark it as superseded and record the new decision.
- Review existing decisions before starting each implementation task.

## Plan Management

- Use PLAN.md as the source of truth for implementation progress.
- Implement only the explicitly assigned task.
- Respect task dependencies.
- Do not proceed to the next task without user approval.
- Mark a task as completed only after its acceptance criteria are satisfied and relevant checks pass.
- Keep PLAN.md up to date.
- Do not change the approved plan without user approval.

## Definition of Done

A task is considered complete when:

- The implementation satisfies the approved requirements.
- Relevant automated tests pass.
- Linting, type checking, and build checks pass.
- Relevant edge cases and failure scenarios are covered.
- Documentation is updated where necessary.
- No unrelated changes are introduced.

Report any failed or unexecuted checks explicitly. Never claim that a check passed unless it was actually executed successfully.