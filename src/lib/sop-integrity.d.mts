export interface SOPGraphStep {
  id: number;
  dependsOn?: number[];
}

export interface SOPGraphResult {
  valid: boolean;
  errors: string[];
  topologicalOrder: number[];
}

export function validateSOPGraph(steps: unknown): SOPGraphResult;
export function getImpactedStepIds(steps: SOPGraphStep[], changedStepIds: number[]): number[];
export function createSOPRevisionHash(sop: unknown): string;
export interface SOPActor {
  subject: string;
  organizationId: string;
}
export function issueSOPActorToken(
  subject: string,
  organizationId: string,
  secret: string,
  now?: number,
): string;
export function verifySOPActorToken(
  token: unknown,
  secret: string,
  now?: number,
): SOPActor | null;
export function issueSOPApproval(
  sop: unknown,
  secret: string,
  now?: number,
  actor?: SOPActor | null,
): { revisionHash: string; expiresAt: number; approvalToken: string };
export function verifySOPApproval(
  sop: unknown,
  token: unknown,
  secret: string,
  now?: number,
  actor?: SOPActor | null,
): boolean;
export class SOPIdempotencyConflictError extends Error {}
export class SOPIdempotencyInFlightError extends Error {}
export function claimSOPIdempotency(
  key: string,
  fingerprint: string,
  storePath: string,
): { replay: boolean; response: unknown };
export function completeSOPIdempotency(
  key: string,
  response: unknown,
  storePath: string,
): void;
export function abandonSOPIdempotency(key: string, storePath: string): void;
