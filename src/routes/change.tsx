import { FieldHelp } from "@/components/gov/help";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Megaphone, Plus, Users } from "lucide-react";
import { PageHeader, RoleSelect, Stat } from "@/components/gov/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useGov, useModel } from "@/store/model";
import { ADOPTION_CHECKPOINTS, COMMS_STATUSES, PRACTICE_METRICS, type CommsItem, type CommsStatus, COMMS_CHANNELS, COMMS_CADENCES } from "@/domain/practice";
import { defaultRoleIds, roleLabel } from "@/domain/engine/helpers";
import { metricCurrent } from "@/domain/engine/practice";
import { newId } from "@/domain/engine/ids";
import { StackTable } from "@/components/gov/StackTable";
import { SectionHeader, StatusBadge } from "@/components/gov/section";
import { EmptyState } from "@/components/gov/help";
import { usePhoneWidth } from "@/lib/paging";

export const Route = createFileRoute("/change")({
  head: () => ({ meta: [
    { title: "Adoption · Governance OS" },
    { name: "description", content: "Communication plan and adoption checkpoints for your data governance operating model." },
    { property: "og:title", content: "Adoption · Governance OS" },
    { property: "og:description", content: "Communication plan and adoption checkpoints." },
  ] }),
  component: ChangePage,
});

function ChangePage() {
  const m = useModel();
  const delivered = PRACTICE_METRICS.find((d) => d.id === "change-m1")!;
  const adopt = PRACTICE_METRICS.find((d) => d.id === "change-m2")!;
  return (
    <div className="space-y-6">
      <PageHeader title="Adoption" desc="The operating model only works if people actually use it. This page holds the communication plan and the adoption checkpoints."
        actions={<><Button asChild variant="outline"><Link to="/protect">Responsible use</Link></Button><Button asChild variant="outline"><Link to="/missions">Mission practices</Link></Button></>} />
      <div className="grid grid-cols-2 gap-3" data-testid="adoption-stats">
        <Stat label="Communications delivered" value={`${metricCurrent(m, delivered)}%`} sub={`${m.commsPlan.filter((c) => c.status === "Done").length} of ${m.commsPlan.length} in the plan`} />
        <Stat label="Average adoption score" value={`${metricCurrent(m, adopt)} / 5`} sub="Awareness, desire, knowledge, ability, reinforcement" tone={metricCurrent(m, adopt) >= 4 ? "good" : metricCurrent(m, adopt) >= 3 ? "warn" : "bad"} />
      </div>
      <Adoption />
      <CommsPlan />
    </div>
  );
}


