import type { EditableSOP, SOPInput } from "../types/sop";
import { validateSOPGraph } from "./sop-integrity.mjs";

const categories = new Set(["Vận hành", "Kinh doanh", "Kỹ thuật", "HR & Nhân sự", "Tài chính", "Marketing", "Khách hàng", "Khác"]);
const statuses = new Set(["Draft", "Active", "Archived"]);
const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number, min = 1): v is string => typeof v === "string" && v.trim().length >= min && v.length <= max;
const strings = (v: unknown, max = 20): v is string[] => Array.isArray(v) && v.length <= max && v.every(x => str(x, 1000, 0));
export function isSOPInput(v: unknown): v is SOPInput {
  return record(v) && str(v.rawDescription, 12000, 20) && str(v.createdBy, 200) && str(v.department, 200, 0) && (v.language === "vi" || v.language === "en");
}
export function isEditableSOP(v: unknown): v is EditableSOP {
  if (!record(v) || !str(v.title, 200) || !str(v.category, 50) || !categories.has(v.category) || !str(v.status, 50) || !statuses.has(v.status)) return false;
  if (!str(v.department, 200, 0) || !str(v.owner, 200) || !str(v.purpose, 2000) || !str(v.scope, 2000) || !str(v.version, 30) || !str(v.createdBy, 200) || !str(v.rawInput, 12000, 20)) return false;
  if (!str(v.reviewDate, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(v.reviewDate) || !Number.isFinite(Date.parse(v.reviewDate)) || new Date(v.reviewDate).toISOString().slice(0,10) !== v.reviewDate || !str(v.createdAt, 50) || !Number.isFinite(Date.parse(v.createdAt))) return false;
  if (!strings(v.tags) || !strings(v.risks) || !strings(v.references) || !Array.isArray(v.steps) || !v.steps.length || v.steps.length > 20) return false;
  const ids = new Set<number>();
  const validSteps = v.steps.every(s => {
    if (!record(s) || typeof s.id !== "number" || !Number.isSafeInteger(s.id) || s.id < 1 || ids.has(s.id)) return false;
    ids.add(s.id);
    return str(s.title, 200) && str(s.description, 2000) && str(s.responsible, 200) && str(s.timeEstimate, 100) && strings(s.checklist) && (s.notes == null || str(s.notes, 1000, 0)) && (s.dependsOn == null || (Array.isArray(s.dependsOn) && s.dependsOn.length <= 20 && s.dependsOn.every(id => typeof id === "number" && Number.isSafeInteger(id))));
  });
  return validSteps && validateSOPGraph(v.steps).valid;
}
