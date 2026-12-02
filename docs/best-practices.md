# Best practices

Rules for working on split-weiss. They come from the
[Next.js production checklist](https://nextjs.org/docs/app/guides/production-checklist), general
Next.js + TypeScript practice, and bugs already fixed in this codebase. When a rule here conflicts
with what you'd do by default, follow this file.

## Server actions (`src/app/actions/`)

Every mutation is a server action, and every action does all of the following, in this order:

1. **Validate** the input with a Zod schema from `src/lib/validations/` (`safeParse`, return the
   first issue's message).
2. **Authorize** with `canAccessGroup(groupId)`. Never rely on the layout or the page having checked
   it — actions are public POST endpoints.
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
7. **Revalidate** with `revalidateGroupPages(groupId)`. The action response then carries the
   refreshed page, so **clients must not also call `router.refresh()`** (it renders the route twice).
8. **Return `ActionResult<T>` with ids or small DTOs, never DB rows.** Rows can carry secrets
   (`passwordHash`) and Prisma `Decimal`s that reach the client typed wrongly.
9. **Errors:** throw `UserFacingError` (`src/lib/errors.ts`) for messages meant for the user. In a
   `catch`, return `toActionErrorMessage(e, fallback, context)` — never `e.message`, which can leak
   database internals.

Also:

- Don't write cookies from an action unless needed: a cookie write re-renders the whole route.
  Actions run one at a time per client, so a slow one also delays the next submission.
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

## Validation (`src/lib/validations/`)

- Reuse the primitives in `common.ts`: `idSchema`, `positiveAmountSchema` / `nonNegativeAmountSchema`
  (normalised to 2 decimals, half-up), `percentageSchema`, `dateStringSchema` (`YYYY-MM-DD`) and
  `currencySchema` (supported currencies only).
- Don't use `parseFloat` for money. Use `decimal.js`.
- Write invariants into the schema with `.refine` (unique split users, no self-settlement). The same
  schemas run on the client form (`zodResolver`) and in the action.

## Money and dates

- All money arithmetic uses `Decimal` (2 decimals, `ROUND_DOWN` plus deterministic penny
  distribution). Percentages must add up to exactly 100.
- Amounts converted between currencies have more than 2 decimals: round them, don't reject them.
- A "today" chosen by the user uses `todayLocalDate()`, not `new Date().toISOString()` (that gives
  the UTC day).

## Database safety

- **Never change `prisma/schema.prisma` or run `prisma db push` against production as part of a
  code change.** There are no migrations yet. Schema changes need their own reviewed change.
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

- `strict` and `noUncheckedIndexedAccess` stay on. Avoid `any` and `as unknown as`. If you need a
  cast, the type is probably wrong.
- Types must match what crosses the wire: client types use `string` for `Decimal` columns
  (`*Client` types in `src/types/database.ts`).
- Use discriminated unions for results (`{ ok: true, … } | { ok: false, error }`) and narrow them,
  rather than checking optional fields.
- Use descriptive names with auxiliary verbs for booleans (`isLoading`, `hasPassword`).
- Add JSDoc to non-obvious functions and comments for complex logic (why, not what).

## React and components

- Organize by feature: `components/<feature>/`, `lib/<domain>/`, `hooks/`, `types/`. Directories
  are lowercase-with-dashes.
- Use local state by default. Use context or global state only when several components share data
  (`GroupContext`). Don't add a state library for single-component state.
- Keep coupling low: presentational components take props. The parent decides where the data comes
  from.
- Use early returns and guard clauses for error conditions.
- Make UI mobile-first and responsive with Tailwind and shadcn/ui. Keep it accessible
  (`jsx-a11y` runs through `eslint-config-next`).

## Testing and checks

- Unit tests sit next to the code as `*.test.ts` (Vitest). Any change to splitting, balances,
  conversion or validation needs a test.
- Before pushing, run `pnpm typecheck && pnpm lint && pnpm test && pnpm build`. Pre-commit runs
  format, lint and tests.
- Before production, follow the checklist: Lighthouse in incognito, Core Web Vitals and bundle
  size for new dependencies.
