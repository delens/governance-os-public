import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { hasLocalEdits } from "@/domain/engine/from-answers";
import type { ModelState } from "@/domain/types";
import { useGov } from "@/store/model";
import { completeInboundAuthOnce } from "./auth-callback";
import { getSupabase, isCloudConfigured } from "./client";
import {
  createWorkspace,
  listWorkspaces,
  loadProfile,
  loadWorkspace,
  rememberedWorkspaceId,
  rememberWorkspaceId,
  saveWorkspace,
  forgetStamp,
  isSaveConflict,
  type ProfileSummary,
  type WorkspaceSummary,
} from "./persist";
import { type PlanId } from "./plans";

type AuthContextValue = {
  ready: boolean;
  cloudEnabled: boolean;
  user: User | null;
  profile: ProfileSummary | null;
  plan: PlanId;
  workspaces: WorkspaceSummary[];
  current: WorkspaceSummary | null;
  saving: boolean;
  saveError: string | null;
  /** Set when a save was refused because the workspace changed in the cloud since we loaded it. */
  saveConflict: boolean;
  /** Reload the cloud version (drops the unsaved change) or keep ours and save over it. */
  resolveConflict: (choice: "reload" | "keep") => Promise<void>;
  importOpen: boolean;
  setImportOpen: (open: boolean) => void;
  importLocalAsWorkspace: (name: string) => Promise<void>;
  openWorkspace: (id: string) => Promise<void>;
  createAndOpen: (name: string, model?: ModelState) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const DEBOUNCE_MS = 1200;

export function AuthProvider({ children }: { children: ReactNode }) {
  const cloudEnabled = isCloudConfigured();
  const [ready, setReady] = useState(!cloudEnabled);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [current, setCurrent] = useState<WorkspaceSummary | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ workspaceId: string } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const importModel = useGov((s) => s.importModel);
  const skipSave = useRef(false);
  const currentId = useRef<string | null>(null);
  const previewing = useRef(false);

  const hydrateUser = useCallback(async (session: Session | null) => {
    if (!session?.user) {
      setUser(null);
      setProfile(null);
      setWorkspaces([]);
      setCurrent(null);
      currentId.current = null;
      rememberWorkspaceId(null);
      setImportOpen(false);
      return;
    }
    setUser(session.user);
    const [p, list] = await Promise.all([
      loadProfile(session.user.id, session.user.email),
      listWorkspaces(session.user.id),
    ]);
    setProfile(p);
    setWorkspaces(list);
    const model = useGov.getState().model;
    const preferred = rememberedWorkspaceId();
    const next = list.find((w) => w.id === preferred) ?? list[0] ?? null;
    if (next) {
      const loaded = await loadWorkspace(next.id);
      skipSave.current = true;
      importModel(loaded.model);
      const summary = { ...next, name: loaded.summary.name, updatedAt: loaded.summary.updatedAt, schemaVersion: loaded.summary.schemaVersion };
      setCurrent(summary);
      currentId.current = summary.id;
      rememberWorkspaceId(summary.id);
      if (hasLocalEdits(model) && list.every((w) => w.id !== preferred)) setImportOpen(true);
    } else {
      currentId.current = null;
      setCurrent(null);
      setImportOpen(true);
    }
  }, [importModel]);

  useEffect(() => {
    if (typeof window !== "undefined" && sessionStorage.getItem("govos-screenshot-preview") === "free") {
      previewing.current = true;
      setUser({ id: "preview", email: "preview@example.com", app_metadata: {}, user_metadata: {}, aud: "auth", created_at: new Date().toISOString() } as User);
      setProfile({ id: "preview", email: "preview@example.com", displayName: "Preview", plan: "free" });
      const ws = { id: "preview-ws", name: "Halvard Group", schemaVersion: "govos/3.0", updatedAt: new Date().toISOString(), role: "owner" as const };
      setWorkspaces([ws]);
      setCurrent(ws);
      setReady(true);
      return;
    }
    const sb = getSupabase();
    if (!sb) { setReady(true); return; }
    let cancelled = false;
    void (async () => {
      try {
        await completeInboundAuthOnce(sb.auth);
        if (cancelled) return;
        const { data } = await sb.auth.getSession();
        if (!cancelled) await hydrateUser(data.session);
      } catch (err) { console.error(err); }
      finally { if (!cancelled) setReady(true); }
    })();
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") return;
      void (async () => {
        try { await hydrateUser(session); }
        catch (err) { console.error(err); }
        finally { setReady(true); }
      })();
    });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, [hydrateUser]);

  const openWorkspace = useCallback(async (id: string) => {
    const loaded = await loadWorkspace(id);
    skipSave.current = true;
    importModel(loaded.model);
    const role = workspaces.find((w) => w.id === id)?.role ?? current?.role ?? "editor";
    const summary: WorkspaceSummary = {
      id: loaded.summary.id, name: loaded.summary.name, schemaVersion: loaded.summary.schemaVersion, updatedAt: loaded.summary.updatedAt, role,
    };
    setCurrent(summary);
    currentId.current = summary.id;
    rememberWorkspaceId(summary.id);
  }, [current?.role, importModel, workspaces]);

  const createAndOpen = useCallback(async (name: string, model?: ModelState) => {
    if (!user) throw new Error("Sign in first");
    const created = await createWorkspace({ userId: user.id, name, model: model ?? useGov.getState().model });
    setWorkspaces((list) => [created, ...list.filter((w) => w.id !== created.id)]);
    skipSave.current = true;
    if (model) importModel(model);
    setCurrent(created);
    currentId.current = created.id;
    rememberWorkspaceId(created.id);
  }, [importModel, user]);

  const importLocalAsWorkspace = useCallback(async (name: string) => {
    await createAndOpen(name, useGov.getState().model);
    setImportOpen(false);
  }, [createAndOpen]);

  const resolveConflict = useCallback(async (choice: "reload" | "keep") => {
    const c = conflict;
    if (!c) return;
    if (choice === "reload") {
      await openWorkspace(c.workspaceId);
    } else {
      forgetStamp(c.workspaceId);
      setSaving(true);
      try { await saveWorkspace(c.workspaceId, useGov.getState().model); }
      finally { setSaving(false); }
    }
    setConflict(null);
    setSaveError(null);
  }, [conflict, openWorkspace]);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    setUser(null); setProfile(null); setWorkspaces([]); setCurrent(null);
    currentId.current = null; rememberWorkspaceId(null);
  }, []);

  const refresh = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    await hydrateUser(data.session);
  }, [hydrateUser]);

  const plan: PlanId = user ? (profile?.plan ?? "free") : "demo";
  const value = useMemo<AuthContextValue>(() => ({
    ready, cloudEnabled, user, profile, plan, workspaces, current, saving, saveError,
    saveConflict: conflict !== null, resolveConflict,
    importOpen, setImportOpen, importLocalAsWorkspace, openWorkspace, createAndOpen, signOut, refresh,
  }), [ready, cloudEnabled, user, profile, plan, workspaces, current, saving, saveError, conflict, resolveConflict, importOpen, importLocalAsWorkspace, openWorkspace, createAndOpen, signOut, refresh]);

  return (
    <AuthContext.Provider value={value}>
      {children}
      <CloudSync
        workspaceId={current?.id ?? null}
        canSave={Boolean(user && current && current.role !== "viewer" && !previewing.current)}
        skipSave={skipSave}
        onSaving={setSaving}
        onError={setSaveError}
        onConflict={setConflict}
      />
    </AuthContext.Provider>
  );
}

