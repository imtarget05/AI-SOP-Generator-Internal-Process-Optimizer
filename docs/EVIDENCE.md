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
| `node scripts/smoke-api.mjs` | Passed 11 localhost HTTP assertions |
| `npm audit` | Passed; 0 dependency vulnerabilities reported |
| `git diff --cached --check -- . ':(exclude)docs/evidence/*.log'` | Passed for source and documentation. Raw command logs are excluded from whitespace checks so their original terminal output remains unchanged. |

Raw command output is retained in [`evidence/`](evidence/): `install.log`, `lint.log`, `integrity-tests.log`, `build.log`, `http-smoke.log`, and `dependency-audit-full.log`.

## HTTP smoke coverage

Malformed JSON, wrong field types, oversized generation input, valid offline generation, malformed and duplicate steps, cyclic dependencies, valid revision acknowledgment, stale revision, token tampering, and non-persisting demo save.

## Not established

The localhost smoke does not verify Anthropic, Notion, or Google Sheets integration, multi-tenant access control, authenticated human approval, durable idempotency, external retry behavior, or production performance. Do not infer these from the successful offline build and smoke.

The current Next ESLint plugin tree has peer ranges that exclude ESLint 10. The compatible ESLint 9.39.5 release is flagged as unsupported by npm; an attempted ESLint 10 install produced an invalid `npm ls` peer tree and was not retained. Revisit this when the Next plugin dependency graph supports a maintained ESLint release.
