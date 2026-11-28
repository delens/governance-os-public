import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Plus, Scale, Shield, type LucideIcon } from "lucide-react";
import { CommitInput, PageHeader, RoleSelect, Stat } from "@/components/gov/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { ETHICS_STATUSES, type EthicsReview, type EthicsStatus } from "@/domain/practice";
import { roleLabel } from "@/domain/engine/helpers";
import { BIAS_DISCLAIMER, biasScreen, DI_THRESHOLD } from "@/domain/engine/dq";
import type { AiDataset } from "@/domain/types";

export const Route = createFileRoute("/protect")({
  head: () => ({ meta: [
    { title: "Responsible use · Governance OS" },
    { name: "description", content: "Ethics reviews and AI dataset screens for the Halvard Group operating model." },
    { property: "og:title", content: "Responsible use · Governance OS" },
    { property: "og:description", content: "Ethics reviews and AI dataset screens." },
  ] }),
  component: ProtectPage,
});

function SectionHeader({ icon: Icon, title, desc, action }: { icon: LucideIcon; title: string; desc: string; action?: ReactNode }) {
  return (
    <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b pb-3">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-md bg-accent p-1.5 text-accent-foreground"><Icon className="h-4 w-4" /></div>
        <div><CardTitle className="text-base">{title}</CardTitle><CardDescription className="mt-0.5 text-xs">{desc}</CardDescription></div>
      </div>
      {action && <div className="shrink-0 print:hidden">{action}</div>}
    </CardHeader>
  );
}

function EmptyState({ icon: Icon, title, hint, action }: { icon: LucideIcon; title: string; hint: string; action: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed px-6 py-10 text-center">
      <Icon className="h-6 w-6 text-muted-foreground" />
      <p className="mt-2 text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">{hint}</p>
      <div className="mt-4 print:hidden">{action}</div>
    </div>
  );
}

const STATUS_TONE: Record<string, string> = {
  Draft: "bg-muted text-muted-foreground",
  "In review": "bg-warning/25 text-warning-foreground border-warning/40",
  Approved: "bg-success/15 text-success border-success/30",
  Rejected: "bg-destructive/15 text-destructive border-destructive/30",
};

function ProtectPage() {
  const m = useModel();
  const reviews = m.ethicsReviews ?? [];
  const flagged = m.aiDatasets.map(biasScreen).filter((x) => x.flagged).length;
  return (
    <div className="space-y-6">
      <PageHeader title="Responsible use" desc="Protect sensitive data and examine significant uses — including AI — before they go live. This page holds the ethics review register and a training-data screen."
        actions={<Button asChild variant="outline"><Link to="/missions">Mission practices</Link></Button>} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Approved reviews" value={reviews.filter((r) => r.status === "Approved").length} sub={`${reviews.filter((r) => r.status === "In review").length} in review`} />
        <Stat label="AI datasets" value={m.aiDatasets.length} sub={`${m.aiDatasets.filter((d) => d.documented).length} documented`} />
        <Stat label="Flagged screens" value={flagged} sub="Heuristic disparity check" tone={flagged ? "bad" : "good"} />
      </div>
      <EthicsRegister />
      <BiasPanel />
    </div>
  );
}

