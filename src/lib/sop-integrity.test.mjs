import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  abandonSOPIdempotency,
  claimSOPIdempotency,
  completeSOPIdempotency,
  createSOPRevisionHash,
  getImpactedStepIds,
  issueSOPActorToken,
  issueSOPApproval,
  SOPIdempotencyConflictError,
  validateSOPGraph,
  verifySOPActorToken,
  verifySOPApproval,
} from "./sop-integrity.mjs";

const SECRET = "offline-test-only-secret-with-at-least-32-bytes";

function makeDag(seed) {
  const count = 4 + (seed % 8);
  const steps = [];
  let state = seed + 1;
  for (let id = 1; id <= count; id += 1) {
    const dependsOn = [];
    for (let priorId = 1; priorId < id; priorId += 1) {
      state = (state * 48271) % 2147483647;
      if (state % 5 === 0) dependsOn.push(priorId);
    }
    steps.push({ id, dependsOn });
  }
  return steps;
}

function referenceImpactSet(steps, changedIds) {
  const impacted = new Set(changedIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const step of steps) {
      if (!impacted.has(step.id) && (step.dependsOn ?? []).some((id) => impacted.has(id))) {
        impacted.add(step.id);
        changed = true;
      }
    }
  }
  return [...impacted].sort((a, b) => a - b);
}

test("validates 30 deterministic DAGs and returns valid topological orders", () => {
  for (let seed = 0; seed < 30; seed += 1) {
    const steps = makeDag(seed);
    const result = validateSOPGraph(steps);
    assert.equal(result.valid, true, `seed ${seed}: ${result.errors.join(", ")}`);
    assert.equal(result.topologicalOrder.length, steps.length);
    const position = new Map(result.topologicalOrder.map((id, index) => [id, index]));
    for (const step of steps) {
      for (const dependencyId of step.dependsOn) {
        assert.ok(position.get(dependencyId) < position.get(step.id), `seed ${seed}`);
      }
    }
  }
});

test("rejects 30 deterministic cycles and invalid dependency graphs", () => {
  for (let seed = 0; seed < 30; seed += 1) {
    const steps = makeDag(seed);
    const count = steps.length;
    steps[0].dependsOn = [count];
    steps[count - 1].dependsOn = [...new Set([...(steps[count - 1].dependsOn ?? []), 1])];
    assert.equal(validateSOPGraph(steps).valid, false, `cycle seed ${seed}`);
  }
  assert.equal(validateSOPGraph([{ id: 1, dependsOn: [1] }]).valid, false);
  assert.equal(validateSOPGraph([{ id: 1, dependsOn: [2] }]).valid, false);
  assert.equal(validateSOPGraph([{ id: 1 }, { id: 1 }]).valid, false);
  assert.equal(validateSOPGraph([{ id: 1, dependsOn: [1, 1] }]).valid, false);
});

test("returns exact transitive impact sets for 30 deterministic DAGs", () => {
  for (let seed = 0; seed < 30; seed += 1) {
    const steps = makeDag(seed);
    const changedIds = [1 + (seed % steps.length)];
    assert.deepEqual(
      getImpactedStepIds(steps, changedIds),
      referenceImpactSet(steps, changedIds),
      `seed ${seed}`,
    );
  }
  assert.throws(() => getImpactedStepIds([{ id: 1 }], [2]), /unknown changed step/);
});

test("approval is signed, expires, and is bound to the exact SOP revision", () => {
  const sop = { title: "Test", steps: [{ id: 1, dependsOn: [] }] };
  const issued = issueSOPApproval(sop, SECRET, 1000);
  assert.equal(verifySOPApproval(sop, issued.approvalToken, SECRET, 1001), true);
  assert.equal(
    verifySOPApproval({ ...sop, title: "Edited" }, issued.approvalToken, SECRET, 1001),
    false,
  );
  assert.equal(verifySOPApproval(sop, `${issued.approvalToken}tampered`, SECRET, 1001), false);
  assert.equal(verifySOPApproval(sop, issued.approvalToken, SECRET, issued.expiresAt), false);
  const nullClaims = Buffer.from("null").toString("base64url");
  const nullSignature = createHmac("sha256", SECRET).update(nullClaims).digest("base64url");
  assert.equal(verifySOPApproval(sop, `${nullClaims}.${nullSignature}`, SECRET, 1001), false);
  assert.notEqual(createSOPRevisionHash(sop), createSOPRevisionHash({ ...sop, title: "Edited" }));
  assert.throws(() => issueSOPApproval(sop, "short"), /at least 32 bytes/);
});

test("actor approval tokens fence tenant and actor identity", () => {
  const sop = { title: "Test", steps: [{ id: 1, dependsOn: [] }] };
  const actor = { subject: "user-1", organizationId: "org-a" };
  const token = issueSOPActorToken(actor.subject, actor.organizationId, SECRET, 1000);
  assert.deepEqual(verifySOPActorToken(token, SECRET, 1001), actor);
  assert.equal(verifySOPActorToken(token, SECRET, 1000 + 30 * 60 * 1000), null);
  const approval = issueSOPApproval(sop, SECRET, 1000, actor);
  assert.equal(verifySOPApproval(sop, approval.approvalToken, SECRET, 1001, actor), true);
  assert.equal(
    verifySOPApproval(
      sop,
      approval.approvalToken,
      SECRET,
      1001,
      { subject: "user-1", organizationId: "org-b" },
    ),
    false,
  );
});

test("durable idempotency replays exact saves and rejects conflicting fingerprints", () => {
  const directory = mkdtempSync(join(tmpdir(), "sop-idempotency-"));
  const storePath = join(directory, "idempotency.json");
  try {
    const first = claimSOPIdempotency("save-1", "fingerprint-a", storePath);
    assert.equal(first.replay, false);
    completeSOPIdempotency("save-1", { success: true, mode: "demo" }, storePath);
    assert.deepEqual(claimSOPIdempotency("save-1", "fingerprint-a", storePath), {
      replay: true,
      response: { success: true, mode: "demo" },
    });
    assert.throws(
      () => claimSOPIdempotency("save-1", "fingerprint-b", storePath),
      SOPIdempotencyConflictError,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("abandoned idempotency claims can be retried", () => {
  const directory = mkdtempSync(join(tmpdir(), "sop-idempotency-"));
  const storePath = join(directory, "idempotency.json");
  try {
    claimSOPIdempotency("save-2", "fingerprint-a", storePath);
    abandonSOPIdempotency("save-2", storePath);
    assert.equal(claimSOPIdempotency("save-2", "fingerprint-a", storePath).replay, false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
