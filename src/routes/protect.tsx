import { FieldHelp } from "@/components/gov/help";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, Scale } from "lucide-react";
import { PageHeader, RoleSelect, Stat } from "@/components/gov/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useGov, useModel } from "@/store/model";
import { BiasPanel } from "@/components/gov/BiasPanel";
import { ETHICS_STATUSES, type EthicsReview, type EthicsStatus, ETHICS_HARMS, type EthicsHarm } from "@/domain/practice";
import { defaultRoleIds, roleLabel } from "@/domain/engine/helpers";
import { biasScreen } from "@/domain/engine/dq";
import { newId } from "@/domain/engine/ids";
import { StackTable } from "@/components/gov/StackTable";
import { SectionHeader, StatusBadge } from "@/components/gov/section";
import { EmptyState } from "@/components/gov/help";

export const Route = createFileRoute("/protect")({
  head: () => ({ meta: [
    { title: "Responsible use · Governance OS" },
    { name: "description", content: "Ethics reviews and AI dataset screens for your data governance operating model." },
    { property: "og:title", content: "Responsible use · Governance OS" },
    { property: "og:description", content: "Ethics reviews and AI dataset screens." },
  ] }),
  component: ProtectPage,
});


function ProtectPage() {
  const m = useModel();
  const reviews = m.ethicsReviews ?? [];
  const flagged = m.aiDatasets.map(biasScreen).filter((x) => x.flagged).length;
  return (
    <div className="space-y-6">
      <PageHeader title="Responsible use" desc="Protect sensitive data and examine significant uses — including AI — before they go live. This page holds the ethics review register and a training-data screen."
        actions={<><Button asChild variant="outline"><Link to="/ai-rules">AI data rules</Link></Button><Button asChild variant="outline"><Link to="/missions">Mission practices</Link></Button></>} />
      <div className="grid grid-cols-3 gap-2 sm:gap-3" data-testid="protect-stats">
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
        {(m.ethicsReviews ?? []).length === 0 ? <EmptyState icon={Scale} title="No ethics reviews yet" body="Log a significant data use, for example supplier performance scoring or customer churn models, so it is examined before rollout." action={<Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Log the first review</Button>} /> : (
          <StackTable><TableHeader><TableRow><TableHead>Use</TableHead><TableHead>Purpose</TableHead><TableHead>Risks</TableHead><TableHead>Owner</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>{m.ethicsReviews.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.title}</TableCell>
                <TableCell className="max-w-xs text-xs text-muted-foreground">{r.purpose}</TableCell>
                <TableCell className="max-w-xs text-xs text-muted-foreground">{r.risks}</TableCell>
                <TableCell className="text-xs">{roleLabel(m, r.ownerRoleId)}</TableCell>
                <TableCell>
                  <StatusBadge s={r.status} />
                  <Select value={r.status} onValueChange={(v) => edit((x) => { const y = x.ethicsReviews.find((z) => z.id === r.id)!; y.status = v as EthicsStatus; y.updated = new Date().toISOString().slice(0, 10); })}>
                    <SelectTrigger className="h-8 w-28 text-xs print:hidden" aria-label={`Status of ${r.title}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{ETHICS_STATUSES.map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}</SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}</TableBody></StackTable>
        )}
      </CardContent>
      <NewEthics open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

function NewEthics({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [title, setTitle] = useState(""); const [purpose, setPurpose] = useState(""); const [risks, setRisks] = useState(""); const [mitigations, setMitigations] = useState(""); const [harms, setHarms] = useState<EthicsHarm[]>([]);
  const [owner, setOwner] = useState<string | undefined>(() => defaultRoleIds(m).owner || undefined);
  const save = () => {
    const item: EthicsReview = { id: newId("er"), title: title.trim(), purpose: purpose.trim(), risks: risks.trim(), harmTypes: harms, mitigations: mitigations.trim(), ownerRoleId: owner ?? defaultRoleIds(m).owner, status: "Draft", updated: new Date().toISOString().slice(0, 10) };
    edit((x) => { x.ethicsReviews.unshift(item); });
    setTitle(""); setPurpose(""); setRisks(""); setMitigations(""); setHarms([]); onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>New ethics review</DialogTitle></DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="et">Use or initiative</Label><Input id="et" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
          <FieldHelp>A short name colleagues will recognise.</FieldHelp>
          <Label htmlFor="ep">Purpose</Label><Textarea id="ep" maxLength={400} rows={2} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          <FieldHelp>Why this use of data is being considered. Up to 400 characters.</FieldHelp>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">Risks to people or partners</legend>
            <FieldHelp>Tick every harm that could reasonably occur. Add a short note if needed.</FieldHelp>
            <ul className="grid gap-1 sm:grid-cols-2">
              {ETHICS_HARMS.map((h) => (
                <li key={h.id}><label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="rounded border" checked={harms.includes(h.id)} onChange={(e) => setHarms((cur) => e.target.checked ? [...cur, h.id] : cur.filter((x) => x !== h.id))} />
                  {h.label}
                </label></li>
              ))}
            </ul>
          </fieldset>
          <Label htmlFor="er">Risk notes (optional)</Label><Textarea id="er" maxLength={400} rows={2} value={risks} onChange={(e) => setRisks(e.target.value)} />
          <Label htmlFor="em">Mitigations</Label><Textarea id="em" maxLength={400} rows={2} value={mitigations} onChange={(e) => setMitigations(e.target.value)} />
          <FieldHelp>What you will do to reduce the risks. Up to 400 characters.</FieldHelp>
          <Label>Owner</Label><RoleSelect m={m} value={owner} onChange={setOwner} />
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!title.trim() || !purpose.trim() || harms.length === 0} onClick={save}>Create draft</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


