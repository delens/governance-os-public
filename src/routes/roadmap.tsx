import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { FileDown, Printer } from "lucide-react";
import { PageHeader } from "@/components/gov/ui";
import { download } from "@/lib/gov-utils";
import { Markdown } from "@/components/gov/Markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { companyLabel, fileSlug } from "@/domain/engine/helpers";
import { useModel } from "@/store/model";
import { cn } from "@/lib/utils";
import { usePhoneWidth } from "@/lib/paging";
import { buildRoadmap, PHASES, policyLibraryMarkdown, type RoadmapItem } from "@/domain/engine/knowledge";
import { horizonLabel, ninetyDayPlan } from "@/domain/engine/ninety-day-plan";
import { MISSIONS } from "@/domain/missions";
import { roleLabel } from "@/domain/engine/helpers";

export const Route = createFileRoute("/roadmap")({
  head: () => ({ meta: [
    { title: "Roadmap & policies · Governance OS" },
    { name: "description", content: "Phased improvement roadmap generated from assessment gaps and missing outputs, plus a generated policy and standards library." },
    { property: "og:title", content: "Roadmap & policies · Governance OS" },
    { property: "og:description", content: "Phased roadmap and policy library generated from the model." },
  ] }),
  component: Roadmap,
});

const KIND: Record<RoadmapItem["kind"], string> = { maturity: "Maturity", artefact: "Output", accountability: "Accountability" };

function roadmapMarkdown(items: RoadmapItem[], label: (id: string) => string, company: string) {
  return [`# ${company} · Data management roadmap`, ...PHASES.map((p) => [`## ${p}`, ...items.filter((i) => i.phase === p).map((i) => `- **${i.area}** — ${i.title} (owner: ${label(i.ownerRoleId)}, effort ${i.effort}). ${i.why}`)].join("\n"))].join("\n\n");
}