function EthicsRegister() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <SectionHeader icon={Scale} title="Ethics review register" desc="Significant uses of data, the risks to people or partners, and the decision taken."
        action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New review</Button>} />
      <CardContent className="pt-4">
        {(m.ethicsReviews ?? []).length === 0 ? <EmptyState icon={Scale} title="No ethics reviews yet" hint="Log a significant data use, for example supplier performance scoring or customer churn models, so it is examined before rollout." action={<Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Log the first review</Button>} /> : (
          <Table><TableHeader><TableRow><TableHead>Use</TableHead><TableHead>Purpose</TableHead><TableHead>Risks</TableHead><TableHead>Owner</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>{m.ethicsReviews.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.title}</TableCell>
                <TableCell className="max-w-xs text-xs text-muted-foreground">{r.purpose}</TableCell>
                <TableCell className="max-w-xs text-xs text-muted-foreground">{r.risks}</TableCell>
                <TableCell className="text-xs">{roleLabel(m, r.ownerRoleId)}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={cn("hidden text-[10px] print:inline-flex", STATUS_TONE[r.status])}>{r.status}</Badge>
                  <Select value={r.status} onValueChange={(v) => edit((x) => { const y = x.ethicsReviews.find((z) => z.id === r.id)!; y.status = v as EthicsStatus; y.updated = new Date().toISOString().slice(0, 10); })}>
                    <SelectTrigger className="h-8 w-28 text-xs print:hidden" aria-label={`Status of ${r.title}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{ETHICS_STATUSES.map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}</SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}</TableBody></Table>
        )}
      </CardContent>
      <NewEthics open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

function NewEthics({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [title, setTitle] = useState(""); const [purpose, setPurpose] = useState(""); const [risks, setRisks] = useState(""); const [mitigations, setMitigations] = useState("");
  const [owner, setOwner] = useState<string | undefined>("r-hodg");
  const save = () => {
    const item: EthicsReview = { id: `er-${Date.now()}`, title: title.trim(), purpose: purpose.trim(), risks: risks.trim(), mitigations: mitigations.trim(), ownerRoleId: owner ?? "r-hodg", status: "Draft", updated: new Date().toISOString().slice(0, 10) };
    edit((x) => { x.ethicsReviews.unshift(item); });
    setTitle(""); setPurpose(""); setRisks(""); setMitigations(""); onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>New ethics review</DialogTitle></DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="et">Use or initiative</Label><Input id="et" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Label htmlFor="ep">Purpose</Label><Textarea id="ep" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          <Label htmlFor="er">Risks to people or partners</Label><Textarea id="er" value={risks} onChange={(e) => setRisks(e.target.value)} />
          <Label htmlFor="em">Mitigations</Label><Textarea id="em" value={mitigations} onChange={(e) => setMitigations(e.target.value)} />
          <Label>Owner</Label><RoleSelect m={m} value={owner} onChange={setOwner} />
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!title.trim()} onClick={save}>Create draft</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const fmt = (n: number) => n.toLocaleString("en-US");

function BiasPanel() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const upd = (id: string, fn: (d: AiDataset) => void) => edit((x) => { const t = x.aiDatasets.find((d) => d.id === id); if (t) fn(t); });
  const rate = (v: string) => Math.min(1, Math.max(0, Number(v) || 0));
  return (
    <Card>
      <SectionHeader icon={Shield} title="AI training-data screen" desc="Document origin and preparation, and look at group outcome rates before a model is used to make or influence decisions." />
      <CardContent className="space-y-2 pt-4 text-xs">
        {m.aiDatasets.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No AI datasets in the model yet.</p> : m.aiDatasets.map(biasScreen).map(({ ds, ratio, flagged, note }) => (
          <div key={ds.id} className={cn("rounded-md border p-3", flagged && "border-warning/50 bg-warning/10")}>
            <div className="flex items-center gap-2"><span className="text-sm font-medium">{ds.name}</span><span className={cn("ml-auto font-mono font-semibold", flagged ? "text-warning-foreground" : "text-success")}>DI {ratio ?? "n/a"}</span></div>
            <div className="text-muted-foreground">{ds.system} · {ds.protectedAttribute} · {fmt(ds.rows)} rows</div>
            <div className="mt-2 grid grid-cols-3 items-end gap-2">
              <label className="space-y-0.5"><span className="text-muted-foreground">Reference group rate</span><CommitInput type="number" value={ds.privilegedRate} onCommit={(v) => upd(ds.id, (t) => { t.privilegedRate = rate(v); })} /></label>
              <label className="space-y-0.5"><span className="text-muted-foreground">Comparison group rate</span><CommitInput type="number" value={ds.unprivilegedRate} onCommit={(v) => upd(ds.id, (t) => { t.unprivilegedRate = rate(v); })} /></label>
              <label className="flex h-8 items-center gap-1.5"><input type="checkbox" checked={ds.documented} onChange={(e) => upd(ds.id, (t) => { t.documented = e.target.checked; })} />Documented</label>
            </div>
            <div className="mt-1.5">{note}</div>
          </div>
        ))}
        <p className="rounded-md border border-dashed p-2 text-[11px] text-muted-foreground"><span className="font-semibold">Heuristic.</span> {BIAS_DISCLAIMER} Threshold {DI_THRESHOLD}.</p>
      </CardContent>
    </Card>
  );
}
