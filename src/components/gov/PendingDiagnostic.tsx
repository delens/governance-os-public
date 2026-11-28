import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { modelFromDiagnostic } from "@/domain/engine/from-answers";
import { useAuth } from "@/lib/cloud/session";
import { usePendingDiagnostic } from "@/lib/pending-diagnostic";
import { useGov } from "@/store/model";

/** Offer to turn the diagnostic someone took before signing in into their own workspace. */
export function PendingDiagnosticCard() {
  const [pending, dismiss] = usePendingDiagnostic();
  const { user, createAndOpen } = useAuth();
  const importModel = useGov((s) => s.importModel);
  const [name, setName] = useState("My company");
  const [busy, setBusy] = useState(false);
  if (!pending) return null;
  const count = Object.keys(pending.answers).length;

  const create = async () => {
    setBusy(true);
    try {
      const model = modelFromDiagnostic(pending);
      const org = name.trim();
      if (org && org !== "My company") model.orgName = org.slice(0, 80);
      if (user) {
        await createAndOpen(org || "My company", model);
        toast.success("Workspace created from your diagnostic");
      } else {
        importModel(model);
        toast.success("Your diagnostic is loaded", { description: "It is saved in this browser. Sign in to keep it safe." });
      }
      dismiss();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the workspace");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-primary/40 bg-primary/5 shadow-sm">
      <CardContent className="flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck className="h-4 w-4 text-primary" />You took the diagnostic ({count} answers)</div>
          <p className="mt-1 text-xs text-muted-foreground">
            {user ? "Create a workspace that starts from your answers, notes and confidence." : "Start your own model from your answers. It replaces what is in this browser now."}
          </p>
        </div>
        <label className="space-y-1 text-xs">
          <span className="font-medium">Company name</span>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8 w-48 text-xs" aria-label="Company name" />
        </label>
        <Button size="sm" disabled={busy} onClick={() => void create()}>{busy ? "Creating…" : user ? "Create workspace from my diagnostic" : "Use my diagnostic"}</Button>
        <Button size="sm" variant="ghost" onClick={dismiss}>Not now</Button>
      </CardContent>
    </Card>
  );
}
