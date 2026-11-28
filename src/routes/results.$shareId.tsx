import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PublicShell } from "@/components/gov/PublicShell";
import { DiagnosticReport } from "@/components/gov/DiagnosticReport";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { attachDiagnosticEmail, fetchDiagnostic } from "@/lib/cloud/diagnostics";
import { modelFromAnswers } from "@/domain/engine/from-answers";
import { readPendingDiagnostic } from "@/lib/pending-diagnostic";
import { toast } from "sonner";

export const Route = createFileRoute("/results/$shareId")({
  head: () => ({ meta: [
    { title: "Your diagnostic · Governance OS" },
    { name: "description", content: "A short view of current practice, where to start, and a 90-day plan." },
  ] }),
  component: ResultsPage,
});

type LocalSaved = {
  shareId: string;
  answers: Record<string, number>;
  notes?: Record<string, string>;
  confidence?: Record<string, "low" | "medium" | "high">;
};

function readLocal(): LocalSaved | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem("govos-public-diagnostic");
    if (raw) return JSON.parse(raw) as LocalSaved;
  } catch { /* unreadable: try the saved copy */ }
  // A new tab or a returning visit has no session copy: fall back to the saved pending diagnostic.
  const pending = readPendingDiagnostic();
  return pending ? { shareId: "local", answers: pending.answers, ...(pending.notes ? { notes: pending.notes } : {}), ...(pending.confidence ? { confidence: pending.confidence } : {}) } : null;
}

function ResultsPage() {
  const { shareId } = Route.useParams();
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [hasEmail, setHasEmail] = useState(false);
  const [email, setEmail] = useState("");
  const [model, setModel] = useState(() => modelFromAnswers({}));
  const [shared, setShared] = useState(shareId !== "local");

  useEffect(() => {
    let cancelled = false;
    const local = readLocal();
    const apply = (answers: Record<string, number>, notes?: Record<string, string>, confidence?: LocalSaved["confidence"]) => {
      setModel(modelFromAnswers(answers, { mode: "quick", ...(notes ? { notes } : {}), ...(confidence ? { confidence } : {}) }));
    };
    (async () => {
      if (shareId === "local") {
        if (local) apply(local.answers, local.notes, local.confidence);
        else setMissing(true);
        setShared(false);
        setLoading(false);
        return;
      }
      try {
        const row = await fetchDiagnostic(shareId);
        if (cancelled) return;
        if (row) {
          apply(row.answers, row.notes, row.confidence);
          setHasEmail(row.hasEmail);
          setShared(true);
        } else if (local && (local.shareId === shareId || local.shareId === "local")) {
          apply(local.answers, local.notes, local.confidence);
          setShared(false);
        } else {
          setMissing(true);
        }
      } catch {
        if (local) {
          apply(local.answers, local.notes, local.confidence);
          setShared(false);
        } else if (!cancelled) setMissing(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [shareId]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined" || !shared) return "";
    return window.location.href;
  }, [shared]);

  const onCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    toast.success("Link copied");
  };

  const onEmail = async () => {
    try {
      const ok = await attachDiagnosticEmail(shareId, email.trim());
      if (ok) {
        setHasEmail(true);
        toast.success("Saved. We will only use this to send you this report.");
      } else toast.message("This report already has an email, or the link is no longer valid.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the email");
    }
  };

  return (
    <PublicShell>
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Your diagnostic</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            A snapshot of current practice and a short plan. Sign in if you want to turn this into a living operating model.
          </p>
          {!loading && !missing && (
            <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm">
              <div className="text-xs font-semibold uppercase tracking-wider text-primary">How to read this</div>
              <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed">
                <li>Each area scores from 1 (Ad hoc: improvised) to 5 (Leading: improved on purpose). Most companies start around 2.</li>
                <li>The short list shows where to start. Items that are high impact and low effort come first.</li>
                <li>Next step: sign in to save this and design who owns what, or look around the demo company first.</li>
              </ul>
            </div>
          )}
          {loading && <p className="mt-6 text-sm text-muted-foreground">Loading the report…</p>}
          {missing && !loading && <p className="mt-6 text-sm text-muted-foreground">This report could not be found. It may have been a local-only result from another session.</p>}
          {!loading && !missing && <div className="mt-6"><DiagnosticReport model={model} /></div>}
        </div>
        {!loading && !missing && (
          <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
            {shared && shareUrl && (
              <div className="rounded-lg border p-4">
                <div className="text-sm font-medium">Share this report</div>
                <p className="mt-1 break-all text-xs text-muted-foreground">{shareUrl}</p>
                <Button size="sm" className="mt-3" variant="outline" onClick={() => void onCopy()}>Copy link</Button>
              </div>
            )}
            {shared && !hasEmail && (
              <form className="rounded-lg border p-4" onSubmit={(e) => { e.preventDefault(); void onEmail(); }}>
                <div className="text-sm font-medium">Email me this report</div>
                <p className="mt-1 text-xs text-muted-foreground">Optional. We store the address against this result only. See the privacy draft for how it is used.</p>
                <Input type="email" required className="mt-3" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
                <Button size="sm" className="mt-3" type="submit">Save email</Button>
              </form>
            )}
            {hasEmail && <p className="text-xs text-muted-foreground">An email is already attached to this report.</p>}
            <div className="rounded-lg border p-4 space-y-2">
              <Button asChild className="w-full"><Link to="/signin">Sign in to save this as a workspace</Link></Button>
              <Button asChild variant="outline" className="w-full"><Link to="/overview">Explore the demo</Link></Button>
            </div>
          </aside>
        )}
      </div>
    </PublicShell>
  );
}
