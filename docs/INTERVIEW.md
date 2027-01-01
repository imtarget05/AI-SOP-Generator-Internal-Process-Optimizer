# Interview notes

## Why model prerequisites as a graph?

An ordered list cannot express parallel work or explain which later steps are affected by an edit. Step IDs and prerequisite edges represent a directed graph. A topological sort rejects cycles and gives a stable valid execution order; reverse traversal from changed nodes identifies downstream work that may need review.

## How is stale approval prevented?

The API canonicalizes the full JSON revision, computes a SHA-256 digest, and issues a short-lived HMAC-SHA256 token over that digest and an expiry. Save recomputes the digest and verifies the HMAC before any external write. Editing after the UI acknowledgment clears the client token, and a stale or modified server request receives HTTP 409.

## What does this not prove?

The token is not an authenticated person's approval and is not single-use. The service has no organization identity boundary or durable approval log. A caller able to invoke both public endpoints can request a token and save; durable authorization, identity, replay prevention, and idempotency are follow-up work. Integration success also remains unverified offline.
