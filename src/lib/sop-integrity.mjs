import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const APPROVAL_TTL_MS = 30 * 60 * 1000;

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function validateSOPGraph(steps) {
  if (!Array.isArray(steps) || steps.length === 0 || steps.length > 20) {
    return { valid: false, errors: ["SOP must contain between 1 and 20 steps"], topologicalOrder: [] };
  }

  const errors = [];
  const byId = new Map();
  for (const step of steps) {
    if (!step || !Number.isSafeInteger(step.id) || step.id < 1) {
      errors.push("step IDs must be positive safe integers");
      continue;
    }
    if (byId.has(step.id)) errors.push(`duplicate step ID ${step.id}`);
    byId.set(step.id, step);
  }

  if (errors.length > 0) return { valid: false, errors, topologicalOrder: [] };

  const indegree = new Map([...byId.keys()].map((id) => [id, 0]));
  const dependents = new Map([...byId.keys()].map((id) => [id, []]));
  for (const step of byId.values()) {
    const dependencies = step.dependsOn ?? [];
    if (!Array.isArray(dependencies) || dependencies.length > byId.size) {
      errors.push(`step ${step.id} has an invalid dependency list`);
      continue;
    }
    const unique = new Set();
    for (const dependencyId of dependencies) {
      if (!Number.isSafeInteger(dependencyId) || !byId.has(dependencyId)) {
        errors.push(`step ${step.id} depends on missing or invalid step ${dependencyId}`);
        continue;
      }
      if (dependencyId === step.id) {
        errors.push(`step ${step.id} cannot depend on itself`);
        continue;
      }
      if (unique.has(dependencyId)) {
        errors.push(`step ${step.id} repeats dependency ${dependencyId}`);
        continue;
      }
      unique.add(dependencyId);
      indegree.set(step.id, indegree.get(step.id) + 1);
      dependents.get(dependencyId).push(step.id);
    }
  }

  if (errors.length > 0) return { valid: false, errors, topologicalOrder: [] };

  const ready = [...indegree.entries()]
    .filter(([, count]) => count === 0)
    .map(([id]) => id)
    .sort((left, right) => left - right);
  const topologicalOrder = [];
  while (ready.length > 0) {
    const id = ready.shift();
    topologicalOrder.push(id);
    for (const dependentId of dependents.get(id)) {
      const count = indegree.get(dependentId) - 1;
      indegree.set(dependentId, count);
      if (count === 0) {
        ready.push(dependentId);
        ready.sort((left, right) => left - right);
      }
    }
  }

  if (topologicalOrder.length !== byId.size) {
    const cyclic = [...indegree.entries()]
      .filter(([, count]) => count > 0)
      .map(([id]) => id)
      .sort((left, right) => left - right);
    errors.push(`dependency cycle detected involving steps ${cyclic.join(", ")}`);
  }

  return { valid: errors.length === 0, errors, topologicalOrder };
}

export function getImpactedStepIds(steps, changedStepIds) {
  const graph = validateSOPGraph(steps);
  if (!graph.valid) throw new Error(graph.errors.join("; "));
  const byId = new Map(steps.map((step) => [step.id, step]));
  const impacted = new Set();
  const pending = [...changedStepIds];
  while (pending.length > 0) {
    const id = pending.pop();
    if (!byId.has(id)) throw new Error(`unknown changed step ${id}`);
    if (impacted.has(id)) continue;
    impacted.add(id);
    for (const step of steps) {
      if ((step.dependsOn ?? []).includes(id)) pending.push(step.id);
    }
  }
  return [...impacted].sort((left, right) => left - right);
}

export function createSOPRevisionHash(sop) {
  return createHash("sha256").update(stableJson(sop)).digest("hex");
}

function approvalSecretIsValid(secret) {
  return typeof secret === "string" && Buffer.byteLength(secret, "utf8") >= 32;
}

