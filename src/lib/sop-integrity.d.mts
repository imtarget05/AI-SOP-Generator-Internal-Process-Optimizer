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
export function issueSOPApproval(
  sop: unknown,
  secret: string,
  now?: number,
): { revisionHash: string; expiresAt: number; approvalToken: string };
export function verifySOPApproval(sop: unknown, token: unknown, secret: string, now?: number): boolean;
