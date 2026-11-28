import type { ModelState } from "@/domain/types";
import { getSupabase } from "./client";
import type { Json } from "./database.types";

export type SavedDiagnostic = {
  shareId: string;
  answers: Record<string, number>;
  notes: Record<string, string>;
  confidence: Record<string, "low" | "medium" | "high">;
  createdAt: string;
  hasEmail: boolean;
};

function asAnswers(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = typeof v === "number" ? v : Number(v);
    if (Number.isFinite(n)) out[k] = n;
  }
  return out;
}

function asNotes(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string" && v.trim()) out[k] = v;
  }
  return out;
}

function asConfidence(raw: unknown): Record<string, "low" | "medium" | "high"> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, "low" | "medium" | "high"> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === "low" || v === "medium" || v === "high") out[k] = v;
  }
  return out;
}

export function diagnosticPayload(model: Pick<ModelState, "answers" | "diagnosticNotes" | "diagnosticConfidence">) {
  return { answers: model.answers, notes: model.diagnosticNotes ?? {}, confidence: model.diagnosticConfidence ?? {} };
}

export async function submitDiagnostic(input: {
  answers: Record<string, number>;
  notes?: Record<string, string>;
  confidence?: Record<string, string>;
  email?: string;
}): Promise<string> {
  const sb = getSupabase();
  if (!sb) throw new Error("Cloud is not configured");
  const args: { p_answers: Json; p_notes: Json; p_confidence: Json; p_email?: string } = {
    p_answers: input.answers as unknown as Json,
    p_notes: (input.notes ?? {}) as unknown as Json,
    p_confidence: (input.confidence ?? {}) as unknown as Json,
  };
  if (input.email) args.p_email = input.email;
  const { data, error } = await sb.rpc("submit_diagnostic", args);
  if (error) throw error;
  const shareId = data?.[0]?.share_id;
  if (!shareId) throw new Error("The result could not be saved");
  return shareId;
}

export async function fetchDiagnostic(shareId: string): Promise<SavedDiagnostic | null> {
  const sb = getSupabase();
  if (!sb) throw new Error("Cloud is not configured");
  const { data, error } = await sb.rpc("get_diagnostic", { p_share_id: shareId });
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;
  return {
    shareId: row.share_id,
    answers: asAnswers(row.answers),
    notes: asNotes(row.notes),
    confidence: asConfidence(row.confidence),
    createdAt: row.created_at,
    hasEmail: row.has_email,
  };
}

export async function attachDiagnosticEmail(shareId: string, email: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) throw new Error("Cloud is not configured");
  const { data, error } = await sb.rpc("attach_diagnostic_email", { p_share_id: shareId, p_email: email });
  if (error) throw error;
  return Boolean(data);
}
