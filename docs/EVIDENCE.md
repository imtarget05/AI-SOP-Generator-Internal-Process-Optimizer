# Verification evidence

## Environment and scope

All checks below used the local checkout and synthetic inputs. The API smoke explicitly disables provider and storage credentials and uses a test-only signing key. It performs no external writes.

## Commands

| Command | Result |
| --- | --- |
| `npm ci` | Passed; installed the locked dependency tree and reported 0 vulnerabilities. npm emitted deprecation warnings for `node-domexception` and ESLint 9.39.5. |
| `npm run lint` | Passed |
| `npm run test:integrity` | 4 test groups passed: 30 deterministic DAGs, 30 generated cycles, 30 impact-set comparisons, and revision-token edge cases |
| `npm run build` | Passed; Next.js 16.5.3 production build and TypeScript check |
| `npm run test:integrity` (authenticated/tenant/idempotency slice) | 7 test groups passed, including actor tenant fencing and durable replay/conflict claims |
| `node scripts/smoke-api.mjs` | Passed 11 localhost HTTP assertions |
| `npm audit` | Passed; 0 dependency vulnerabilities reported |
| `git diff --cached --check -- . ':(exclude)docs/evidence/*.log'` | Passed for source and documentation. Raw command logs are excluded from whitespace checks so their original terminal output remains unchanged. |

Raw command output is retained in [`evidence/`](evidence/): `install.log`, `lint.log`, `integrity-tests.log`, `build.log`, `http-smoke.log`, and `dependency-audit-full.log`.

## HTTP smoke coverage

Malformed JSON, wrong field types, oversized generation input, valid offline generation, malformed and duplicate steps, cyclic dependencies, valid revision acknowledgment, stale revision, token tampering, and non-persisting demo save.

## Authenticated approval and durable idempotency local smoke

The local Next server was run with test-only `SOP_AUTH_SECRET`,
`SOP_APPROVAL_SECRET`, and a temporary `SOP_IDEMPOTENCY_STORE`. Synthetic actor
tokens were issued for `org-a`. The approve endpoint returned an actor-bound
approval token; save returned 200 in demo mode; repeating the identical request
with the same idempotency key returned the stored response; and a save using the
same approval token from `org-b` was rejected with HTTP 409. No external
provider, storage, customer data, or live organization was used.

This local fixture proves the route wiring and persistent JSON claim/replay
behavior only. It does not prove a production identity provider, distributed
locking, database durability, Notion/Sheets retry semantics, or real tenant
administration.

Raw terminal transcript: [`evidence/authenticated-approval-idempotency-smoke.txt`](evidence/authenticated-approval-idempotency-smoke.txt).

## Not established

The localhost smoke does not verify Anthropic, Notion, or Google Sheets integration, a production identity provider, database-backed distributed locking, external retry behavior, or production performance. The authenticated local fixture does verify actor/tenant-bound approval and file-backed idempotency claim/replay behavior in the local process environment.

The current Next ESLint plugin tree has peer ranges that exclude ESLint 10. The compatible ESLint 9.39.5 release is flagged as unsupported by npm; an attempted ESLint 10 install produced an invalid `npm ls` peer tree and was not retained. Revisit this when the Next plugin dependency graph supports a maintained ESLint release.