function Roadmap() {
  const m = useModel();
  const items = useMemo(() => buildRoadmap(m), [m]);
  const ninety = useMemo(() => ninetyDayPlan(m), [m]);
  const [areas, setAreas] = useState<string[]>(MISSIONS.map((a) => a.id));
  const lib = useMemo(() => policyLibraryMarkdown(m, areas), [m, areas]);
  return (
    <div className="space-y-4">
      <PageHeader title="Roadmap & policies" desc="A 90-day plan and a twelve-month roadmap built from your gaps, plus a policy library written for your roles. Both update as the model changes."
        actions={<Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</Button>} />
      <Tabs defaultValue="roadmap">
        <TabsList className="print:hidden"><TabsTrigger value="roadmap">Roadmap</TabsTrigger><TabsTrigger value="policies">Policy library</TabsTrigger></TabsList>
        <TabsContent value="roadmap" forceMount className="space-y-3 data-[state=inactive]:hidden print:!block">
          <h2 className="hidden text-lg font-semibold print:block">Roadmap</h2>
          {ninety.length > 0 && (
            <Card>
              <CardHeader className="pb-2"><CardTitle>90-day plan</CardTitle><p className="text-xs text-muted-foreground">Generated from the diagnostic: start with high-impact, lower-effort gaps, then the harder lifts.</p></CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-3">
                {([30, 60, 90] as const).map((h) => <WindowColumn key={h} label={horizonLabel(h)} items={ninety.filter((x) => x.horizon === h).map((x) => x.item)} />)}
              </CardContent>
            </Card>
          )}
          <div className="flex items-center justify-between gap-2"><div><h3 className="text-sm font-medium">Twelve-month roadmap</h3><p className="text-xs text-muted-foreground" data-testid="roadmap-rule">Ranked by urgency: vacant accountable roles, serious practice gaps and drafts waiting for sign-off first. Each phase is capped so the first quarter fits one data office.</p></div><Button variant="outline" size="sm" onClick={() => download(`${fileSlug(m)}-roadmap-v${m.version}.md`, roadmapMarkdown(items, (id) => roleLabel(m, id), companyLabel(m)), "text/markdown")}><FileDown className="h-4 w-4" />Markdown</Button></div>
          {items.length === 0 ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Nothing to plan: every target is met and all outputs are approved.</CardContent></Card> : (
            <div className="grid gap-3 lg:grid-cols-3">
              {PHASES.map((p) => (
                <PhaseCard key={p} phase={p} items={items.filter((i) => i.phase === p)} ownerLabel={(id) => roleLabel(m, id)} />
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="policies" forceMount className="space-y-3 data-[state=inactive]:hidden print:!block print:break-before-page">
          <h2 className="hidden text-lg font-semibold print:block">Policy library</h2>
          <Card><CardContent className="flex flex-wrap gap-3 p-4">
            {MISSIONS.map((a) => (
              <label key={a.id} className="flex items-center gap-1.5 text-xs"><Checkbox checked={areas.includes(a.id)} onCheckedChange={(v) => setAreas((xs) => (v ? [...xs, a.id] : xs.filter((x) => x !== a.id)))} />{a.name}</label>
            ))}
            <div className="flex-1" />
            <Button size="sm" disabled={!areas.length} onClick={() => download(`${fileSlug(m)}-policy-library-v${m.version}.md`, lib, "text/markdown")}><FileDown className="h-4 w-4" />Download library</Button>
          </CardContent></Card>
          <Card><CardContent className="mx-auto max-w-4xl p-6">{areas.length ? <Markdown md={lib} /> : <p className="text-sm text-muted-foreground">Select at least one mission.</p>}</CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Items shown per phase before "Show all" (fewer on a phone); printing always includes every item. */
const PHASE_PREVIEW = 6;
const WINDOW_PREVIEW = 3;

type PlanItem = ReturnType<typeof ninetyDayPlan>[number]["item"];

/** One 30-day window of the 90-day plan: the first few items, the rest a tap away (all of them on paper). */
function WindowColumn({ label, items }: { label: string; items: PlanItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div data-testid="plan-window">
      <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{label} <span className="font-mono normal-case">({items.length})</span></div>
      <div className="space-y-2">{items.length === 0 ? <p className="text-xs text-muted-foreground">Nothing in this window.</p> : items.map((item, n) => (
        <div key={item.id} data-testid="plan-item" className={cn("rounded border p-2", !open && n >= WINDOW_PREVIEW && "hidden print:block")}>
          <div className="flex flex-wrap items-center gap-1.5"><Badge variant="secondary" className="text-xs">{item.mission}</Badge>{item.quickWin && <Badge variant="outline" className="text-xs">Quick win</Badge>}</div>
          <div className="mt-1 text-sm font-medium">{item.title}</div>
          <p className="line-clamp-2 text-xs text-muted-foreground print:line-clamp-none" title={item.situation}>{item.situation}</p>
        </div>
      ))}
      {items.length > WINDOW_PREVIEW && (
        <Button type="button" variant="link" size="sm" className="h-auto px-0 print:hidden" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? "Show fewer" : `Show all ${items.length}`}
        </Button>
      )}</div>
    </div>
  );
}

function PhaseCard({ phase, items, ownerLabel }: { phase: string; items: RoadmapItem[]; ownerLabel: (id: string | null) => string }) {
  const [open, setOpen] = useState(false);
  const preview = usePhoneWidth() ? 3 : PHASE_PREVIEW;
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle>{phase} <span className="font-mono text-xs text-muted-foreground">({items.length})</span></CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 ? <p className="text-xs text-muted-foreground">No items.</p> : items.map((i, n) => (
          <div key={i.id} className={cn("rounded border p-2", !open && n >= preview && "hidden print:block")}>
            <div className="flex flex-wrap items-center gap-1.5"><Badge variant="secondary" className="text-xs">{i.area}</Badge><Badge variant="outline" className="text-xs">{KIND[i.kind]}</Badge><span className="ml-auto font-mono text-xs text-muted-foreground">effort {i.effort}</span></div>
            <div className="mt-1 text-sm font-medium">{i.title}</div>
            <div className="line-clamp-2 text-xs text-muted-foreground print:line-clamp-none" title={i.why}>{i.why}</div>
            <div className="mt-1 text-xs">Owner: {ownerLabel(i.ownerRoleId)}</div>
          </div>
        ))}
        {items.length > preview && (
          <Button type="button" variant="link" size="sm" className="h-auto px-0 print:hidden" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? "Show fewer" : `Show all ${items.length}`}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
