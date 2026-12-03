/**
 * Model as a file: a person can keep a copy of their model, or move it to another computer, without an account.
 * Opening a file validates it, upgrades older versions in place, and never mixes demo records into a person's own model.
 */
import { SCHEMA_VERSION, upgradeModel } from "../seed";
import type { ModelState } from "../types";
import { companyLabel, fileSlug } from "./helpers";

export const MODEL_FILE_MAX_BYTES = 5 * 1024 * 1024;
const DEMO_ORG = "Halvard Group";
const DEMO_HODG = "David Okafor";

export const modelFileName = (m: ModelState) => `${fileSlug(m)}-governance-model-v${m.version}.json`;
export const modelFileText = (m: ModelState) => JSON.stringify(m, null, 2);

export type ModelFileResult =
  | { ok: true; model: ModelState; summary: string }
  | { ok: false; error: string };

function looksLikeModel(x: unknown): x is ModelState {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  const o = x as Record<string, unknown>;
  const arrays = ["bodies", "roles", "processes", "decisionRights", "workflows", "controls", "kpis", "cdes", "questions", "runs", "dqIssues"];
  const objects = ["raci", "answers", "targets"];
  return typeof o["schemaVersion"] === "string" && o["schemaVersion"].startsWith("govos/") && typeof o["version"] === "number"
    && arrays.every((k) => Array.isArray(o[k])) && objects.every((k) => o[k] !== null && typeof o[k] === "object" && !Array.isArray(o[k]));
}

const major = (v: string) => Number(/^govos\/(\d+)/.exec(v)?.[1] ?? NaN);

/** Reads a saved model file. Returns a ready-to-use model or one plain sentence saying what is wrong. */
export function parseModelFile(text: string): ModelFileResult {
  if (text.length > MODEL_FILE_MAX_BYTES) return { ok: false, error: "This file is too large to be a Governance OS model (over 5 MB)." };
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: "This is not a Governance OS model file: it could not be read as JSON." }; }
  // Blueprint downloads wrap the model as { model: … }.
  const candidate = parsed && typeof parsed === "object" && "model" in parsed ? (parsed as { model: unknown }).model : parsed;
  if (!looksLikeModel(candidate)) return { ok: false, error: "This is not a Governance OS model file: roles, processes or other parts of the model are missing." };
  if (major(candidate.schemaVersion) > major(SCHEMA_VERSION)) return { ok: false, error: "This file was saved by a newer version of Governance OS. Reload the page and try again." };
  let base: ModelState = candidate;
  // Files saved before models were marked as "own": anything that is not the demo company is treated as the person's own model,
  // so an upgrade never fills it with demo records.
  if (base.kind !== "own" && base.kind !== "demo") {
    const org = typeof base.orgName === "string" ? base.orgName.trim() : "";
    // A blank name is only the demo when the content is the demo's (its Head of Data Governance post holder).
    const demoContent = Array.isArray(base.roles) && base.roles.some((r) => r?.id === "r-hodg" && r.holder === DEMO_HODG);
    if (org ? org !== DEMO_ORG : !demoContent) base = { ...base, kind: "own" };
  }
  let model: ModelState;
  try { model = upgradeModel(structuredClone(base)); } catch { return { ok: false, error: "This model file is corrupted and could not be opened." }; }
  const summary = `${companyLabel(model)} · ${model.roles.length} roles · ${model.cdes.length} critical data elements · saved as version ${model.version}`;
  return { ok: true, model, summary };
}
