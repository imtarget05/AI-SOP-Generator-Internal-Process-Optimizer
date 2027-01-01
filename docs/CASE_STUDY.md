# Case study: dependency-aware SOP revisions

## Problem

An SOP can list steps without representing which tasks depend on others. That makes ordering errors and downstream review scope difficult to detect when a step changes. Separately, an edited document can differ from the version a user thought they had reviewed.

## Solution

Each SOP step can declare prerequisite step IDs. Shared validation rejects malformed IDs, duplicate/self/missing dependencies, and cycles, and produces a deterministic topological order. `getImpactedStepIds` computes the transitive downstream set for changed steps. The editable preview exposes prerequisite selection and the Notion rendering includes those links.

Before save, the UI asks the user to acknowledge the current revision. The server signs a short-lived token containing the canonical content hash and expiry. The save endpoint verifies the signature and recomputes the hash, rejecting modified or expired revisions with HTTP 409. This is a revision-integrity check and an explicit UI step, not authenticated approval.

## Trade-offs

- The graph remains embedded in the SOP, so no additional graph service or schema is required.
- Stable topological ordering makes output reproducible and tests assert prerequisite ordering.
- The signed token is stateless and expires after 30 minutes. Statelessness avoids a database dependency but allows replay until expiry; there is no durable approval or idempotency record.
- A signing key protects token integrity, not user identity. The public endpoint does not establish who clicked acknowledge.

## Evidence

The test suite checks 30 deterministic valid DAGs, 30 generated cycles, exact downstream impact sets for 30 DAGs, and token binding/expiry/tampering. The localhost smoke also sends a cycle, a changed revision, a tampered token, and a valid offline demo save. Exact command output is retained in [`EVIDENCE.md`](EVIDENCE.md) and `docs/evidence/`.

## Limitations

Authentication, organization isolation, durable single-use approvals, idempotent external writes, and mocked live-provider integration tests are not implemented. The smoke uses synthetic data and does not contact Anthropic, Notion, or Google. Do not treat this prototype as production-ready.
