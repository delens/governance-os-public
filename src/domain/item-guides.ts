/**
 * Plain-language guides for every mission item: what it is, how to do it, what must exist, and when it counts as done.
 * The content lives in ./guides (one file per mission). Wording is our own; framework references point at ./frameworks.
 */
import type { EvidenceKind, ModelState } from "./types";
import type { GuideRow, OwnerKey } from "./guides/types";
import { DECIDE_GUIDES } from "./guides/decide";
import { TRUST_GUIDES } from "./guides/trust";
import { KNOW_GUIDES } from "./guides/know";
import { PROTECT_GUIDES } from "./guides/protect";
import { ESTATE1_GUIDES } from "./guides/estate1";
import { ESTATE2_GUIDES } from "./guides/estate2";
import { STICK_GUIDES } from "./guides/stick";

export type { OwnerKey } from "./guides/types";
export type GuideKind = "practice" | "output" | "method" | "measure" | "capability" | "policy" | "accountability";

export interface Deliverable { label: string; kinds: EvidenceKind[] }
export interface GuideRef { id: string; note?: string | undefined }

export interface ItemGuide {
  id: string;
  kind: GuideKind;
  definition: string;
  steps: string[];
  deliverables: Deliverable[];
  done: string[];
  owner: OwnerKey;
  refs: GuideRef[];
}

/** Starter role each owner key points at. Names match the starter role pack. */
export const OWNER_ROLES: Record<OwnerKey, { label: string; roleId: string | null }> = {
  cdo: { label: "Chief Data Officer", roleId: "r-cdo" },
  lead: { label: "Data Governance Lead", roleId: "r-hodg" },
  owner: { label: "Data Owner (the business domain's)", roleId: null },
  steward: { label: "Data Steward", roleId: null },
  custodian: { label: "Data Custodian (IT system owner)", roleId: "r-custodian" },
  dpo: { label: "Data Protection Officer", roleId: "r-dpo" },
  infosec: { label: "Information Security Lead", roleId: "r-infosec" },
  ai: { label: "AI / Analytics Lead", roleId: "r-ai-lead" },
  process: { label: "Process Owner", roleId: "r-process" },
};

/** Owner shown for a guide: the model's own role name when the starter role exists in it, else the typical role. */
export function ownerLabel(m: ModelState, key: OwnerKey): string {
  const o = OWNER_ROLES[key];
  const role = o.roleId ? (m.roles ?? []).find((r) => r.id === o.roleId) : undefined;
  return role?.name ?? o.label;
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const capabilityGuideId = (text: string) => `cap:${slug(text)}`;
export const policyGuideId = (areaId: string, n: number) => `pol:${areaId}:${n}`;
export const accountabilityGuideId = (areaId: string, name: string) => `acc:${areaId}:${slug(name)}`;

function resolveId(raw: string): { id: string; kind: GuideKind } {
  if (raw.startsWith("cap|")) return { id: capabilityGuideId(raw.slice(4)), kind: "capability" };
  if (raw.startsWith("pol|")) { const [, area, n] = raw.split("|"); return { id: policyGuideId(area!, Number(n)), kind: "policy" }; }
  if (raw.startsWith("acc|")) { const [, area, ...name] = raw.split("|"); return { id: accountabilityGuideId(area!, name.join("|")), kind: "accountability" }; }
  if (/-a\d+$/.test(raw)) return { id: raw, kind: "practice" };
  if (/-t\d+$/.test(raw)) return { id: raw, kind: "method" };
  if (/-m\d+$/.test(raw)) return { id: raw, kind: "measure" };
  return { id: raw, kind: "output" };
}

const VALID_KINDS: EvidenceKind[] = ["dq-rule", "kpi", "control", "cde", "term", "process", "workflow", "system", "ai-rule", "ai-dataset", "body", "role", "decision-right", "ethics-review", "url", "note"];

function toGuide(row: GuideRow): ItemGuide {
  const [raw, definition, steps, evidence, done, owner, refs] = row;
  const { id, kind } = resolveId(raw);
  return {
    id, kind, definition, steps, done, owner,
    deliverables: evidence.map((e) => {
      const [label, kinds] = e.split("|");
      return { label: label!, kinds: (kinds ?? "").split(",").filter((k): k is EvidenceKind => (VALID_KINDS as string[]).includes(k)) };
    }),
    refs: (refs ?? []).map((r) => { const [rid, note] = r.split("|"); return { id: rid!, note }; }),
  };
}

const ALL_ROWS: GuideRow[] = [...DECIDE_GUIDES, ...TRUST_GUIDES, ...KNOW_GUIDES, ...PROTECT_GUIDES, ...ESTATE1_GUIDES, ...ESTATE2_GUIDES, ...STICK_GUIDES];
export const ITEM_GUIDES: Record<string, ItemGuide> = Object.fromEntries(ALL_ROWS.map((r) => { const g = toGuide(r); return [g.id, g]; }));

export const guideFor = (id: string): ItemGuide | undefined => ITEM_GUIDES[id];
/** Items whose "Done" or "Approved" state is checked against evidence. */
export const needsDeliveryCheck = (id: string): boolean => {
  const g = ITEM_GUIDES[id];
  return !!g && (g.kind === "practice" || g.kind === "output");
};
