import { createSeed } from "../seed";
import type { ModelState } from "../types";


/** Build a scoring model from diagnostic answers only (used by the public report). */
export function modelFromAnswers(
  answers: Record<string, number>,
  opts?: {
    mode?: ModelState["diagnosticMode"];
    notes?: ModelState["diagnosticNotes"];
    confidence?: ModelState["diagnosticConfidence"];
  },
): ModelState {
  const m = createSeed();
  m.answers = { ...answers };
  m.diagnosticMode = opts?.mode ?? "quick";
  m.diagnosticNotes = opts?.notes ?? {};
  m.diagnosticConfidence = opts?.confidence ?? {};
  m.version = 1;
  return m;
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
  m.version = 1;
  return m;
}
