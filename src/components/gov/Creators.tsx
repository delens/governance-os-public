import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DOMAINS, type Domain, type Workflow } from "@/domain/types";
import { useGov, useModel } from "@/store/model";
import { MissionSelect, RoleSelect } from "./ui";
import { defaultRoleIds } from "@/domain/engine/helpers";
import { newId } from "@/domain/engine/ids";

type DialogProps = { open: boolean; onClose: () => void };

/** Start a workflow for one governance process, with three editable steps. */
export function NewWorkflowDialog({ open, onClose, onCreated }: DialogProps & { onCreated?: (id: string) => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [processId, setProcessId] = useState("");
  const pid = processId || m.processes[0]?.id || "";
  const proc = m.processes.find((p) => p.id === pid);
  const save = () => {
    if (!proc) return;
    const { owner, escalation } = defaultRoleIds(m);
    const doer = m.roles.find((r) => r.id === owner);
    const boss = m.roles.find((r) => r.id === escalation) ?? doer;
    if (!doer || !boss) return;
    const id = newId("wf");
    const step = (n: number, name: string, roleId: string, slaHours: number, escalate: boolean): Workflow["steps"][number] => ({
      id: `${id}-s${n}`, name, roleId, slaHours,
      ...(escalate ? { escalationRoleId: boss.id, escalateAfterHours: Math.round(slaHours * 1.5) } : {}),
    });
    edit((x) => {
      x.workflows.push({ id, processId: proc.id, name: proc.name, steps: [
        step(1, "Request and draft", doer.id, 24, true),
        step(2, "Review", doer.id, 48, true),
        step(3, "Approve", boss.id, 24, false),
      ] });
    });
    onCreated?.(id);
    onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a workflow</DialogTitle>
          <DialogDescription>A workflow is the sequence of steps a request goes through, with a deadline for each step. You get three starter steps to edit.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Which process is it for?</Label>
          <Select value={pid} onValueChange={setProcessId}>
            <SelectTrigger aria-label="Process"><SelectValue /></SelectTrigger>
            <SelectContent>{m.processes.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
          </Select>
          {proc && <p className="text-xs text-muted-foreground">{proc.description}</p>}
          {m.roles.length === 0 && <p className="text-xs text-destructive">Add a role on the Operating model page first. Every step needs someone to do it.</p>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!proc || m.roles.length === 0} onClick={save}>Create workflow</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Add a measure you want to track. */
export function NewKpiDialog({ open, onClose }: DialogProps) {
  const edit = useGov((s) => s.edit);
  const [name, setName] = useState("");
  const [formula, setFormula] = useState("");
  const [unit, setUnit] = useState("%");
  const [target, setTarget] = useState("90");
  const [direction, setDirection] = useState<"higher" | "lower">("higher");
  const [missionId, setMissionId] = useState<string | undefined>("decide");
  const save = () => {
    edit((x) => {
      x.kpis.push({ id: newId("kpi"), name: name.trim(), formula: formula.trim() || "Describe how it is calculated", target: Number(target) || 0, current: 0, unit: unit.trim() || "%", direction, history: [], ...(missionId ? { missionId } : {}) });
    });
    setName(""); setFormula(""); setMissionId("decide"); onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a measure</DialogTitle>
          <DialogDescription>A measure (KPI) is a number you track to see whether governance is working. Example: share of critical data with a named owner.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="kn">Name</Label><Input id="kn" value={name} onChange={(e) => setName(e.target.value)} placeholder="Critical data with a named owner" />
          <Label htmlFor="kf">How it is calculated</Label><Input id="kf" value={formula} onChange={(e) => setFormula(e.target.value)} placeholder="Owned items / all items" />
          <div className="grid grid-cols-3 gap-2">
            <div><Label htmlFor="ku">Unit</Label><Input id="ku" value={unit} onChange={(e) => setUnit(e.target.value)} /></div>
            <div><Label htmlFor="kt">Target</Label><Input id="kt" type="number" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
            <div><Label>Better when</Label>
              <Select value={direction} onValueChange={(v) => setDirection(v as "higher" | "lower")}>
                <SelectTrigger aria-label="Direction"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="higher">Higher</SelectItem><SelectItem value="lower">Lower</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <Label>Mission it reports to</Label>
          <MissionSelect label="Mission" value={missionId} onChange={setMissionId} className="h-9 w-full" />
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!name.trim()} onClick={save}>Add measure</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Add a critical data element: a piece of data the business cannot run without. */
export function NewCdeDialog({ open, onClose, onCreated }: DialogProps & { onCreated?: (id: string) => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [name, setName] = useState("");
  const [domain, setDomain] = useState<Domain>("Sales");
  const [owner, setOwner] = useState<string | undefined>(undefined);
  const save = () => {
    const id = newId("cde");
    edit((x) => {
      x.cdes.push({ id, name: name.trim(), domain, ownerRoleId: owner ?? null, stewardRoleId: null, regulatoryReports: [], lineageCoverage: 0, certified: false });
    });
    setName(""); setOwner(undefined); onCreated?.(id); onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a critical data element</DialogTitle>
          <DialogDescription>This is a piece of data the business cannot run without, such as customer address or unit price. Give it an owner.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="cn">Name</Label><Input id="cn" value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer delivery address" />
          <Label>Area</Label>
          <Select value={domain} onValueChange={(v) => setDomain(v as Domain)}>
            <SelectTrigger aria-label="Area"><SelectValue /></SelectTrigger>
            <SelectContent>{DOMAINS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
          </Select>
          <Label>Owner (optional now)</Label>
          <RoleSelect m={m} value={owner} allowNone onChange={setOwner} className="w-full" />
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!name.trim()} onClick={save}>Add element</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
