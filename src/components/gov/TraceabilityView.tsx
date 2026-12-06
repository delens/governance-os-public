import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CircleAlert, CircleCheck, CircleDashed, ClipboardCheck, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/gov/help";
import { cn } from "@/lib/utils";
import { recallCallList, recallDrills, traceChains, type TraceChain, type TraceHop } from "@/domain/engine/traceability";
import { recallCsv } from "@/domain/engine/audit";
import { download } from "@/lib/gov-utils";
import { companyLabel } from "@/domain/engine/helpers";
import { useGov } from "@/store/model";
import type { ModelState } from "@/domain/types";
import { printOnly } from "@/lib/print-only";

const STATUS: Record<TraceChain["status"], { label: string; tone: string; Icon: typeof CircleCheck }> = {
  ready: { label: "Recall-ready", tone: "border-success/40 bg-success/10 text-success", Icon: CircleCheck },
  "at-risk": { label: "At risk", tone: "border-destructive/40 bg-destructive/10 text-destructive", Icon: CircleAlert },
  "not-documented": { label: "No chain documented", tone: "border-warning/50 bg-warning/10 text-warning-foreground", Icon: CircleDashed },
};

function StatusBadge({ s }: { s: TraceChain["status"] }) {
  const { label, tone, Icon } = STATUS[s];
  return <Badge variant="outline" className={cn("gap-1", tone)}><Icon className="h-3 w-3" />{label}</Badge>;
}

function HopArrow({ h }: { h: TraceHop }) {
  const tone = h.manualUncontrolled ? "text-destructive" : h.flow.controlled ? "text-success" : "text-warning-foreground";
  const label = h.manualUncontrolled ? "manual, unchecked" : `${h.flow.mode.toLowerCase()}${h.flow.controlled ? ", reconciled" : ", not reconciled"}`;
  return (
    <span className={cn("flex flex-col items-center px-1 text-xs leading-tight", tone)} title={`Flow ${h.flow.id}: ${label}`}>
      <ArrowRight className="h-4 w-4" aria-hidden />
      <span>{label}</span>
    </span>
  );
}

function SystemChip({ name, layer, broken }: { name: string; layer?: string | undefined; broken?: boolean }) {
  return (
    <span className={cn("rounded-md border bg-card px-2 py-1 text-xs", broken && "border-destructive text-destructive")}>
      <span className="font-medium">{name}</span>
      {layer && <span className="block text-xs text-muted-foreground">{layer}</span>}
    </span>
  );
}

