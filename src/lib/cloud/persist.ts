import { upgradeModel } from "@/domain/seed";
import { hasLocalEdits, workspacePayload } from "@/domain/engine/from-answers";
import type { ModelState } from "@/domain/types";
import { getSupabase } from "./client";
import type { Json } from "./database.types";
import { parsePlan, type PlanId } from "./plans";

export const WORKSPACE_ID_KEY = "govos-workspace-id";

export type MemberRole = "owner" | "editor" | "viewer";

export type WorkspaceSummary = {
  id: string;
  name: string;
  schemaVersion: string;
  updatedAt: string;
  role: MemberRole;
};

export type ProfileSummary = {
  id: string;
  email: string | null;
  displayName: string | null;
  plan: Exclude<PlanId, "demo">;
};

export function modelFromWorkspace(raw: unknown): ModelState {
  return upgradeModel(raw as ModelState);
}

export function rememberWorkspaceId(id: string | null): void {
  if (typeof window === "undefined") return;
  if (id) localStorage.setItem(WORKSPACE_ID_KEY, id);
  else localStorage.removeItem(WORKSPACE_ID_KEY);
}

export function rememberedWorkspaceId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(WORKSPACE_ID_KEY);
}

/** Turns a cloud save/create error into a short sentence a person can act on. */
export function friendlyWorkspaceError(error: { message?: string; code?: string } | null | undefined): Error {
  const code = error?.code ?? "";
  const msg = error?.message ?? "";
  if (code === "42501" || /row-level security/i.test(msg)) {
    return new Error("The cloud refused to save this workspace. Sign out, sign in again, and retry.");
  }
  if (code === "23503") {
    return new Error("Your account is not fully set up in the cloud yet. Sign out, sign in again, and retry.");
  }
  if (code === "23514") {
    return new Error("The workspace could not be saved because some of the data was not in the expected form.");
  }
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return new Error("Could not reach the cloud. Check your connection and retry.");
  }
  const plain = msg.trim();
  if (plain && !plain.startsWith("{") && plain.length < 200) {
    return new Error(`Could not save the workspace: ${plain}`);
  }
  return new Error("Could not save the workspace.");
}

/** The email shown in the app comes from the live session only; it is not read from our tables. */
export async function loadProfile(userId: string, email?: string | null): Promise<ProfileSummary | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.from("profiles").select("id, display_name, plan").eq("id", userId).maybeSingle();
  if (error) throw error;
  if (!data) return { id: userId, email: email ?? null, displayName: null, plan: "free" };
  return { id: data.id, email: email ?? null, displayName: data.display_name, plan: parsePlan(data.plan) };
}

export async function listWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data: memberships, error: memErr } = await sb.from("workspace_members").select("workspace_id, role").eq("user_id", userId);
  if (memErr) throw memErr;
  const ids = (memberships ?? []).map((m) => m.workspace_id);
  if (ids.length === 0) return [];
  const roleById = new Map((memberships ?? []).map((m) => [m.workspace_id, m.role as MemberRole]));
  const { data, error } = await sb.from("workspaces").select("id, name, schema_version, updated_at").in("id", ids).order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id, name: row.name, schemaVersion: row.schema_version, updatedAt: row.updated_at, role: roleById.get(row.id) ?? "viewer",
  }));
}

export async function loadWorkspace(id: string): Promise<{ summary: Omit<WorkspaceSummary, "role">; model: ModelState }> {
  const sb = getSupabase();
  if (!sb) throw new Error("Cloud is not configured");
  const { data, error } = await sb.from("workspaces").select("id, name, schema_version, updated_at, model").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Workspace not found");
  return {
    summary: { id: data.id, name: data.name, schemaVersion: data.schema_version, updatedAt: data.updated_at },
    model: modelFromWorkspace(data.model),
  };
}

export async function createWorkspace(input: { userId: string; name: string; model: ModelState }): Promise<WorkspaceSummary> {
  const sb = getSupabase();
  if (!sb) throw new Error("Cloud is not configured");
  const payload = workspacePayload(input.model);
  const { data, error } = await sb.from("workspaces").insert({
    name: input.name.slice(0, 120),
    schema_version: payload.schema_version,
    model: payload.model as unknown as Json,
    created_by: input.userId,
  }).select("id, name, schema_version, updated_at").single();
  if (error) throw friendlyWorkspaceError(error);
  return { id: data.id, name: data.name, schemaVersion: data.schema_version, updatedAt: data.updated_at, role: "owner" };
}

export async function saveWorkspace(id: string, model: ModelState, name?: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("Cloud is not configured");
  const payload = workspacePayload(model);
  const patch: { schema_version: string; model: Json; name?: string } = {
    schema_version: payload.schema_version,
    model: payload.model as unknown as Json,
  };
  if (name) patch.name = name.slice(0, 120);
  const { error } = await sb.from("workspaces").update(patch).eq("id", id);
  if (error) throw friendlyWorkspaceError(error);
}

export { hasLocalEdits };
