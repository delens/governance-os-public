import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AssetTrend } from "@/components/gov/AssetTrend";
import { cdeHistory } from "@/domain/engine/periods";
import { Fragment, useEffect, useMemo, useState } from "react";
import { aiRulesForCde } from "@/domain/engine/ai-rules";
import { ArrowRight, ChevronDown, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { CommitInput, PageHeader, RoleSelect, Stat } from "@/components/gov/ui";
import { ShowMore } from "@/components/gov/paging";
import { usePaged, usePhoneWidth } from "@/lib/paging";
import { roleLabel } from "@/domain/engine/helpers";
import { addHop, hopProblem, newSystem, removeHop, removeSystemFrom, systemReferences } from "@/domain/engine/estate";
import { tabSearch } from "@/lib/gov-utils";
import { csvFileName, exportFlowsCsv, exportSystemsCsv, exportTermsCsv } from "@/domain/engine/sheet-export";
import { DownloadCsvButton, FacetSelect } from "@/components/gov/ListControls";
import { matchResponsible, responsibleOptions, urlOwner, useOwnerFacet } from "@/lib/list-facets";
import { FILTER_FROM } from "@/lib/filtered-list";
import { FilterBox } from "@/components/gov/FilterBox";
import { matchesQuery } from "@/domain/engine/search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { EmptyState, FieldHelp } from "@/components/gov/help";
import { NewCdeDialog } from "@/components/gov/Creators";
import { flowsForCde, glossaryStats, lineagePath, nextTermStatus, termBlockers, termOverdue } from "@/domain/engine/knowledge";
import { CLASSIFICATIONS, DOMAINS, SYSTEM_LAYERS, TERM_STATUSES, type Classification, type DataFlow, type DataSystem, type Domain, type SystemLayer, type SystemKind, type Nis2Status, type GlossaryTerm, type TermStatus, SYSTEM_KINDS, NIS2_STATUSES } from "@/domain/types";
import { nis2Concerns } from "@/domain/engine/registers";
import { measureGaps } from "@/domain/engine/nis2";
import { Nis2Measures } from "@/components/gov/Nis2Measures";
import { newId } from "@/domain/engine/ids";

export const Route = createFileRoute("/catalog")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; q?: string; owner?: string } => ({ ...tabSearch(s), ...(typeof s["q"] === "string" && s["q"] ? { q: s["q"].slice(0, 80) } : {}), ...urlOwner(s) }),
  head: () => ({ meta: [
    { title: "Catalogue & lineage · Governance OS" },
    { name: "description", content: "Business glossary with term lifecycle, system catalogue and CDE lineage for your organisation." },
    { property: "og:title", content: "Catalogue & lineage · Governance OS" },
    { property: "og:description", content: "Business glossary, system catalogue and lineage." },
  ] }),
  component: Catalog,
});

const STATUS_TONE: Record<TermStatus, string> = {
  Draft: "bg-muted text-muted-foreground",
  "In review": "border-warning/40 bg-warning/20 text-warning-foreground",
  Approved: "border-success/40 bg-success/10 text-success",
  Deprecated: "border-destructive/30 bg-destructive/10 text-destructive line-through",
};
const today = () => new Date().toISOString().slice(0, 10);

function Catalog() {
  const { tab } = Route.useSearch();
  const nav = useNavigate({ from: "/catalog" });
  const m = useModel();
  const st = glossaryStats(m);
  return (
    <div className="space-y-4">
      <PageHeader title="Catalogue & lineage" desc="Metadata at work: the business glossary with an owner-driven term lifecycle, the system catalogue, and lineage of every critical data element from source to report." />
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Stat label="Approved terms" value={`${st.approved} / ${st.total}`} sub={`${st.review} in review · ${st.draft} draft`} />
        <Stat label="CDEs linked to an approved term" value={`${st.cdeLinkedPct}%`} tone={st.cdeLinkedPct >= 80 ? "good" : st.cdeLinkedPct >= 50 ? "warn" : "bad"} />
        <Stat label="Terms past review date" value={st.overdue} tone={st.overdue ? "warn" : "good"} />
        <Stat label="Manual flows" value={m.flows.filter((f) => f.mode === "Manual").length} sub={`${m.flows.filter((f) => !f.controlled).length} flows without control`} tone={m.flows.some((f) => f.mode === "Manual" && !f.controlled) ? "bad" : "good"} />
      </div>
      <Tabs value={tab ?? "glossary"} onValueChange={(v) => nav({ search: { tab: v } })}>
        <TabsList><TabsTrigger value="glossary">Business glossary</TabsTrigger><TabsTrigger value="lineage">Lineage</TabsTrigger><TabsTrigger value="systems">Systems</TabsTrigger></TabsList>
        <TabsContent value="glossary"><Glossary /></TabsContent>
        <TabsContent value="lineage"><Lineage /></TabsContent>
        <TabsContent value="systems"><Systems /></TabsContent>
      </Tabs>
    </div>
  );
}

