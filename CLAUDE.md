# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**Read [`docs/best-practices.md`](docs/best-practices.md) before changing code.** It holds the rules
for server actions, data access, validation, money, database safety, Next.js, TypeScript, React and
testing, and they take precedence over default habits.

@docs/best-practices.md

## Commands

```bash
pnpm dev       # Start development server
pnpm build     # Production build
pnpm lint      # Run ESLint
pnpm test      # Run unit tests (Vitest, src/**/*.test.ts)
pnpm test:integration # Server actions against a real Postgres; needs DATABASE_URL and DATABASE_ADAPTER=pg
pnpm test:e2e  # Playwright E2E against `pnpm build` output; needs DATABASE_URL (plain Postgres) and DATABASE_ADAPTER=pg
pnpm typecheck # tsc --noEmit
pnpm knip      # Unused files, exports and dependencies
```

Database commands:

```bash
pnpm prisma db push        # Push schema.prisma directly to the database
pnpm prisma generate       # Regenerate Prisma client after schema changes
pnpm prisma studio         # Open Prisma Studio GUI
```

## Architecture

**split-weiss** is a multi-currency expense-sharing app (think Splitwise). Users create groups, add expenses with flexible splitting modes, and track who owes whom across currencies.

### Stack

- **Next.js 16** (App Router) — routing, server components, server actions
- **No auth** — device-based identity via `DeviceAccess` (cookie-linked `deviceToken` → `GroupMember`)
- **Prisma 7 + Neon PostgreSQL** — ORM with `@prisma/adapter-neon` for serverless
- **React Hook Form + Zod** — form state and validation
- **Decimal.js** — precise arithmetic for all financial calculations (2 decimal places, ROUND_DOWN + deterministic remainder distribution)
- **shadcn/ui + Tailwind CSS 4** — UI components

### Route Structure

Two route groups:

- `(app)/` — public landing and group list (`/groups`)
- `(group)/` — group-scoped routes; layout handles access (password → identity picker → authorized)

Group routes: `/groups/[groupId]` (expenses), `/groups/[groupId]/balances`, `/groups/[groupId]/settlements`, `/groups/[groupId]/settings`.

### Server Actions

All mutations go through server actions in `src/app/actions/`. Each action:

1. Validates input with a Zod schema from `src/lib/validations/`
2. Calls `canAccessGroup()` to verify device access
3. Verifies every client-supplied member id belongs to the group (`areGroupMembers()`), and scopes lookups by `groupId`
4. Writes only explicitly listed fields (never spread client input into Prisma `data`)
5. Calls `revalidatePath()` (via `revalidateGroupPages`) — the action response then carries the refreshed page, so clients must not also call `router.refresh()`
6. Returns `ActionResult<T>` — either `{ data }` or `{ error: string }`. Return ids, not DB rows (rows can carry secrets like `passwordHash` and Prisma `Decimal`s). Error texts are keys in `errors` (`src/messages/*.json`), translated by `actionError()` / `caughtError()`; only a `UserFacingError`'s own key reaches the user, anything else becomes the fallback.

Server-only reads used by Server Components live in the Data Access Layer (`src/lib/data/`, `import "server-only"`), not in `"use server"` files — exports there become public endpoints.

### Financial Logic

**Splitting** (`src/lib/splitting/`) — two modes:

- `PERCENTAGE` — splits by percentage (must sum to exactly 100; percentages are sent by the client and persisted on `ExpenseSplit.percentage`)
- `LOCK` — fixed amounts, remainder distributed equally among unlocked members

Remainder pennies are distributed deterministically using a seeded xorshift32 PRNG (seeded by total + member IDs).

**Balance calculation** (`src/lib/balances/`):

- `calculator.ts` — aggregates all expenses and settlements in a group, converting to the group's base currency using cached exchange rates, producing a net balance map per user; returns `{ ok: false, missing }` instead of balances when a rate is missing
- `member-history.ts` — one member's expenses and settlements with running balances (balances page breakdown)
- `simplifier.ts` — reduces the balance map to a minimal set of transactions using a greedy debt-simplification algorithm

**Currency** (`src/lib/currency/`):

- Exchange rates fetched from the Frankfurter API and cached in the `ExchangeRateCache` table (keyed by base currency + date). Rates are always requested with the group currency as base; old dates are cached forever, recent ones for 6 hours
- `rates-response.ts` — `ratesAsOf()` builds one date's rates from a response where each currency has its own date
- `converter.ts` — `pickRates()` / `convertToGroup()` pick a currency's rate per item (that day's, else latest = approximate); `convert()` throws `MissingRateError` rather than guessing

### Identity

- `DeviceAccess` maps `(groupId, deviceToken)` → `memberId`
- On first visit to a group, user picks "Who are you?" from member list or creates a new member
- `getCurrentMemberId(groupId)` resolves the current device's member for UI highlighting and audit attribution

### Database

Schema key points:

- `Expense.splitMode` — enum: `PERCENTAGE | LOCK`
- `Expense` and `ExpenseSplit` amounts use `Decimal(12,2)` for precision
- `ExpenseAuditLog` tracks expense mutations with delta-based snapshots
- `GroupAuditLog` tracks member, group, and settlement mutations
- `ExchangeRateCache` stores JSON rate snapshots per date to avoid redundant API calls

### Path Alias

`@/*` maps to `src/*` — use this for all imports.
