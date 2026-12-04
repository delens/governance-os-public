import { useState } from "react";
import { Plus, Shield, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { BIAS_DISCLAIMER, biasScreen, DI_THRESHOLD } from "@/domain/engine/dq";
import type { AiDataset } from "@/domain/types";
import { useGov, useModel } from "@/store/model";
import { CommitInput, RoleSelect } from "./ui";
import { EmptyState, FieldHelp } from "./help";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { newId } from "@/domain/engine/ids";

const fmt = (n: number) => n.toLocaleString("en-US");
const rate = (v: string) => Math.min(1, Math.max(0, Number(v) || 0));

/** Screen of datasets used to train or feed AI systems. One shared panel, used on Responsible use. */
export function BiasPanel() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [adding, setAdding] = useState(false);
  const upd = (id: string, fn: (d: AiDataset) => void) => edit((x) => { const t = x.aiDatasets.find((d) => d.id === id); if (t) fn(t); });
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b pb-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-md bg-accent p-1.5 text-accent-foreground"><Shield className="h-4 w-4" /></div>
          <div><CardTitle className="text-base">AI training-data screen</CardTitle><CardDescription className="mt-0.5 text-xs">Document origin and preparation, and look at group outcome rates before a model is used to make or influence decisions.</CardDescription></div>
        </div>
        {m.aiDatasets.length > 0 && <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add dataset</Button>}
      </CardHeader>
      <CardContent className="space-y-2 pt-4 text-xs">
        {m.aiDatasets.length === 0 ? (
          <EmptyState title="No AI datasets yet" body="Record each dataset used to train or feed an AI system, such as order history behind a demand forecast."
            action={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add an AI dataset</Button>} />
        ) : m.aiDatasets.map(biasScreen).map(({ ds, ratio, flagged, note }) => (
          <div key={ds.id} className={cn("rounded-md border p-3", flagged && "border-warning/50 bg-warning/10")}>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{ds.name}</span>
              <span className={cn("ml-auto font-mono font-semibold", flagged ? "text-warning-foreground" : "text-success")}>DI {ratio ?? "n/a"}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Remove ${ds.name}`} onClick={() => edit((x) => { x.aiDatasets = x.aiDatasets.filter((d) => d.id !== ds.id); })}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
            <div className="text-muted-foreground">{ds.system} · {ds.protectedAttribute} · {fmt(ds.rows)} rows</div>
            <div className="mt-2 grid grid-cols-3 items-end gap-2">
              <label className="space-y-0.5"><span className="text-muted-foreground">Reference group rate (0–1)</span><CommitInput type="number" min={0} max={1} value={ds.privilegedRate} onCommit={(v) => upd(ds.id, (t) => { t.privilegedRate = rate(v); })} /></label>
              <label className="space-y-0.5"><span className="text-muted-foreground">Comparison group rate (0–1)</span><CommitInput type="number" min={0} max={1} value={ds.unprivilegedRate} onCommit={(v) => upd(ds.id, (t) => { t.unprivilegedRate = rate(v); })} /></label>
              <label className="flex h-8 items-center gap-1.5"><input type="checkbox" checked={ds.documented} onChange={(e) => upd(ds.id, (t) => { t.documented = e.target.checked; })} />Documented</label>
            </div>
            <div className="mt-1.5">{note}</div>
          </div>
        ))}
        <p className="rounded-md border border-dashed p-2 text-[11px] text-muted-foreground"><span className="font-semibold">Heuristic.</span> {BIAS_DISCLAIMER} Threshold {DI_THRESHOLD}.</p>
      </CardContent>
      <NewAiDatasetDialog open={adding} onClose={() => setAdding(false)} />
    </Card>
  );
}

function NewAiDatasetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [name, setName] = useState("");
  const [system, setSystem] = useState("");
  const [attr, setAttr] = useState("Region");
  const [rows, setRows] = useState("10000");
  const [owner, setOwner] = useState<string | undefined>(undefined);
  const ownerId = owner ?? m.roles[0]?.id ?? "";
  const save = () => {
    edit((x) => {
      x.aiDatasets.push({ id: newId("ai"), name: name.trim(), system: system.trim() || "Not named yet", ownerRoleId: ownerId, protectedAttribute: attr.trim() || "Not set", privilegedRate: 0.5, unprivilegedRate: 0.5, rows: Math.max(0, Number(rows) || 0), documented: false });
    });
    setName(""); setSystem(""); onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add an AI dataset</DialogTitle>
          <DialogDescription>A dataset used to train or feed an AI system. You can fill in the outcome rates for each group afterwards.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="ain">Name</Label><Input id="ain" value={name} onChange={(e) => setName(e.target.value)} placeholder="Order history 2023-2025" />
          <Label>AI system it feeds</Label>
          <Select value={system || "__other"} onValueChange={(v) => setSystem(v === "__other" ? "" : v)}>
            <SelectTrigger className="h-9" id="ais"><SelectValue placeholder="Pick a system or approved tool" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__other">Other / not in the list</SelectItem>
              {m.systems.map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
              {(m.aiTools ?? []).map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {(!system || !(m.systems.some((s) => s.name === system) || (m.aiTools ?? []).some((s) => s.name === system))) && (
            <Input className="mt-1" maxLength={80} value={system} onChange={(e) => setSystem(e.target.value)} placeholder="Name the system if it is not listed" />
          )}
          <FieldHelp>Prefer a catalogue system or an approved AI tool. Rates below must be between 0 and 1.</FieldHelp>
          <div className="grid grid-cols-2 gap-2">
            <div><Label htmlFor="aia">Group to compare by</Label><Input id="aia" value={attr} onChange={(e) => setAttr(e.target.value)} /></div>
            <div><Label htmlFor="air">Rows</Label><Input id="air" type="number" value={rows} onChange={(e) => setRows(e.target.value)} /></div>
          </div>
          <Label>Owner</Label><RoleSelect m={m} value={ownerId} onChange={setOwner} className="w-full" />
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!name.trim() || !ownerId} onClick={save}>Add dataset</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
