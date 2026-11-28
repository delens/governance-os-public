import { createSeed } from "../seed";
import type { ModelState } from "../types";

/** What the public diagnostic (/try) keeps for a person until they sign in. */
export interface DiagnosticPayload {
  answers: Record<string, number>;
  notes?: Record<string, string>;
  confidence?: Record<string, "low" | "medium" | "high">;
}

/** Build the person's own model from diagnostic answers only: no demo content (used by the public report and workspace creation). */
export function modelFromAnswers(
  answers: Record<string, number>,
  opts?: {
    mode?: ModelState["diagnosticMode"];
    notes?: ModelState["diagnosticNotes"];
    confidence?: ModelState["diagnosticConfidence"];
  },
): ModelState {
  const m = createBlankModel();
  m.answers = Object.fromEntries(Object.entries(answers ?? {}).filter(([, v]) => typeof v === "number" && v >= 1 && v <= 5));
  m.diagnosticMode = opts?.mode ?? "quick";
  m.diagnosticNotes = opts?.notes ?? {};
  m.diagnosticConfidence = opts?.confidence ?? {};
  m.version = 1;
  return m;
}

/** Turn a saved /try result into a model for a new workspace, keeping answers, notes and confidence. */
export function modelFromDiagnostic(p: DiagnosticPayload): ModelState {
  return modelFromAnswers(p.answers, { mode: "quick", notes: { ...(p.notes ?? {}) }, confidence: { ...(p.confidence ?? {}) } });
}

/** Local demo has been edited if the document version moved past the seed. */
export function hasLocalEdits(model: ModelState): boolean {
  return model.version > 1;
}

export function workspacePayload(model: ModelState): { schema_version: string; model: ModelState } {
  return { schema_version: model.schemaVersion, model };
}

/** A valid empty operating model: structure without the Halvard demo content. */
export function createBlankModel(): ModelState {
  const m = createSeed();
  m.roles = [
    { id: "r-cdo", name: "Chief Data Officer", bodyId: "b-council", holder: null, capacity: 0 },
    { id: "r-hodg", name: "Head of Data Governance", bodyId: "b-cdo", holder: null, capacity: 0, backupRoleId: "r-cdo" },
  ];
  m.bodies = m.bodies.map((b) => ({ ...b, members: 0 }));
  m.raci = {};
  m.decisionRights = [];
  m.workflows = [];
  m.controls = [];
  m.kpis = [];
  m.cdes = [];
  m.answers = {};
  m.dqIssues = [];
  m.dqRules = [];
  m.aiDatasets = [];
  m.terms = [];
  m.systems = [];
  m.flows = [];
  m.artefacts = {};
  m.activityStatus = {};
  m.areaMetricValues = {};
  m.commsPlan = [];
  m.adoption = {};
  m.ethicsReviews = [];
  m.runs = [];
  m.diagnosticNotes = {};
  m.diagnosticConfidence = {};
  m.diagnosticMode = "quick";
  m.kind = "own";
  delete m.orgName;
  delete m.officeName;
  m.version = 1;
  return m;
}
