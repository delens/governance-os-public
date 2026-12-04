import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CircleAlert, CircleCheck, CircleDashed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/gov/help";
import { cn } from "@/lib/utils";
import { traceChains, type TraceChain, type TraceHop } from "@/domain/engine/traceability";
import type { ModelState } from "@/domain/types";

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
    <span className={cn("flex flex-col items-center px-1 text-[10px] leading-tight", tone)} title={`Flow ${h.flow.id}: ${label}`}>
      <ArrowRight className="h-4 w-4" aria-hidden />
      <span>{label}</span>
    </span>
  );
}

function SystemChip({ name, layer, broken }: { name: string; layer?: string | undefined; broken?: boolean }) {
  return (
    <span className={cn("rounded-md border bg-card px-2 py-1 text-xs", broken && "border-destructive text-destructive")}>
      <span className="font-medium">{name}</span>
      {layer && <span className="block text-[10px] text-muted-foreground">{layer}</span>}
    </span>
  );
}

/** Batch, lot and material traceability: the chain of documented flows and a recall-readiness verdict. */
export function TraceabilityView({ m }: { m: ModelState }) {
  const chains = traceChains(m);
  const [pick, setPick] = useState<string | null>(null);
  if (!chains.length)
    return <EmptyState title="No batch, lot or material element yet" body="Recall readiness follows critical data elements whose name contains batch, lot, serial, material or SKU. Add one in the catalogue and document the flows that carry it." />;
  const current = chains.find((c) => c.cdeId === pick) ?? chains.find((c) => c.status === "at-risk") ?? chains[0]!;
  const brokenAt = new Set(current.breaks.map((b) => b.systemId));
  return (
    <div className="space-y-4" data-testid="traceability">
      <p className="max-w-3xl text-sm text-muted-foreground">
        In a recall you must find every affected lot, from the supplier and production to the customer it was shipped to. This view follows each batch, lot or material element through the documented data flows. It is recall-ready when the chain runs from a source system to where the data is used or shipped, with no manual step that nobody reconciles. Flows are edited in <Link to="/catalog" search={{ tab: "systems" }} className="underline">Catalogue → Systems</Link>.
      </p>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center gap-2 pb-2">
          <CardTitle className="text-sm">Chain for</CardTitle>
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
      <Card>
        <CardHeader className="pb-1"><CardTitle className="text-sm">Recall readiness by element</CardTitle></CardHeader>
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
