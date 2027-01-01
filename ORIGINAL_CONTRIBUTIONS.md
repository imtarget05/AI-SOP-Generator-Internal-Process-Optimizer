# Original contributions

This feature slice was developed with AI assistance on branch `feat/sop-validation-reliability`; review the source and tests for the implementation details.

- Added dependency graph validation, deterministic topological ordering, and transitive downstream impact calculation using the Node.js standard library only.
- Added expiring HMAC-SHA256 acknowledgment tokens bound to a canonical SHA-256 hash of the full submitted SOP revision. Editing the preview clears the browser-held acknowledgment; the save API also rejects stale or modified content.
- Added deterministic generated-graph tests and localhost HTTP coverage for cyclic input, revision changes, token tampering, and offline save behavior.
- Updated the preview to edit step prerequisites and the Notion page representation to include them.

The existing Next.js application and external API integrations predate this change. No external OSS implementation was copied for this feature. The acknowledgment mechanism does not authenticate a person, enforce organization access, store an audit record, or prevent replay after successful save.
