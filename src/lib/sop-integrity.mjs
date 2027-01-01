import { createHash, createHmac, timingSafeEqual } from "node:crypto";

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

export function issueSOPApproval(sop, secret, now = Date.now()) {
  if (!approvalSecretIsValid(secret)) {
    throw new Error("SOP_APPROVAL_SECRET must be configured with at least 32 bytes");
  }
  const revisionHash = createSOPRevisionHash(sop);
  const expiresAt = now + APPROVAL_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ revisionHash, expiresAt })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return { revisionHash, expiresAt, approvalToken: `${payload}.${signature}` };
}

export function verifySOPApproval(sop, token, secret, now = Date.now()) {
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

  const expected = createHmac("sha256", secret).update(payload).digest();
  let provided;
  try {
    provided = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}