export function issueSOPActorToken(subject, organizationId, secret, now = Date.now()) {
  if (!approvalSecretIsValid(secret)) {
    throw new Error("SOP_AUTH_SECRET must be configured with at least 32 bytes");
  }
  if (!subject || !organizationId) {
    throw new Error("actor subject and organizationId are required");
  }
  const payload = Buffer.from(JSON.stringify({
    subject,
    organizationId,
    expiresAt: now + APPROVAL_TTL_MS,
  })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifySOPActorToken(token, secret, now = Date.now()) {
  if (!approvalSecretIsValid(secret) || typeof token !== "string") return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  let claims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    !claims ||
    typeof claims !== "object" ||
    Array.isArray(claims) ||
    typeof claims.subject !== "string" ||
    !claims.subject ||
    typeof claims.organizationId !== "string" ||
    !claims.organizationId ||
    !Number.isSafeInteger(claims.expiresAt) ||
    claims.expiresAt <= now
  ) {
    return null;
  }
  const expected = createHmac("sha256", secret).update(payload).digest();
  let provided;
  try {
    provided = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  return provided.length === expected.length && timingSafeEqual(provided, expected)
    ? { subject: claims.subject, organizationId: claims.organizationId }
    : null;
}

export function issueSOPApproval(sop, secret, now = Date.now(), actor = null) {
  if (!approvalSecretIsValid(secret)) {
    throw new Error("SOP_APPROVAL_SECRET must be configured with at least 32 bytes");
  }
  const revisionHash = createSOPRevisionHash(sop);
  const expiresAt = now + APPROVAL_TTL_MS;
  const payload = Buffer.from(JSON.stringify({
    revisionHash,
    expiresAt,
    ...(actor ? { actorId: actor.subject, organizationId: actor.organizationId } : {}),
  })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return { revisionHash, expiresAt, approvalToken: `${payload}.${signature}` };
}

export function verifySOPApproval(sop, token, secret, now = Date.now(), actor = null) {
  if (!approvalSecretIsValid(secret) || typeof token !== "string") return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;

  let claims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return false;
  }
  if (!claims || typeof claims !== "object" || Array.isArray(claims)) return false;
  if (
    typeof claims.revisionHash !== "string" ||
    !Number.isSafeInteger(claims.expiresAt) ||
    claims.expiresAt <= now ||
    claims.revisionHash !== createSOPRevisionHash(sop)
  ) {
    return false;
  }
  if (
    actor &&
    (claims.actorId !== actor.subject || claims.organizationId !== actor.organizationId)
  ) {
    return false;
  }

  const expected = createHmac("sha256", secret).update(payload).digest();
  let provided;
  try {
    provided = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export class SOPIdempotencyConflictError extends Error {}

export class SOPIdempotencyInFlightError extends Error {}

function readIdempotencyStore(storePath) {
  if (!existsSync(storePath)) return {};
  const parsed = JSON.parse(readFileSync(storePath, "utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("SOP idempotency store is malformed");
  }
  return parsed;
}

function writeIdempotencyStore(storePath, store) {
  mkdirSync(dirname(storePath), { recursive: true });
  const temporaryPath = `${storePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify(store), { mode: 0o600 });
  renameSync(temporaryPath, storePath);
}

function withIdempotencyLock(storePath, operation) {
  const lockPath = `${storePath}.lock`;
  mkdirSync(dirname(storePath), { recursive: true });
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      mkdirSync(lockPath);
      try {
        return operation();
      } finally {
        rmSync(lockPath, { recursive: true, force: true });
      }
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  throw new SOPIdempotencyInFlightError("SOP idempotency store is locked");
}

export function claimSOPIdempotency(key, fingerprint, storePath) {
  if (typeof key !== "string" || key.trim().length === 0) {
    throw new Error("Idempotency-Key is required");
  }
  if (typeof fingerprint !== "string" || fingerprint.length === 0) {
    throw new Error("idempotency fingerprint is required");
  }
  return withIdempotencyLock(storePath, () => {
    const store = readIdempotencyStore(storePath);
    const existing = store[key];
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new SOPIdempotencyConflictError("Idempotency-Key was used for a different request");
      }
      if (existing.status === "completed") return { replay: true, response: existing.response };
      throw new SOPIdempotencyInFlightError("SOP save is already in progress");
    }
    store[key] = { fingerprint, status: "in_progress", createdAt: Date.now() };
    writeIdempotencyStore(storePath, store);
    return { replay: false, response: null };
  });
}

export function completeSOPIdempotency(key, response, storePath) {
  withIdempotencyLock(storePath, () => {
    const store = readIdempotencyStore(storePath);
    if (!store[key]) throw new Error("SOP idempotency claim does not exist");
    store[key] = { ...store[key], status: "completed", response };
    writeIdempotencyStore(storePath, store);
  });
}

export function abandonSOPIdempotency(key, storePath) {
  withIdempotencyLock(storePath, () => {
    const store = readIdempotencyStore(storePath);
    delete store[key];
    writeIdempotencyStore(storePath, store);
  });
}
