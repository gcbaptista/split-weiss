# Best practices

Rules for working on split-weiss. They come from the
[Next.js production checklist](https://nextjs.org/docs/app/guides/production-checklist), general
Next.js + TypeScript practice, and bugs already fixed in this codebase. When a rule here conflicts
with what you'd do by default, follow this file.

## Server actions (`src/app/actions/`)

Every mutation is a server action, and every action does all of the following, in this order:

1. **Validate** the input with a Zod schema from `src/lib/validations/` (`safeParse`, return the
   first issue with `validationError(parsed.error)`).
2. **Authorize** with `canAccessGroup(groupId)`. Never rely on the layout or the page having checked
   it — actions are public POST endpoints. This includes the identity actions
   (`identifyAsMember`, `addAndIdentifyAsMember`): they create the `DeviceAccess` row that the
   password check relies on, so skipping the check bypasses group passwords. A "needs-identity"
   device passes `canAccessGroup`. Only "locked" ones are refused.
3. **Scope every id to the group.** Member ids from the client (payer, split users, settlement
   parties) go through `areGroupMembers()` (`src/lib/group-members.ts`). Look up and update members
   by `groupId_id`, not by `id` alone. For existing records, check that the submitted `groupId`
   matches the stored one.
4. **Write explicit fields.** Never spread client input (`...rest`, `...parsed.data`) into Prisma
   `data`: an extra field such as `groupId` would be written. List the columns, as in
   `expenseFields()`.
5. **Recompute derived values on the server.** Splits are recalculated from the submitted inputs
   (percentages / locked amounts), never trusted as final amounts.
6. **Use a transaction** when a write and its audit log must succeed together.
7. **Revalidate** with `revalidateGroupPages(groupId)`, which uses layout mode and covers every
   page of the group. The action response then carries the
   refreshed page, so **clients must not also call `router.refresh()`** (it renders the route twice).
8. **Return `ActionResult<T>` with ids or small DTOs, never DB rows.** Rows can carry secrets
   (`passwordHash`) and Prisma `Decimal`s that reach the client typed wrongly.
9. **Errors:** every error text is a key in `errors` (`src/messages/*.json`), sent in the user's
   language. Return `actionError(key)` (`src/lib/action-errors.ts`), or throw
   `UserFacingError(key)` (`src/lib/errors.ts`) from `lib/`. In a `catch`, return
   `caughtError(e, fallbackKey, context)` — never `e.message`, which can leak database internals.

Also:

- Don't write cookies from an action unless needed: a cookie write re-renders the whole route.
  Actions run one at a time per client, so a slow one also delays the next submission.
- Every export in a `"use server"` file is a live endpoint, used by the UI or not. Delete unused
  actions instead of leaving them exported.
- Expensive or guessable operations need a limit. Password unlocks are capped per client (hashed
  IP, so one guesser can't lock everyone out) and, higher, per group (`UNLOCK_FAILED` rows in
  `GroupAuditLog`, see `unlockGroupAccess`).
- Background work after the response goes in `after()` from `next/server`. A floating promise
  (`void (async () => …)()`) may be killed on Vercel.

## Data access

- Reads used by Server Components live in the **Data Access Layer** (`src/lib/data/`, with
  `import "server-only"`). Don't export page-only reads from `"use server"` files — every export
  there becomes a public endpoint. Reads that Client Components call (e.g. audit logs) can stay as
  actions, and they must check access.
- Fetch in parallel (`Promise.all`) when the queries don't depend on each other. With Neon, every
  sequential query costs a network round trip.
- Wrap per-request lookups in React `cache()` so the access check, the layout and the page share one
  query (see `getDeviceAccess` in `src/lib/group-access.ts`).
- `select` only the columns you need. Don't `include` relations you don't return.
- Never send `passwordHash` to the browser. Pages get `hasPassword: boolean` (`GroupWithMembers`).
- Send only the data the client needs (e.g. only the rates for currencies the group uses).

## Audit log and undo

- An expense's history is grouped by `originalExpenseId`. Restoring a deleted expense creates a
  new row (new id), and the audit entries follow it through `expenseId`. Write new entries with
  `resolveOriginalExpenseId()`, and look history up by either id.
- Reverts must be idempotent and consistent. A deletion can only be restored once, and a revert is
  refused if the result wouldn't add up (splits ≠ amount) or references people no longer in the
  group.
- Reversible deletions are undone, not confirmed: use `useUndoableDelete`
  (`src/hooks/use-undoable-delete.ts`) instead of a confirmation dialog or your own optimistic
  hiding. It handles the undo toast and double taps; the restore path must be idempotent (for
  expenses, `revertExpense`). Actions that can't be undone still ask for confirmation.

## Validation (`src/lib/validations/`)

- Reuse the primitives in `common.ts`: `idSchema`, `positiveAmountSchema` / `nonNegativeAmountSchema`
  (normalised to 2 decimals, half-up), `percentageSchema`, `dateStringSchema` (`YYYY-MM-DD`) and
  `currencySchema` (supported currencies only).
- Don't use `parseFloat` for money. Use `decimal.js`.
- Schema messages are error keys (`errorKey("amountInvalid")`), not text: `FormMessage` and
  `validationError()` translate them, and show a generic message for issues without one.
- Write invariants into the schema with `.refine` (unique split users, no self-settlement). The same
  schemas run on the client form (`zodResolver`) and in the action.

## Money and dates

- All money arithmetic uses `Decimal` (2 decimals, `ROUND_DOWN` plus deterministic penny
  distribution). Percentages must add up to exactly 100.
- Amounts converted between currencies have more than 2 decimals: round them, don't reject them.
- Never guess a rate: `convert()` throws `MissingRateError` instead of using 1:1. Convert items with
  `convertToGroup()` / `pickRates()` (that day's rate, else the latest one, flagged approximate),
  and get totals from `calculateBalances()`, which refuses when a rate is missing. Pages show the
  stale-rates warning for approximate rates and `RatesUnavailable` for missing ones, never a number.
- The rates API dates each currency separately. Parse a response with `ratesAsOf()`, and cache only
  the dates that were asked for.
- Dates and money are formatted in the UI language: pass the locale (`useLocale()`, or
  `getLocale()` in async Server Components) to `formatDay()`, `formatCurrency()` and
  `formatDateTime()`. `formattingLocale()` maps `pt` to Portugal's format.
- A "today" chosen by the user uses `todayLocalDate()`, not `new Date().toISOString()` (that gives
  the UTC day).
- Stored dates are calendar days at UTC midnight. Use the helpers in `src/lib/dates.ts`: `dayKey()`
  for the `YYYY-MM-DD` key, `formatDay()` to display (formats in UTC) and `addDays()`. Compare days
  as `YYYY-MM-DD` strings, never with local-time getters. Unit tests run with
  `TZ=America/New_York` to catch off-by-one-day bugs.

## Database safety

- **Never change `prisma/schema.prisma` or run `prisma db push` against production as part of a
  code change.** There are no migrations yet. Schema changes need their own reviewed change.
- Applying a schema change: review the SQL with
  `prisma migrate diff --from-schema <old> --to-schema prisma/schema.prisma --script`, run the
  read-only checks in `prisma/checks/` against the database (every query must return 0 rows),
  then `pnpm prisma db push`.
- Member references are group-scoped at the database level: `Expense.payer` and
  `Settlement.fromUser`/`toUser` use composite foreign keys to `GroupMember(groupId, id)`.
  `ExpenseSplit` has no `groupId`, so its users are only checked in the actions.
- New validation applies to writes only. Pages must keep rendering existing rows that predate a
  rule, as `derivePercentages()` does for old percentage expenses.

## Next.js App Router

- Server Components by default. Add `"use client"` only for interactivity, and push it down to the
  smallest component. Keep `useEffect` and `useState` to a minimum.
- Error handling: `app/global-error.tsx`, `app/not-found.tsx`, plus route-level `error.tsx`,
  `not-found.tsx` and `loading.tsx`.
- Metadata goes through the Metadata API (`metadata`, `generateMetadata`, `viewport`), never
  hand-written `<head>` tags. Group pages are private: `robots: { index: false }`.
  `robots.ts` disallows `/groups`.
- Absolute URLs come from `getSiteUrl()` (`src/lib/site-url.ts`), never from the `Host` header.
- Use `next/font`, `<Link>` and `<Image>`, and dynamic `import()` for heavy client-only libraries
  (e.g. `html5-qrcode`).
- Keep the CSP in `next.config.ts` strict. Add origins only when needed, and dev-only allowances
  behind `isDev`.
- Environment variables: `.env*` stays in git ignore. Only browser-safe values get `NEXT_PUBLIC_`.

## TypeScript

- `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` stay on. Avoid `any` and
  `as unknown as`. If you need a cast, the type is probably wrong.
- `x?: T` means "may be absent"; write `x?: T | undefined` when callers pass `undefined` (props
  from `.find()`, Zod `.optional()` output). Pass `null` to Prisma for an empty nullable column.
  Use Zod `.exactOptional()` only for data that can't carry `undefined` (JSON from the database):
  React sends `undefined` explicitly in action payloads.
- Types must match what crosses the wire: client types use `string` for `Decimal` columns
  (`*Client` types in `src/types/database.ts`).
- Use discriminated unions for results (`{ ok: true, … } | { ok: false, error }`) and narrow them,
  rather than checking optional fields.
- Use descriptive names with auxiliary verbs for booleans (`isLoading`, `hasPassword`).
- Add JSDoc to non-obvious functions and comments for complex logic (why, not what).

## Comments

- A comment says something relevant about the code as it is now: a non-obvious reason, constraint
  or gotcha. Leave it out if the code already says it.
- Don't justify alternatives that were considered, or mention what used to be there ("instead of
  …", "no longer …", "the old bug …"). History belongs in commit messages and PR descriptions.
- Keep comments short: one or two lines. Test names describe the behaviour, not a comparison.
- Every module in `src/lib/`, `src/hooks/` and `src/app/actions/` starts with a
  `/** @file … */` comment: one or two lines on what the file is responsible for. ESLint enforces
  it (`local/require-file-overview`). Components and route files don't need one.

## React and components

- Organize by feature: `components/<feature>/`, `lib/<domain>/`, `hooks/`, `types/`. Directories
  are lowercase-with-dashes.
- Use local state by default. Use context or global state only when several components share data
  (`GroupContext`). Don't add a state library for single-component state.
- Keep coupling low: presentational components take props. The parent decides where the data comes
  from.
- Use early returns and guard clauses for error conditions.
- Keep files under ~300 lines and functions under ~50 (components: treat it as a signal). Past
  that, move pure logic to `lib/<domain>/` (testable without React), state to a hook in `hooks/`,
  and repeated or self-contained UI to its own component.
- UI text comes from `src/messages/*.json` via next-intl, aria-labels included. Add each key to
  every language file.
- Make UI mobile-first and responsive with Tailwind and shadcn/ui. Keep it accessible
  (`jsx-a11y` runs through `eslint-config-next`).

## Testing and checks

- Unit tests sit next to the code as `*.test.ts` (Vitest). Any change to splitting, balances,
  conversion or validation needs a test.
- Integration tests (`src/**/*.int.test.ts`, `pnpm test:integration`) call server actions directly
  against a real Postgres, with Next's request APIs mocked in `test/integration-setup.ts` and
  `actAsDevice()` to act as different browsers. Every access or scoping rule in an action needs one:
  these are attacks that skip the UI.
- End-to-end tests (`e2e/*.spec.ts`, Playwright) drive the real UI against a production build and a
  throwaway Postgres (`DATABASE_ADAPTER=pg`). Cover user-visible flows that broke or could break:
  splits, settle-up, undo, access control. Select elements by role and accessible name, so a test
  failing to find a field usually means a missing label.
- Before pushing, run `pnpm typecheck && pnpm lint && pnpm knip && pnpm test && pnpm build`.
  `knip` fails on unused files, exports and dependencies: delete them, or drop the `export` when
  only the file itself uses it. `src/components/ui/` (shadcn) is ignored. Pre-commit runs
  format, lint and tests. CI (`.github/workflows/ci.yml`) runs all of them on every PR and on `main`.
- Before production, follow the checklist: Lighthouse in incognito, Core Web Vitals and bundle
  size for new dependencies.