/** Search box that starts from the ?q= in the address, so a hit in Quick search lands on the filtered list. */
function useSearchBox() {
  const { q: fromUrl } = Route.useSearch();
  const [q, setQ] = useState(fromUrl ?? "");
  useEffect(() => { if (fromUrl !== undefined) setQ(fromUrl); }, [fromUrl]);
  return [q, setQ] as const;
}

function Glossary() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [q, setQ] = useSearchBox();
  const [owner, setOwner] = useOwnerFacet(Route.useSearch().owner);
  const [status, setStatus] = useState<"all" | TermStatus>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const rows = m.terms.filter((t) => (status === "all" || t.status === status) && matchResponsible(t.ownerRoleId, t.stewardRoleId, owner) && (t.name + " " + t.definition + " " + t.synonyms.join(" ")).toLowerCase().includes(q.toLowerCase()));
  const paged = usePaged(rows, `${q}|${status}|${owner}`);
  const sel = m.terms.find((t) => t.id === open);
  const role = (id: string | null) => m.roles.find((r) => r.id === id)?.name;
  const move = (t: GlossaryTerm, to: TermStatus, note: string) => edit((x) => {
    const y = x.terms.find((z) => z.id === t.id)!;
    y.status = to; y.updated = today();
    if (to === "Approved") y.reviewDue = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
    y.history.push({ at: new Date().toISOString(), status: to, note });
  });
  return (
    <Card><CardContent className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/20 p-2">
        <div className="relative w-full sm:w-80"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search terms" className="h-9 w-full pl-8 text-sm" aria-label="Search glossary" /></div>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="h-8 w-40 text-xs" aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All statuses</SelectItem>{TERM_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
        </Select>
        <FacetSelect label="Owner or steward" testId="filter-owner" value={owner} onChange={setOwner} options={responsibleOptions(m.terms, m.roles, owner)} />
        <div className="flex-1" />
        <DownloadCsvButton fileName={csvFileName(m, "glossary")} csv={exportTermsCsv(m)} disabled={m.terms.length === 0} testId="export-glossary" />
        <Button size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />New term</Button>
      </div>
      <details className="text-xs text-muted-foreground"><summary className="w-fit cursor-pointer rounded focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">How a term gets approved</summary><div className="mt-1.5 flex flex-wrap items-center gap-1">{TERM_STATUSES.map((s, i) => <span key={s} className="flex items-center gap-1"><Badge variant="outline" className={cn("text-xs", STATUS_TONE[s])}>{s}</Badge>{i < 3 && <ArrowRight className="h-3 w-3" />}</span>)} · Approval needs an owner, a steward and a definition. Click a term for its details.</div></details>
      {m.terms.length === 0 ? (
        <EmptyState title="No glossary terms yet" body="Write down what your key business words mean, such as active customer or net sales, so everyone uses the same definition."
          action={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add your first term</Button>} hint="Start with the words people argue about most." />
      ) : rows.length === 0 ? <div className="rounded border border-dashed p-8 text-center text-sm text-muted-foreground">No terms match. Clear the filters or add a new term.</div> : (
        <Table className="stack-table"><TableHeader><TableRow><TableHead>Term</TableHead><TableHead>Status</TableHead><TableHead>Owner</TableHead></TableRow></TableHeader>
          <TableBody>{paged.shown.map((t) => (
            <TableRow key={t.id} className="cursor-pointer" onClick={() => setOpen(t.id)}>
              <TableCell data-sc="title"><button type="button" className="text-left font-medium hover:underline" onClick={() => setOpen(t.id)}>{t.name}</button><div className="line-clamp-1 max-w-md text-xs text-muted-foreground">{t.definition}</div></TableCell>
              <TableCell data-label="Status"><Badge variant="outline" className={cn("text-xs", STATUS_TONE[t.status])}>{t.status}</Badge>{termOverdue(t) && <span className="ml-1.5 text-xs font-semibold text-warning-foreground">Review overdue</span>}</TableCell>
              <TableCell data-label="Owner" className={cn("text-xs", !t.ownerRoleId && "text-destructive")}>{role(t.ownerRoleId) ?? "No owner"}</TableCell>
            </TableRow>
          ))}</TableBody></Table>
      )}
      <ShowMore paged={paged} noun="terms" />
      <Sheet open={!!sel} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {sel && (() => {
            const next = nextTermStatus(sel.status); const blockers = termBlockers(sel);
            const set = (fn: (t: GlossaryTerm) => void) => edit((x) => { const y = x.terms.find((z) => z.id === sel.id)!; fn(y); y.updated = today(); });
            return (<>
              <SheetHeader><SheetTitle>{sel.name}</SheetTitle><SheetDescription>{sel.domain} · {sel.classification} · updated {sel.updated} · review due <span className={cn(termOverdue(sel) && "font-semibold text-warning-foreground")}>{sel.reviewDue}{termOverdue(sel) && " (overdue)"}</span></SheetDescription></SheetHeader>
              <div className="mt-4 space-y-3 text-sm">
                <div><Label>Definition</Label><Textarea value={sel.definition} onChange={(e) => set((t) => { t.definition = e.target.value; })} rows={3} /></div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Owner</Label><RoleSelect m={m} value={sel.ownerRoleId} allowNone onChange={(v) => set((t) => { t.ownerRoleId = v ?? null; })} /></div>
                  <div><Label>Steward</Label><RoleSelect m={m} value={sel.stewardRoleId} allowNone onChange={(v) => set((t) => { t.stewardRoleId = v ?? null; })} /></div>
                  <div><Label>Classification</Label><Select value={sel.classification} onValueChange={(v) => set((t) => { t.classification = v as Classification; })}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{CLASSIFICATIONS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
                  <div><Label>Synonyms</Label><Input className="h-8 text-xs" value={sel.synonyms.join(", ")} onChange={(e) => set((t) => { t.synonyms = e.target.value.split(",").map((s) => s.trim()).filter(Boolean); })} /></div>
                </div>
                <div><Label>Implemented by CDEs</Label><div className="mt-1 flex flex-wrap gap-1">{sel.cdeIds.length ? sel.cdeIds.map((c) => <Badge key={c} variant="secondary">{m.cdes.find((x) => x.id === c)?.name ?? c}</Badge>) : <span className="text-xs text-muted-foreground">None</span>}</div></div>
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  {next && <Button size="sm" disabled={blockers.length > 0} onClick={() => move(sel, next, next === "Approved" ? "Approved by owner" : "Submitted for review")}>{next === "Approved" ? "Approve" : "Submit for review"}</Button>}
                  {sel.status === "Approved" && <Button size="sm" variant="outline" onClick={() => move(sel, "Approved", "Definition re-confirmed by owner")}>Re-confirm (reset review date)</Button>}
                  {sel.status === "In review" && <Button size="sm" variant="outline" onClick={() => move(sel, "Draft", "Returned to draft")}>Return to draft</Button>}
                  {sel.status !== "Deprecated" && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => move(sel, "Deprecated", "Deprecated")}>Deprecate</Button>}
                  {sel.status === "Deprecated" && sel.cdeIds.length > 0 && <Button size="sm" variant="outline" onClick={() => set((t) => { t.cdeIds = []; })}>Unlink CDEs</Button>}
                </div>
                {blockers.length > 0 && <ul className="list-disc pl-5 text-xs text-destructive">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
                <div><Label>History</Label><ol className="mt-1 space-y-1 border-l pl-3 text-xs">{[...sel.history].reverse().map((h, i) => <li key={i}><span className="font-mono text-muted-foreground">{h.at.slice(0, 10)}</span> · <b>{h.status}</b> · {h.note}</li>)}</ol></div>
              </div>
            </>);
          })()}
        </SheetContent>
      </Sheet>
      <NewTerm open={adding} onClose={() => setAdding(false)} />
    </CardContent></Card>
  );
}