function Adoption() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  return (
    <Card>
      <SectionHeader icon={Users} title="Adoption checkpoints" desc="Score each stage from 1 (not started) to 5 (embedded). The weakest stage is where to focus next." />
      <CardContent className="grid gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-5">
        {ADOPTION_CHECKPOINTS.map((c) => {
          const v = m.adoption?.[c.id] ?? 1;
          return (
            <div key={c.id} className="flex flex-col rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center justify-between text-sm"><span className="font-medium">{c.name}</span><span className={cn("font-mono font-semibold", v >= 4 ? "text-success" : v >= 3 ? "text-warning-foreground" : "text-destructive")}>{v} / 5</span></div>
              <p className="mb-3 mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">{c.prompt}</p>
              <Slider min={1} max={5} step={1} value={[v]} onValueChange={([n]) => edit((x) => { x.adoption[c.id] = n ?? 1; })} aria-label={c.name} />
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function CommsPlan() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [open, setOpen] = useState(false);
  const phone = usePhoneWidth();
  const setStatus = (id: string, v: string) => edit((x) => { x.commsPlan.find((y) => y.id === id)!.status = v as CommsStatus; });
  return (
    <Card>
      <SectionHeader icon={Megaphone} title="Communication plan" desc="Who hears what, through which channel, and how often."
        action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add activity</Button>} />
      <CardContent className="pt-4">
        {m.commsPlan.length === 0 ? <EmptyState icon={Megaphone} title="No communication activities yet" body="Start with the audience most affected by the new roles, such as plant data stewards or regional sales leads." action={<Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add the first activity</Button>} /> : (
          phone ? (
            <ul className="divide-y" data-testid="comms-phone-list">
              {m.commsPlan.map((c) => (
                <li key={c.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-sm font-medium">{c.audience}</div>
                    <p className="text-xs text-muted-foreground">{c.message}</p>
                    <p className="text-xs">{[c.channel, c.cadence].filter(Boolean).join(" · ")}<span className="text-muted-foreground"> · {roleLabel(m, c.ownerRoleId)}</span></p>
                  </div>
                  <Select value={c.status} onValueChange={(v) => setStatus(c.id, v)}>
                    <SelectTrigger className="h-8 w-28 shrink-0 text-xs" aria-label={`Status of ${c.audience}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{COMMS_STATUSES.map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}</SelectContent>
                  </Select>
                </li>
              ))}
            </ul>
          ) : (
          <StackTable><TableHeader><TableRow><TableHead>Audience</TableHead><TableHead>Message</TableHead><TableHead>Channel</TableHead><TableHead>Owner</TableHead><TableHead>Cadence</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>{m.commsPlan.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{c.audience}</TableCell>
                <TableCell className="max-w-xs text-xs text-muted-foreground">{c.message}</TableCell>
                <TableCell className="text-xs">{c.channel}</TableCell>
                <TableCell className="text-xs">{roleLabel(m, c.ownerRoleId)}</TableCell>
                <TableCell className="text-xs">{c.cadence}</TableCell>
                <TableCell>
                  <StatusBadge s={c.status} />
                  <Select value={c.status} onValueChange={(v) => edit((x) => { x.commsPlan.find((y) => y.id === c.id)!.status = v as CommsStatus; })}>
                    <SelectTrigger className="h-8 w-28 text-xs print:hidden" aria-label={`Status of ${c.audience}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{COMMS_STATUSES.map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}</SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}</TableBody></StackTable>
          )
        )}
      </CardContent>
      <NewComms open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

function NewComms({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [audience, setAudience] = useState("");
  const [message, setMessage] = useState("");
  const [channel, setChannel] = useState<(typeof COMMS_CHANNELS)[number]>("Briefing");
  const [owner, setOwner] = useState<string | undefined>(() => defaultRoleIds(m).owner || undefined);
  const [cadence, setCadence] = useState("Monthly");
  const save = () => {
    const item: CommsItem = { id: newId("cm"), audience: audience.trim(), message: message.trim(), channel, channelKind: channel, ownerRoleId: owner ?? defaultRoleIds(m).owner, cadence, status: "Planned" };
    edit((x) => { x.commsPlan.push(item); });
    setAudience(""); setMessage(""); setChannel("Briefing"); onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a communication activity</DialogTitle></DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="aud">Audience</Label><Input id="aud" maxLength={80} value={audience} onChange={(e) => setAudience(e.target.value)} />
          <Label htmlFor="msg">Message</Label><Textarea id="msg" maxLength={400} value={message} onChange={(e) => setMessage(e.target.value)} />
          <Label>Channel</Label>
          <Select value={channel} onValueChange={(v) => setChannel(v as typeof channel)}>
            <SelectTrigger className="h-9" id="ch"><SelectValue /></SelectTrigger>
            <SelectContent>{COMMS_CHANNELS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
          <FieldHelp>How the message is delivered. Pick the closest channel.</FieldHelp>
          <Label>Owner</Label><RoleSelect m={m} value={owner} onChange={setOwner} />
          <Label>Cadence</Label>
          <Select value={cadence} onValueChange={setCadence}>
            <SelectTrigger className="h-9" id="cad"><SelectValue /></SelectTrigger>
            <SelectContent>{COMMS_CADENCES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!audience.trim()} onClick={save}>Add</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
