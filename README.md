# AI SOP Generator

An engineering prototype that turns a process description into an editable Standard Operating Procedure (SOP), represents step prerequisites as a validated dependency graph, and optionally writes the result to Notion and Google Sheets.

> **Status:** Prototype, not production-ready. Authentication, organization isolation, durable approvals, idempotent external writes, and live integration verification remain outstanding.

## Engineering focus

The portfolio case for this repository is dependency-aware procedure editing and revision integrity:

- SOP steps can declare prerequisite step IDs in the editor.
- Shared validation rejects missing, duplicate, self-referential, or cyclic dependencies and supports deterministic topological ordering.
- A graph helper computes all downstream steps affected by a changed step.
- The user explicitly acknowledges the displayed revision before saving. The server signs a short-lived token bound to the exact SOP content and rejects stale or modified revisions.

The acknowledgment token is not authenticated approval. It does not identify a person, enforce organization access, create a durable audit record, or prevent replay until expiry.

## Architecture

```mermaid
flowchart LR
  UI[Next.js editor] --> GEN[POST /api/generate]
  GEN --> LLM[Configured language model or offline demo]
  UI --> GRAPH[Dependency editor and validation]
  UI --> ACK[POST /api/approve]
  ACK --> SIGN[HMAC of canonical revision and expiry]
  UI --> SAVE[POST /api/save]
  SAVE --> VERIFY[Verify signature and current revision]
  VERIFY --> NOTION[Notion, when configured]
  NOTION --> SHEETS[Google Sheets log, when configured]
```

Graph and token logic live in `src/lib/sop-integrity.mjs`; request-level SOP validation is in `src/lib/validation.ts`. The API refuses to save if the submitted content differs from the acknowledged revision.

## Local setup

Requirements: Node.js 20.9 or newer.

```bash
npm ci
cp .env.example .env.local
```

Set `SOP_APPROVAL_SECRET` in `.env.local` to a random secret of at least 32 bytes. For example, generate one locally with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Then run:

```bash
npm run dev
```

Without AI provider credentials, generation uses the application's demo path. With no Notion configuration, save returns an explicit non-persisting demo result. Never put real credentials in source control.

## Verification

```bash
npm run lint
npm run test:integrity
npm run build
node scripts/smoke-api.mjs
```

The API smoke starts a localhost server, disables provider and storage credentials, and uses a test-only signing key. It checks malformed input, graph-cycle rejection, valid acknowledgment, stale and tampered revision rejection, and the offline demo save. Exact results are in [`docs/EVIDENCE.md`](docs/EVIDENCE.md) and [`docs/evidence/`](docs/evidence/).

## Security and integration boundaries

- Configure `SOP_APPROVAL_SECRET` using a protected environment variable. The server returns HTTP 503 when it is absent or too short.
- The approval route is not an identity provider. A caller able to invoke it can acknowledge content; add authentication and organization-scoped authorization before relying on approvals.
- Tokens are stateless and expire after 30 minutes. Saves are not durably idempotent; external retries can create duplicate effects.
- Provider/storage credentials are not used in the offline smoke. No live Anthropic, Notion, or Google Sheets integration result is claimed.
- Review dependency updates and advisories before any deployment.
- The current Next.js ESLint plugin tree does not accept ESLint 10; the compatible ESLint 9.39.5 release is flagged unsupported. See [`docs/EVIDENCE.md`](docs/EVIDENCE.md).

## Project notes

- [Case study](docs/CASE_STUDY.md)
- [Interview notes](docs/INTERVIEW.md)
- [Evidence and limitations](docs/EVIDENCE.md)
- [Engineering handoff](docs/HANDOFF.md)
- [Original contributions](ORIGINAL_CONTRIBUTIONS.md)
- [User guide](docs/USER_GUIDE.md)

The codebase uses existing Next.js/React and provider SDK dependencies. The graph and revision-integrity implementation in this case study uses Node.js standard-library crypto and includes no copied external OSS implementation.