/** Batch, lot and material traceability: the chain of documented flows and a recall-readiness verdict. */
export function TraceabilityView({ m }: { m: ModelState }) {
  const chains = traceChains(m);
  const [pick, setPick] = useState<string | null>(null);
  if (!chains.length)
    return <EmptyState title="No batch, lot or material element yet" body="Recall readiness follows critical data elements whose name contains batch, lot, serial, material or SKU. Add one in the catalogue and document the flows that carry it." action={<Button asChild><Link to="/catalog" search={{ tab: "lineage" }}>Open the lineage view</Link></Button>} />;
  const current = chains.find((c) => c.cdeId === pick) ?? chains.find((c) => c.status === "at-risk") ?? chains[0]!;
  const brokenAt = new Set(current.breaks.map((b) => b.systemId));
  return (
    <div className="space-y-4" data-testid="traceability">
      <p className="max-w-3xl text-sm text-muted-foreground">
        In a recall you must find every affected lot, from the supplier and production to the customer it was shipped to. This view follows each batch, lot or material element through the documented data flows. It is recall-ready when the chain runs from a source system to where the data is used or shipped, with no manual step that nobody reconciles. Flows are edited in <Link to="/catalog" search={{ tab: "systems" }} className="underline">Catalogue → Systems</Link>.
      </p>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center gap-2 pb-2">
          <CardTitle>Chain for</CardTitle>
          <Select value={current.cdeId} onValueChange={setPick}>
            <SelectTrigger className="h-8 w-64 text-xs" aria-label="Element to trace"><SelectValue /></SelectTrigger>
            <SelectContent>{chains.map((c) => <SelectItem key={c.cdeId} value={c.cdeId}>{c.cdeName}</SelectItem>)}</SelectContent>
          </Select>
          <StatusBadge s={current.status} />
        </CardHeader>
        <CardContent className="space-y-3">
          {current.paths.length === 0 ? (
            <p className="text-sm text-muted-foreground">No data flow carries this element yet.</p>
          ) : current.paths.map((p, i) => (
            <div key={i} className="flex flex-wrap items-center gap-y-2 overflow-x-auto" data-testid="trace-path">
              <SystemChip name={p[0]!.from?.name ?? p[0]!.flow.from} layer={p[0]!.from?.layer} broken={brokenAt.has(p[0]!.flow.from)} />
              {p.map((h) => (
                <span key={h.flow.id} className="flex items-center">
                  <HopArrow h={h} />
                  <SystemChip name={h.to?.name ?? h.flow.to} layer={h.to?.layer} broken={brokenAt.has(h.flow.to)} />
                </span>
              ))}
              {brokenAt.has(p.at(-1)!.flow.to) && <span className="ml-2 text-xs font-medium text-destructive">chain stops here</span>}
            </div>
          ))}
          {(current.breaks.length > 0 || current.manualHops.length > 0) && (
            <ul className="list-disc space-y-1 pl-5 text-xs">
              {current.breaks.map((b) => <li key={b.kind + b.systemId}>{b.kind === "end" ? `Stops at "${b.systemName}": no documented flow carries it on to shipment or use.` : `Starts at "${b.systemName}", which is not a source system: where does it come from?`}</li>)}
              {current.manualHops.map((h) => <li key={h.flow.id}>{h.from?.name ?? h.flow.from} → {h.to?.name ?? h.flow.to} is keyed by hand and nobody reconciles it.</li>)}
            </ul>
          )}
        </CardContent>
      </Card>
      {current.paths.length > 0 && <RecallDrill m={m} chain={current} />}
      <Card>
        <CardHeader className="pb-1"><CardTitle>Recall readiness by element</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-xs">
            <thead><tr className="border-b text-left text-muted-foreground"><th className="p-2 font-medium">Element</th><th className="p-2 font-medium">Status</th><th className="p-2 text-right font-medium">Hops</th><th className="p-2 text-right font-medium">Breaks</th><th className="p-2 text-right font-medium">Manual, unchecked</th></tr></thead>
            <tbody>{chains.map((c) => (
              <tr key={c.cdeId} className="border-b last:border-0">
                <td className="p-2"><button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => setPick(c.cdeId)}>{c.cdeName}</button></td>
                <td className="p-2"><StatusBadge s={c.status} /></td>
                <td className="p-2 text-right font-mono">{c.hops.length}</td>
                <td className="p-2 text-right font-mono">{c.breaks.length}</td>
                <td className="p-2 text-right font-mono">{c.manualHops.length}</td>
              </tr>
            ))}</tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

/** Recall drill: pick a lot and a date and get the call list, in chain order, ready to hand out. */
function RecallDrill({ m, chain }: { m: ModelState; chain: TraceChain }) {
  const [lot, setLot] = useState("");
  const [since, setSince] = useState("");
  const rows = recallCallList(m, chain.cdeId, lot, since);
  const risky = rows.filter((r) => r.risk).length;
  const record = useGov((st) => st.recordRecallDrill);
  const drills = recallDrills(m).filter((d) => d.label.startsWith(chain.cdeName));
  const last = drills[0];
  const file = `recall-drill-${(lot.trim() || chain.cdeName).replace(/[^\w-]+/g, "-").toLowerCase()}.csv`;
  return (
    <Card data-testid="recall-drill" data-print-card>
      <CardHeader className="pb-2">
        <CardTitle>Recall drill</CardTitle>
        <p className="hidden text-sm print:block" data-testid="recall-print-heading">{companyLabel(m)} · call list for {chain.cdeName}{lot.trim() ? `, lot ${lot.trim()}` : ""}{since ? `, produced or received since ${since}` : ""}. Printed {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.</p>
        <p className="text-xs text-muted-foreground">Practise a recall before you need one: name a lot and a date, and get the systems to query in order, who to call for each and what to ask.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3 print:hidden">
          <label className="space-y-1 text-xs"><span className="block font-medium">Lot or batch</span>
            <input value={lot} onChange={(e) => setLot(e.target.value)} placeholder="e.g. L-2026-1142" className="h-8 w-48 rounded-md border bg-background px-2 text-sm" aria-label="Lot or batch number" /></label>
          <label className="space-y-1 text-xs"><span className="block font-medium">Produced or received since</span>
            <input type="date" value={since} onChange={(e) => setSince(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-sm" aria-label="Since date" /></label>
          <Button size="sm" variant="outline" onClick={() => download(file, recallCsv(rows), "text/csv;charset=utf-8")}><Download className="h-4 w-4" />Download call list (CSV)</Button>
          <Button size="sm" variant="outline" data-testid="print-call-list" onClick={() => printOnly(document.querySelector('[data-testid="recall-drill"]'))}><Printer className="h-4 w-4" />Print call list</Button>
          <Button size="sm" onClick={() => { record(chain.cdeId, lot, since); toast.success("Drill recorded", { description: "It is in the change log, and the steering report and blueprint show the last drill." }); }}><ClipboardCheck className="h-4 w-4" />Record this drill</Button>
        </div>
        <p className="text-xs text-muted-foreground" data-testid="last-drill">{last ? <>Last recorded drill: {new Date(last.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, {last.label} ({last.detail}). {drills.length > 1 ? `${drills.length} drills on record.` : ""}</> : "No drill recorded yet. Record one after you have walked through the list, so the report can show it was practised."}</p>
        <p className="text-xs">{rows.length} systems to query{risky ? <>, <span className="font-medium text-destructive">{risky} with a known weak spot</span></> : ", none with a known weak spot"}.</p>
        <ol className="space-y-2">
          {rows.map((r) => (
            <li key={r.systemId} className={cn("rounded-md border p-2 text-xs", r.risk && "border-destructive/40")}>
              <div className="flex flex-wrap items-baseline gap-x-2"><span className="font-mono text-muted-foreground">{r.step}.</span><span className="font-medium">{r.system}</span><span className="text-muted-foreground">{r.layer}</span></div>
              <div className="mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2"><span>Runs it: {r.custodian}</span><span>Answers for the data: {r.owner}</span></div>
              <div className="mt-1">Ask: {r.question}</div>
              {r.risk && <div className="mt-1 text-destructive">Watch out: {r.risk}</div>}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