function NewTerm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const edit = useGov((s) => s.edit);
  const [name, setName] = useState(""); const [def, setDef] = useState(""); const [domain, setDomain] = useState<Domain>("Sales");
  const save = () => {
    const id = newId("t");
    edit((x) => { x.terms.unshift({ id, name: name.trim(), definition: def.trim(), domain, status: "Draft", ownerRoleId: null, stewardRoleId: null, cdeIds: [], synonyms: [], classification: "Internal", updated: today(), reviewDue: today(), history: [{ at: new Date().toISOString(), status: "Draft", note: "Created" }] }); });
    setName(""); setDef(""); onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent><DialogHeader><DialogTitle>New glossary term</DialogTitle></DialogHeader>
        <div className="space-y-2"><Label htmlFor="tn">Name</Label><Input id="tn" value={name} onChange={(e) => setName(e.target.value)} />
          <Label htmlFor="td">Definition</Label><Textarea id="td" value={def} onChange={(e) => setDef(e.target.value)} />
          <Label>Domain</Label><Select value={domain} onValueChange={(v) => setDomain(v as Domain)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{DOMAINS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent></Select></div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!name.trim()} onClick={save}>Create draft</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const LINEAGE_PICK_MAX = 100;

function Lineage() {
  const m = useModel();
  const [selected, setCde] = useState<string>(m.cdes.some((c) => c.id === "cde-rev") ? "cde-rev" : (m.cdes[0]?.id ?? ""));
  // The picked element can disappear (workspace switch, delete): fall back to the first one that exists.
  const cde = m.cdes.some((c) => c.id === selected) ? selected : (m.cdes[0]?.id ?? "");
  const [addingCde, setAddingCde] = useState(false);
  const [addingHop, setAddingHop] = useState(false);
  const edit = useGov((s) => s.edit);
  const path = useMemo(() => lineagePath(m, cde), [m, cde]);
  const flows = flowsForCde(m, cde);
  const el = m.cdes.find((c) => c.id === cde);
  const term = m.terms.find((t) => t.cdeIds.includes(cde));
  const name = (id: string) => m.systems.find((s) => s.id === id)?.name ?? id;
  // With hundreds of elements the picker needs a search: it lists the matches (capped) and always keeps the one on screen.
  const [cdeQ, setCdeQ] = useSearchBox();
  const matching = m.cdes.filter((c) => matchesQuery(cdeQ, c.name, c.domain));
  const pickable = [...(matching.some((c) => c.id === cde) || !el ? [] : [el]), ...matching.slice(0, LINEAGE_PICK_MAX)];
  if (m.cdes.length === 0) return (
    <>
      <EmptyState title="No critical data elements yet" body="Add the pieces of data the business cannot run without, such as customer address or unit price. Then you can follow each one from source to report."
        action={<Button onClick={() => setAddingCde(true)}><Plus className="h-4 w-4" />Add a critical data element</Button>} />
      <NewCdeDialog open={addingCde} onClose={() => setAddingCde(false)} onCreated={setCde} />
    </>
  );
  return (
    <div className="space-y-3">
      <Card><CardContent className="flex flex-wrap items-center gap-3 p-4">
        <Label>Critical data element</Label>
        <Button size="sm" variant="outline" className="order-last" onClick={() => setAddingCde(true)}><Plus className="h-4 w-4" />Add</Button>
        <DownloadCsvButton fileName={csvFileName(m, "lineage-hops")} csv={exportFlowsCsv(m)} disabled={m.flows.length === 0} testId="export-flows" className="order-last" label="Download all hops" />
        <NewCdeDialog open={addingCde} onClose={() => setAddingCde(false)} onCreated={setCde} />
        {(m.cdes.length > FILTER_FROM || cdeQ) && <FilterBox value={cdeQ} onChange={setCdeQ} label="Find a data element" placeholder="Find a data element" />}
        <Select value={cde} onValueChange={setCde}><SelectTrigger className="h-8 w-64 text-xs" aria-label="Select CDE"><SelectValue /></SelectTrigger><SelectContent>{pickable.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}{matching.length > LINEAGE_PICK_MAX && <div className="px-2 py-1.5 text-xs text-muted-foreground">Showing the first {LINEAGE_PICK_MAX} of {matching.length}. Type more of the name.</div>}</SelectContent></Select>
        {cdeQ && <span className="text-xs text-muted-foreground" data-testid="lineage-count">{matching.length} of {m.cdes.length}</span>}
        {el && <span className="text-xs text-muted-foreground">Documented lineage coverage <b className="font-mono text-foreground">{el.lineageCoverage}%</b> · glossary term {term ? <b className="text-foreground">{term.name} ({term.status})</b> : <b className="text-destructive">none</b>} {el.regulatoryReports.length > 0 && <> · used in {el.regulatoryReports.join(", ")}</>}</span>}
        {el && (m.periods ?? []).length > 0 && <div className="basis-full"><AssetTrend points={cdeHistory(m, el.id)} testId="cde-trend" /></div>}
        {el && (
          <div className="basis-full text-xs">
            <span className="font-medium">AI rules that apply: </span>
            {aiRulesForCde(m, el.id).length === 0 ? <span className="text-muted-foreground">none. No AI usage rule names this data element yet.</span> : (
              <span className="inline-flex flex-wrap gap-1 align-middle">
                {aiRulesForCde(m, el.id).map((r) => <Link key={r.id} to="/ai-rules" className="inline-flex items-center rounded-full border px-2 py-0.5 hover:bg-muted">{r.source} · {r.permission ?? "No decision"}</Link>)}
              </span>
            )}
          </div>
        )}
      </CardContent></Card>
      <div className="grid gap-3 md:grid-cols-4" role="list" aria-label="Lineage by layer">
        {SYSTEM_LAYERS.map((layer) => (
          <div key={layer} className="space-y-2" role="listitem">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{layer}</div>
            {m.systems.filter((s) => s.layer === layer).map((s) => (
              <div key={s.id} className={cn("rounded-lg border p-2.5 text-xs shadow-xs transition-[border-color,background-color]", path.has(s.id) ? "border-primary/50 bg-primary/[0.075]" : "border-dashed text-muted-foreground")} data-on-path={path.has(s.id) ? "yes" : "no"}>
                <div className="font-medium">{s.name}</div><div className="text-muted-foreground">{s.tech}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-base">Hops carrying this element</CardTitle>
        <Button size="sm" variant="outline" disabled={m.systems.length < 2} title={m.systems.length < 2 ? "Add at least two systems on the Systems tab first" : undefined} onClick={() => setAddingHop(true)}><Plus className="h-4 w-4" />Add hop</Button></CardHeader>
        <CardContent>{flows.length === 0 ? <p className="text-sm text-muted-foreground">{m.systems.length < 2 ? "Add the systems this element passes through on the Systems tab, then record each hop here." : "No hops recorded for this element yet, so its lineage is unknown. Add each hop from where it is created to where it is used."}</p> : (
          <Table><TableHeader><TableRow><TableHead>From</TableHead><TableHead>To</TableHead><TableHead>Mode</TableHead><TableHead>Control</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{flows.map((f) => (
              <TableRow key={f.id}><TableCell>{name(f.from)}</TableCell><TableCell>{name(f.to)}</TableCell>
                <TableCell><Badge variant="outline" className={cn(f.mode === "Manual" && "border-destructive/30 text-destructive")}>{f.mode}</Badge></TableCell>
                <TableCell><FlowControl id={f.id} on={f.controlled} /></TableCell>
                <TableCell><Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Remove hop ${name(f.from)} to ${name(f.to)}`} onClick={() => edit((x) => removeHop(x, f.id, cde))}><Trash2 className="h-3.5 w-3.5" /></Button></TableCell></TableRow>
            ))}</TableBody></Table>)}
        </CardContent></Card>
      <NewHop open={addingHop} cdeId={cde} onClose={() => setAddingHop(false)} />
    </div>
  );
}

function FlowControl({ id, on }: { id: string; on: boolean }) {
  const edit = useGov((s) => s.edit);
  return <label className="flex items-center gap-2 text-xs"><Switch checked={on} onCheckedChange={(v) => edit((x) => { x.flows.find((f) => f.id === id)!.controlled = v; })} aria-label="Reconciliation control in place" />{on ? "Reconciled" : "No control"}</label>;
}

function NewHop({ open, cdeId, onClose }: { open: boolean; cdeId: string; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mode, setMode] = useState<DataFlow["mode"]>("Automated");
  const problem = hopProblem(m, from, to);
  const save = () => { if (problem) return; edit((x) => addHop(x, cdeId, from, to, mode)); setFrom(""); setTo(""); onClose(); };
  const pick = (v: string, set: (v: string) => void, label: string) => (
    <Select value={v} onValueChange={set}><SelectTrigger className="h-8 text-xs" aria-label={label}><SelectValue placeholder="Choose a system" /></SelectTrigger>
      <SelectContent>{m.systems.map((s) => <SelectItem key={s.id} value={s.id}>{s.name} · {s.layer}</SelectItem>)}</SelectContent></Select>
  );
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a hop</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">A hop is one step the data takes, for example from the order system to the warehouse.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>From</Label>{pick(from, setFrom, "From system")}</div>
          <div className="space-y-1.5"><Label>To</Label>{pick(to, setTo, "To system")}</div>
          <div className="space-y-1.5"><Label>How it moves</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as DataFlow["mode"])}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="Automated">Automated</SelectItem><SelectItem value="Manual">Manual (spreadsheet, email)</SelectItem></SelectContent></Select>
          </div>
        </div>
        {from && to && problem && <p className="text-xs text-destructive">{problem}</p>}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!!problem} onClick={save}>Add hop</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function systemFlags(s: DataSystem): string[] {
  const f: string[] = [];
  if (!s.custodianRoleId) f.push("No custodian");
  if (!s.recoveryTested) f.push("Recovery not tested");
  else if (nis2Concerns(s).includes("restore test older than 12 months")) f.push("Restore test older than 12 months");
  const open = measureGaps(s).length;
  if (open) f.push(`${open} NIS2 measure${open === 1 ? "" : "s"} to confirm`);
  return f;
}

function Systems() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [blocked, setBlocked] = useState<{ name: string; refs: { kind: string; label: string }[] } | null>(null);
  const upd = (id: string, fn: (s: DataSystem) => void) => edit((x) => { const t = x.systems.find((y) => y.id === id); if (t) fn(t); });
  const add = () => edit((x) => { x.systems.push(newSystem()); });
  const [q, setQ] = useSearchBox();
  const [openRow, setOpenRow] = useState<string | null>(null);
  const rows = m.systems.filter((s) => (s.name + " " + s.tech + " " + s.layer).toLowerCase().includes(q.toLowerCase()));
  const paged = usePaged(rows, q);
  const phone = usePhoneWidth();
  // Critical data each system sends or receives, from the documented lineage hops.
  const cdesOf = (id: string) => new Set(m.flows.filter((f) => f.from === id || f.to === id).flatMap((f) => f.cdeIds)).size;
  const personal = m.systems.filter((s) => s.personalData).length;
  const noRecovery = m.systems.filter((s) => !s.recoveryTested).length;
  const noCustodian = m.systems.filter((s) => !s.custodianRoleId).length;
  const restricted = m.systems.filter((s) => s.classification === "Restricted" || s.classification === "Confidential").length;
  const holds = (s: DataSystem) => (
    <span className="flex flex-wrap items-center gap-1">
      <Badge variant="outline" className={cn("text-xs font-normal", (s.classification === "Restricted" || s.classification === "Confidential") && "border-warning/50")}>{s.classification}</Badge>
      {s.personalData && <Badge variant="outline" className="text-xs font-normal">Personal data</Badge>}
      <span className="text-xs text-muted-foreground">{cdesOf(s.id)} critical data element{cdesOf(s.id) === 1 ? "" : "s"}</span>
    </span>
  );
  const details = (s: DataSystem) => (
                <div className="grid gap-3 py-1 text-xs sm:grid-cols-3">
                  <div className="space-y-1"><Label className="text-xs">Type</Label><Select value={s.kind ?? "other"} onValueChange={(v) => upd(s.id, (t) => { t.kind = v as SystemKind; })}><SelectTrigger className="h-8 text-xs" aria-label={`Type of ${s.name}`}><SelectValue /></SelectTrigger><SelectContent>{SYSTEM_KINDS.map((k) => <SelectItem key={k.id} value={k.id}>{k.label}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1"><Label className="text-xs">Product / technology</Label><CommitInput value={s.tech} placeholder="Product name" onCommit={(v) => upd(s.id, (t) => { t.tech = v.trim().slice(0, 60); })} /></div>
                  <div className="space-y-1"><Label className="text-xs">Classification</Label><Select value={s.classification} onValueChange={(v) => upd(s.id, (t) => { t.classification = v as Classification; })}><SelectTrigger className="h-8 text-xs" aria-label={`Classification of ${s.name}`}><SelectValue /></SelectTrigger><SelectContent>{CLASSIFICATIONS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1"><Label className="text-xs">NIS2</Label><Select value={s.nis2Status ?? "not-assessed"} onValueChange={(v) => upd(s.id, (t) => { t.nis2Status = v as Nis2Status; })}><SelectTrigger className="h-8 text-xs" aria-label={`NIS2 status of ${s.name}`}><SelectValue /></SelectTrigger><SelectContent>{NIS2_STATUSES.map((k) => <SelectItem key={k.id} value={k.id}>{k.label}</SelectItem>)}</SelectContent></Select></div>
                  <label className="flex items-center gap-2 pt-5"><Switch checked={Boolean(s.personalData)} onCheckedChange={(v) => upd(s.id, (t) => { t.personalData = v; })} aria-label={`Personal data in ${s.name}`} />Holds personal data</label>
                  <label className="flex items-center gap-2 pt-5"><Switch checked={s.recoveryTested} onCheckedChange={(v) => edit((x) => { x.systems.find((y) => y.id === s.id)!.recoveryTested = v; })} aria-label={`Recovery tested for ${s.name}`} />Recovery tested</label>
                  <div className="space-y-1"><Label className="text-xs">Last restore test</Label><CommitInput type="date" value={s.lastRestoreTest ?? ""} label={`Last restore test of ${s.name}`} onCommit={(v) => upd(s.id, (t) => { if (v) t.lastRestoreTest = v; else delete t.lastRestoreTest; })} /></div>
                  <Nis2Measures s={s} onAnswer={(field, v) => upd(s.id, (t) => { t[field] = v; })} onSuppliers={(list) => upd(s.id, (t) => { if (list.length) t.suppliers = list; else delete t.suppliers; })} />
                </div>
  );
  const remove = (s: DataSystem) => { const refs = systemReferences(m, s.id); if (refs.length) setBlocked({ name: s.name, refs }); else edit((x) => removeSystemFrom(x, s.id)); };
  if (m.systems.length === 0) return (
    <EmptyState title="No systems yet" body="List the applications, platforms and reports that hold your data. Then you can map how critical data moves between them and check that backups are tested."
      action={<Button onClick={add}><Plus className="h-4 w-4" />Add a system</Button>} />
  );
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2"><CardTitle className="whitespace-nowrap">Systems ({m.systems.length})</CardTitle><div className="flex flex-wrap items-center gap-2"><DownloadCsvButton fileName={csvFileName(m, "systems")} csv={exportSystemsCsv(m)} testId="export-systems" /><Button size="sm" onClick={add}><Plus className="h-4 w-4" />Add system</Button></div></CardHeader>
      <CardContent className="overflow-x-auto">
      <p data-testid="systems-summary" className="mb-3 rounded-lg bg-muted/30 px-3 py-2.5 text-sm leading-relaxed text-muted-foreground">
        <span className="font-mono font-semibold text-foreground">{m.systems.length}</span> systems · <span className="font-mono font-semibold text-foreground">{restricted}</span> hold confidential or restricted data · <span className="font-mono font-semibold text-foreground">{personal}</span> hold personal data · <span className={cn("font-mono font-semibold", noRecovery ? "text-destructive" : "text-foreground")}>{noRecovery}</span> recovery not tested · <span className={cn("font-mono font-semibold", noCustodian ? "text-destructive" : "text-foreground")}>{noCustodian}</span> without a custodian
      </p>
      <div className="relative mb-3 w-full sm:w-80"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search systems" className="h-9 w-full pl-8 text-sm" aria-label="Search systems" /></div>
      {rows.length === 0 ? <div className="rounded border border-dashed p-8 text-center text-sm text-muted-foreground">No systems match. Clear the search or add a system.</div> : phone ? (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-card" data-testid="systems-phone-list">{paged.shown.map((s) => {
          const flags = systemFlags(s);
          const isOpen = openRow === s.id;
          return (
            <li key={s.id} className="space-y-1 p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium">{s.name}</div>
                  <div className="text-xs text-muted-foreground">{s.layer}{s.tech ? ` · ${s.tech}` : ""}</div>
                  <div className="text-xs">Custodian: {s.custodianRoleId ? roleLabel(m, s.custodianRoleId) : <span className="text-destructive">none</span>}</div>
                  <div className="mt-1">{holds(s)}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {flags.length === 0 ? <Badge variant="secondary" className="text-xs">OK</Badge> : <Badge variant="warning" className="text-xs">{flags[0]}{flags.length > 1 && ` +${flags.length - 1}`}</Badge>}
                  <div className="flex">
                    <Button size="icon" variant="ghost" className="h-9 w-9" aria-label={isOpen ? `Done editing ${s.name}` : `Edit ${s.name}`} aria-expanded={isOpen} aria-controls={`sysp-${s.id}`} onClick={() => setOpenRow(isOpen ? null : s.id)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9" aria-label={`Delete ${s.name}`} onClick={() => remove(s)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              </div>
              {isOpen && (
                <div id={`sysp-${s.id}`} className="space-y-3 rounded-md bg-muted/30 p-2">
                  <div className="space-y-1"><Label className="text-xs">Name</Label><CommitInput className="w-full font-medium" value={s.name} label={`Name of ${s.name}`} onCommit={(v) => upd(s.id, (t) => { t.name = v.trim() || t.name; })} /></div>
                  <div className="space-y-1"><Label className="text-xs">Layer</Label><Select value={s.layer} onValueChange={(v) => upd(s.id, (t) => { t.layer = v as SystemLayer; })}><SelectTrigger className="h-9 text-xs" aria-label={`Layer of ${s.name}`}><SelectValue /></SelectTrigger><SelectContent>{SYSTEM_LAYERS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1"><Label className="text-xs">Custodian (runs the system)</Label><RoleSelect m={m} value={s.custodianRoleId} allowNone onChange={(v) => edit((x) => { x.systems.find((y) => y.id === s.id)!.custodianRoleId = v ?? null; })} /></div>
                  {details(s)}
                </div>
              )}
            </li>
          );
        })}</ul>
      ) : (
      <Table><TableHeader><TableRow><TableHead>System</TableHead><TableHead>Product</TableHead><TableHead>Layer</TableHead><TableHead>Classification</TableHead><TableHead>Data it holds</TableHead><TableHead>NIS2</TableHead><TableHead>Recovery tested</TableHead><TableHead>Custodian</TableHead><TableHead>Check</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
        <TableBody>{paged.shown.map((s) => {
          const flags = systemFlags(s);
          const isOpen = openRow === s.id;
          return (<Fragment key={s.id}>
          <TableRow>
            <TableCell><CommitInput className="w-44 font-medium" value={s.name} label={`Name of ${s.name}`} onCommit={(v) => upd(s.id, (t) => { t.name = v.trim() || t.name; })} /></TableCell>
            <TableCell><CommitInput className="w-36" value={s.tech} placeholder="e.g. SAP S/4HANA" label={`Product of ${s.name}`} onCommit={(v) => upd(s.id, (t) => { t.tech = v.trim(); })} /></TableCell>
            <TableCell><Select value={s.layer} onValueChange={(v) => upd(s.id, (t) => { t.layer = v as SystemLayer; })}><SelectTrigger className="h-8 w-32 text-xs" aria-label={`Layer of ${s.name}`}><SelectValue /></SelectTrigger><SelectContent>{SYSTEM_LAYERS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent></Select></TableCell>
            <TableCell><Select value={s.classification} onValueChange={(v) => upd(s.id, (t) => { t.classification = v as Classification; })}><SelectTrigger className={cn("h-8 w-32 text-xs", (s.classification === "Restricted" || s.classification === "Confidential") && "border-warning/50")} aria-label={`Classification of ${s.name} (table)`} data-testid="system-classification"><SelectValue /></SelectTrigger><SelectContent>{CLASSIFICATIONS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></TableCell>
            <TableCell className="min-w-36"><label className="flex items-center gap-2 text-xs"><Switch checked={Boolean(s.personalData)} onCheckedChange={(v) => upd(s.id, (t) => { t.personalData = v; })} aria-label={`Personal data in ${s.name} (table)`} data-testid="system-personal" />Personal data</label><div className="mt-0.5 text-xs text-muted-foreground">{cdesOf(s.id)} critical data element{cdesOf(s.id) === 1 ? "" : "s"}</div></TableCell>
            <TableCell><Select value={s.nis2Status ?? "not-assessed"} onValueChange={(v) => upd(s.id, (t) => { t.nis2Status = v as Nis2Status; })}><SelectTrigger className={cn("h-8 w-36 text-xs", (s.nis2Status ?? "not-assessed") === "not-assessed" && "text-muted-foreground")} aria-label={`NIS2 status of ${s.name} (table)`} data-testid="system-nis2"><SelectValue /></SelectTrigger><SelectContent>{NIS2_STATUSES.map((k) => <SelectItem key={k.id} value={k.id}>{k.label}</SelectItem>)}</SelectContent></Select></TableCell>
            <TableCell><label className={cn("flex items-center gap-2 text-xs", !s.recoveryTested && (s.personalData || s.nis2Status === "may-be-in-scope") && "font-medium text-destructive")}><Switch checked={s.recoveryTested} onCheckedChange={(v) => upd(s.id, (t) => { t.recoveryTested = v; })} aria-label={`Recovery tested for ${s.name} (table)`} data-testid="system-recovery" />{s.recoveryTested ? "Yes" : "No"}</label></TableCell>
            <TableCell className="w-56"><RoleSelect m={m} value={s.custodianRoleId} allowNone onChange={(v) => edit((x) => { x.systems.find((y) => y.id === s.id)!.custodianRoleId = v ?? null; })} className={cn(!s.custodianRoleId && "border-destructive/50")} /></TableCell>
            <TableCell>{flags.length === 0 ? <Badge variant="secondary" className="text-xs">OK</Badge> : <Badge variant="warning" className="text-xs" title={flags.join("; ")}>{flags[0]}{flags.length > 1 && ` +${flags.length - 1}`}</Badge>}</TableCell>
            <TableCell className="whitespace-nowrap text-right">
              <Button size="sm" variant="ghost" className="h-7 text-xs print:hidden" aria-expanded={isOpen} aria-controls={`sys-${s.id}`} onClick={() => setOpenRow(isOpen ? null : s.id)}><ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-180")} />Details</Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Delete ${s.name}`} onClick={() => remove(s)}><Trash2 className="h-3.5 w-3.5" /></Button>
            </TableCell>
          </TableRow>
          {isOpen && (
            <TableRow id={`sys-${s.id}`} className="bg-muted/30 hover:bg-muted/30">
              <TableCell colSpan={10}>
                {/* The table scrolls sideways inside the card; the panel stays at the left edge and as wide as the card, so nothing is cut off. */}
                <div className="sticky left-0 w-[min(60rem,calc(100vw-4rem))] lg:w-[min(60rem,calc(100vw-23rem))]" data-testid="system-details-panel">{details(s)}</div>
              </TableCell>
            </TableRow>
          )}
          </Fragment>);
        })}</TableBody></Table>)}
        <ShowMore paged={paged} noun="systems" />
        <div className="mt-2 px-1"><FieldHelp>Type is the class of system; product / technology is the short name (for example SAP S/4HANA). Tick personal data when the system holds information about people (GDPR). NIS2 applies to organisations, not single systems: mark the systems that support the services that bring you into scope, then open Details to answer the short security checklist and list the system's suppliers. This is your assessment, not a legal determination. See Learn more.</FieldHelp></div>
      </CardContent>
      <Dialog open={blocked !== null} onOpenChange={(o) => { if (!o) setBlocked(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{blocked?.name} still has lineage hops</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Remove these hops on the Lineage tab first.</p>
          <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">{blocked?.refs.map((r, i) => <li key={i}>{r.label}</li>)}</ul>
          <DialogFooter><Button variant="ghost" onClick={() => setBlocked(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
