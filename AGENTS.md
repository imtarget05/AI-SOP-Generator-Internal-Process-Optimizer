# Repository guidance

- Use Node.js 20.9 or newer and `npm ci` to install the locked dependencies.
- Run `npm run lint`, `npm run test:integrity`, and `npm run build` for application changes. `node scripts/smoke-api.mjs` exercises the localhost API without external integrations.
- Keep graph validation shared between API and UI-facing validation; reject cyclic, missing, duplicate, or self-referential dependencies.
- Treat the approval token as a short-lived revision-integrity acknowledgment only. It is not authenticated identity, organization authorization, durable approval state, or an idempotency key.
- Never add credentials or live customer process data to the repository. Use synthetic input and the offline demo mode for local tests.
- Document which external integration paths were actually tested; do not describe the demo as a successful provider or storage integration.