export function CloudSync({
  workspaceId, canSave, skipSave, onSaving, onError, onConflict,
}: {
  workspaceId: string | null;
  canSave: boolean;
  skipSave: React.MutableRefObject<boolean>;
  onSaving: (v: boolean) => void;
  onError: (v: string | null) => void;
  /** Called when the cloud copy moved on since we loaded it; the save was not written. */
  onConflict?: (c: { workspaceId: string }) => void;
}) {
  const model = useGov((s) => s.model);
  const timer = useRef<number | null>(null);
  const first = useRef(true);
  // The change waiting for the debounce: which workspace and which model, captured when it was made,
  // so a workspace switch, unmount or page close can still save it to the right place.
  const pending = useRef<{ workspaceId: string; model: ModelState } | null>(null);
  const callbacks = useRef({ onSaving, onError, onConflict });
  callbacks.current = { onSaving, onError, onConflict };

  const flush = useCallback(() => {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    callbacks.current.onSaving(true);
    void saveWorkspace(p.workspaceId, p.model)
      .then(() => callbacks.current.onError(null))
      .catch((err: unknown) => {
        if (isSaveConflict(err)) callbacks.current.onConflict?.({ workspaceId: p.workspaceId });
        callbacks.current.onError(err instanceof Error ? err.message : "Could not save");
      })
      .finally(() => callbacks.current.onSaving(false));
  }, []);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!canSave || !workspaceId) return;
    if (skipSave.current) { skipSave.current = false; return; }
    pending.current = { workspaceId, model };
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, DEBOUNCE_MS);
  }, [canSave, model, skipSave, workspaceId, flush]);

  // Switching workspace or leaving: save what is waiting instead of dropping it.
  useEffect(() => () => flush(), [workspaceId, flush]);
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [flush]);
  return null;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
