import type { CommsChannel } from "../practice";
import type { DataSystem, IssueRootCause, ModelState, Nis2Status, SystemKind } from "../types";

function inferKind(s: DataSystem): SystemKind {
  const t = `${s.name} ${s.tech}`.toLowerCase();
  if (/\berp\b|s\/4|sap/.test(t)) return "erp";
  if (/\bcrm\b|salesforce/.test(t)) return "crm";
  if (/\bwms\b|warehouse/.test(t)) return "wms";
  if (/\bmdm\b|master data/.test(t)) return "mdm";
  if (/warehouse|data lake|lake|dwh/.test(t)) return "data-warehouse";
  if (/etl|elt|pipeline|integration/.test(t)) return "integration";
  if (/\bbi\b|dashboard|accounts|consolidation/.test(t)) return "bi";
  if (/file|sharepoint|drive/.test(t)) return "file-store";
  return "other";
}

function inferChannel(channel: string): CommsChannel {
  const t = channel.toLowerCase();
  if (t.includes("email")) return "Email";
  if (t.includes("intranet")) return "Intranet";
  if (t.includes("workshop") || t.includes("clinic")) return "Workshop";
  if (t.includes("town")) return "Town hall";
  if (t.includes("community") || t.includes("team") || t.includes("meeting") && !t.includes("council")) return "Team meeting";
  if (t.includes("brief") || t.includes("council")) return "Briefing";
  return "Other";
}

function inferCause(text: string): IssueRootCause {
  const t = text.toLowerCase();
  if (/defin|glossary|meaning/.test(t)) return "definition";
  if (/interface|mapping|pipeline|feed/.test(t)) return "interface";
  if (/process|handover|manual/.test(t)) return "process";
  if (/source|system|capture|entered/.test(t)) return "source";
  if (!t.trim()) return "unknown";
  return "other";
}

/** Fill new structured fields on a saved model. Returns the same object when already complete. */
export function normalizeStructuredModel(old: ModelState): ModelState {
  let changed = false;
  const systems = (old.systems ?? []).map((s) => {
    let n = s;
    if (!s.kind) { n = { ...n, kind: inferKind(s) }; changed = true; }
    if (s.personalData === undefined) { n = { ...n, personalData: false }; changed = true; }
    if (!s.nis2Status) { n = { ...n, nis2Status: "not-assessed" as Nis2Status }; changed = true; }
    return n;
  });
  const dqIssues = (old.dqIssues ?? []).map((i) => {
    if (i.rootCauseKind) return i;
    changed = true;
    return { ...i, rootCauseKind: inferCause(i.rootCause ?? "") };
  });
  const commsPlan = (old.commsPlan ?? []).map((c) => {
    if (c.channelKind) return c;
    changed = true;
    return { ...c, channelKind: inferChannel(c.channel ?? "") };
  });
  const ethicsReviews = (old.ethicsReviews ?? []).map((e) => {
    if (Array.isArray(e.harmTypes)) return e;
    changed = true;
    return { ...e, harmTypes: [] };
  });
  if (!changed) return old;
  return { ...old, systems, dqIssues, commsPlan, ethicsReviews };
}

export function validateIssueDates(opened: string, slaDue: string, now = Date.now()): Partial<Record<"opened" | "slaDue", string>> {
  const e: Partial<Record<"opened" | "slaDue", string>> = {};
  const o = Date.parse(opened);
  const s = Date.parse(slaDue);
  if (!opened || Number.isNaN(o)) e.opened = "Pick the date the issue was opened.";
  else if (o > now + 86400000) e.opened = "Opened date cannot be in the future.";
  if (!slaDue || Number.isNaN(s)) e.slaDue = "Pick a due date.";
  else if (!e.opened && s < o) e.slaDue = "The due date cannot be before the opened date.";
  return e;
}

export function validateTermDates(updated: string, reviewDue: string, now = Date.now()): Partial<Record<"updated" | "reviewDue", string>> {
  const e: Partial<Record<"updated" | "reviewDue", string>> = {};
  const u = Date.parse(updated);
  const r = Date.parse(reviewDue);
  if (updated && Number.isNaN(u)) e.updated = "Use a valid date.";
  else if (updated && u > now + 86400000) e.updated = "Last updated cannot be in the future.";
  if (reviewDue && Number.isNaN(r)) e.reviewDue = "Use a valid date.";
  return e;
}

export function termReviewOverdue(reviewDue: string, now = Date.now()): boolean {
  const r = Date.parse(reviewDue);
  return !Number.isNaN(r) && r < now - 86400000;
}
