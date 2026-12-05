import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Pencil, Plus, Trash2, UserX } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CommitInput, PageHeader, RoleSelect } from "@/components/gov/ui";
import { tabSearch } from "@/lib/gov-utils";
import { csvFileName, exportCdesCsv } from "@/domain/engine/sheet-export";
import { DownloadCsvButton, FacetSelect } from "@/components/gov/ListControls";
import { matchResponsible, responsibleOptions, urlOwner, useOwnerFacet } from "@/lib/list-facets";
import { urlQuery, useUrlQuery } from "@/lib/url-query";
import { matchesQuery } from "@/domain/engine/search";
import { FilterBox } from "@/components/gov/FilterBox";
import { EmptyState } from "@/components/gov/help";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PhoneCollapse } from "@/components/gov/PhoneCollapse";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { ShowMore } from "@/components/gov/paging";
import { usePaged, usePhoneWidth } from "@/lib/paging";
import { ORG_MODELS } from "@/domain/practice";
import { checkRaciRow, RACI_MEANING, raciAssignments } from "@/domain/engine/raci";
import { companyLabel, defaultRoleIds, getRole, isVacant, needsPerson } from "@/domain/engine/helpers";
import { removeRoleFrom, roleItems, roleItemsCsv, roleReferences, type RoleItem, type RoleReference } from "@/domain/engine/roles";
import { download } from "@/lib/gov-utils";
import { ownerListLink, teamView, teamViewCsv } from "@/domain/engine/team-view";
import { BODY_TYPES, bodyAndDescendants, bodyReferences, newBody, newProcess, processReferences, removeBodyFrom, removeProcessFrom } from "@/domain/engine/structure";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DOMAINS, type Domain, type GovernanceBody, type ModelState, type Role, type RaciValue, MEETING_CADENCES } from "@/domain/types";
import { newId } from "@/domain/engine/ids";

export const Route = createFileRoute("/design")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; q?: string; owner?: string } => ({ ...tabSearch(s), ...urlQuery(s), ...urlOwner(s) }),
  head: () => ({ meta: [
    { title: "Operating model · Governance OS" },
    { name: "description", content: "Design governance bodies, roles, RACI and decision rights for your organisation." },
    { property: "og:title", content: "Operating model · Governance OS" },
    { property: "og:description", content: "Design governance bodies, roles, RACI and decision rights for your organisation." },
  ] }),
  component: Design,
});

const TABS = ["model", "roles", "raci", "rights"] as const;

function Design() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const current = TABS.includes(tab as (typeof TABS)[number]) ? tab! : "model";
  const [editRole, setEditRole] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <PageHeader title="Operating model" desc="Define who decides what: governance bodies and roles, RACI per governance process, and decision rights with escalation paths." />
      <Tabs value={current} onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}>
        <TabsList>
          <TabsTrigger value="model">Operating model</TabsTrigger>
          <TabsTrigger value="roles">Roles</TabsTrigger>
          <TabsTrigger value="raci">RACI</TabsTrigger>
          <TabsTrigger value="rights">Decision rights</TabsTrigger>
        </TabsList>
        <TabsContent value="model"><ModelTab onEdit={setEditRole} /></TabsContent>
        <TabsContent value="roles"><RolesTab onEdit={setEditRole} /></TabsContent>
        <TabsContent value="raci"><RaciTab /></TabsContent>
        <TabsContent value="rights"><RightsTab /></TabsContent>
      </Tabs>
      <RoleSheet roleId={editRole} onClose={() => setEditRole(null)} />
    </div>
  );
}

/* ---------- Operating model diagram ---------- */

function RoleChip({ m, r, onEdit }: { m: ModelState; r: Role; onEdit: (id: string) => void }) {
  const vacant = isVacant(r);
  const unnamed = needsPerson(r) && r.template;
  const noBackup = vacant && (!r.backupRoleId || isVacant(getRole(m, r.backupRoleId)));
  return (
    <button type="button" onClick={() => onEdit(r.id)}
      className={cn("w-full rounded-md border bg-background px-2 py-1 text-left text-xs transition-colors hover:bg-muted")}>
      <div className="font-medium">{r.name}</div>
      <div className={cn("flex items-center gap-1 text-muted-foreground", vacant && "text-destructive")}>
        {vacant ? <><UserX className="h-3 w-3" /><span>Vacant{noBackup && " · no backup"}</span></>
          : unnamed ? <span>Assign a person</span>
          : <>{r.holder} · {r.capacity}%</>}
      </div>
    </button>
  );
}

function BodyNode({ m, b, onEdit, onEditBody }: { m: ModelState; b: GovernanceBody; onEdit: (id: string) => void; onEditBody: (id: string) => void }) {
  const children = m.bodies.filter((x) => x.parentId === b.id);
  const roles = m.roles.filter((r) => r.bodyId === b.id);
  return (
    <div className="flex flex-col items-center">
      <div className="w-56 rounded-lg border bg-card p-2.5 shadow-sm">
        <button type="button" className="text-left text-sm font-semibold leading-tight hover:underline" onClick={() => onEditBody(b.id)} title="Edit body">{b.name}</button>
        <div className="mb-1.5 text-xs text-muted-foreground">{b.cadence}{roles.length ? ` · ${roles.length} role${roles.length === 1 ? "" : "s"}` : ""}</div>
        <div className="space-y-1">{roles.map((r) => <RoleChip key={r.id} m={m} r={r} onEdit={onEdit} />)}</div>
      </div>
      {children.length > 0 && (
        <>
          <div className="h-4 w-px bg-border" />
          <div className="flex gap-4 border-t pt-4">
            {children.map((c) => <BodyNode key={c.id} m={m} b={c} onEdit={onEdit} onEditBody={onEditBody} />)}
          </div>
        </>
      )}
    </div>
  );
}

function ModelTab({ onEdit }: { onEdit: (id: string) => void }) {
  const m = useModel();
  const { q: qUrl, owner: ownerUrl } = Route.useSearch();
  const [cdeQ, setCdeQ] = useUrlQuery(qUrl);
  const [cdeOwner, setCdeOwner] = useOwnerFacet(ownerUrl);
  const [noOwnerOnly, setNoOwnerOnly] = useState(false);
  const isUnowned = (c: ModelState["cdes"][number]) => !c.ownerRoleId || isVacant(getRole(m, c.ownerRoleId));
  const unownedCount = m.cdes.filter(isUnowned).length;
  const cdeRows = m.cdes.filter((c) => matchesQuery(cdeQ, c.name, c.domain, c.regulatoryReports.join(" ")) && (!noOwnerOnly || isUnowned(c)) && matchResponsible(c.ownerRoleId, c.stewardRoleId, cdeOwner));
  // What needs a decision first: elements without an owner lead the list (stable order otherwise).
  const cdeSorted = [...cdeRows.filter(isUnowned), ...cdeRows.filter((c) => !isUnowned(c))];
  const cdePaged = usePaged(cdeSorted, `${cdeQ}|${noOwnerOnly}|${cdeOwner}`, 20);
  // Arriving from Quick search: wait for the router to finish its own scroll reset, then show the filtered table.
  useEffect(() => {
    if (!qUrl && !ownerUrl) return;
    const t = window.setTimeout(() => document.getElementById("cde-ownership")?.scrollIntoView({ block: "start" }), 120);
    return () => window.clearTimeout(t);
  }, [qUrl, ownerUrl]);
  const edit = useGov((s) => s.edit);
  const roots = m.bodies.filter((b) => !b.parentId || !m.bodies.some((x) => x.id === b.parentId));
  const vacant = m.roles.filter((r) => isVacant(r)).length;
  const unnamed = m.roles.filter((r) => needsPerson(r) && r.template).length;
  const model = ORG_MODELS.find((o) => o.id === (m.orgModel ?? "federated")) ?? ORG_MODELS[2]!;
  const [editBody, setEditBody] = useState<string | null>(null);
  const [openFit, setOpenFit] = useState<string | null>(null);
  const [showAllImpl, setShowAllImpl] = useState(false);
  const addBody = () => { const b = newBody(m); edit((x) => { x.bodies.push(b); }); setEditBody(b.id); };
  const held = m.roles.length - vacant;
  const noBackup = m.roles.filter((r) => !r.backupRoleId || !m.roles.some((x) => x.id === r.backupRoleId)).length;
  const ownedCdes = m.cdes.length - unownedCount;
  const facts: [string, string, string | null, boolean][] = [
    ["Organisation model", model.name, null, false],
    ["Governance bodies", `${m.bodies.length}`, null, false],
    ["Roles with a person", `${held} / ${m.roles.length}`, vacant ? `${vacant} vacant` : unnamed ? `${unnamed} to name` : "all held", vacant > 0],
    ["Roles without a backup", `${noBackup}`, noBackup ? `of ${m.roles.length} roles` : "every role covered", noBackup > 0],
    ["Critical data with an owner", `${ownedCdes} / ${m.cdes.length}`, unownedCount ? `${unownedCount} without an owner` : "all owned", unownedCount > 0],
  ];
  return (
    <div className="space-y-4">
      <dl data-testid="design-facts" className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-card px-4 py-3 sm:grid-cols-3 lg:grid-cols-5">
        {facts.map(([k, v, sub, bad], i) => (
          <div key={k} className={cn("min-w-0", i === 0 && "col-span-2 sm:col-span-1")}>
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className={cn("font-mono text-base font-semibold", bad && "text-destructive")}>{v}</dd>
            {sub && <dd className={cn("text-xs", bad ? "text-destructive" : "text-muted-foreground")}>{sub}</dd>}
          </div>
        ))}
      </dl>
      <nav aria-label="On this page" data-testid="design-jump" className="hidden flex-wrap items-center gap-x-4 gap-y-1 text-sm md:flex">
        <span className="text-muted-foreground">On this page:</span>
        <a className="text-primary hover:underline" href="#org-model-card">Model <span className="text-muted-foreground">({model.name})</span></a>
        <a className="text-primary hover:underline" href="#structure-card">Structure <span className="text-muted-foreground">({m.bodies.length} bodies{vacant > 0 ? `, ${vacant} vacant` : ""})</span></a>
        <a className="text-primary hover:underline" href="#who-answers">Who answers for what <span className="text-muted-foreground">({m.roles.length} roles)</span></a>
        <a className="text-primary hover:underline" href="#cde-ownership">Critical data <span className={unownedCount > 0 ? "font-medium text-destructive" : "text-muted-foreground"}>({unownedCount > 0 ? `${unownedCount} without an owner` : `${m.cdes.length} owned`})</span></a>
      </nav>
      <PhoneCollapse id="org-model" label="Organisation model" summary={model.name}>
      <Card id="org-model-card" className="scroll-mt-16">
        <CardHeader className="pb-2"><CardTitle>Organisation model</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">Pick how the data office works with the business units.</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="radiogroup" aria-label="Organisation model">
            {ORG_MODELS.map((o) => {
              const on = model.id === o.id;
              const fitOpen = openFit === o.id;
              return (
                <div key={o.id} className={cn("flex h-full flex-col rounded-lg border bg-card transition-colors hover:border-primary/50", on && "border-primary bg-primary/5 ring-1 ring-primary")}>
                  <button type="button" role="radio" aria-checked={on} onClick={() => edit((x) => { x.orgModel = o.id; })}
                    className="print-keep-button flex flex-1 flex-col rounded-t-lg p-4 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{o.name}</span>
                      {on ? <Badge className="text-xs">Selected</Badge> : <span className="h-4 w-4 rounded-full border" aria-hidden />}
                    </span>
                    <span className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{o.summary}</span>
                  </button>
                  <div className="border-t px-4 py-2">
                    <button type="button" aria-expanded={fitOpen} aria-controls={`fit-${o.id}`} onClick={() => setOpenFit(fitOpen ? null : o.id)}
                      className="inline-flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring print:hidden">
                      <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", fitOpen && "rotate-180")} />When does this fit?
                    </button>
                    <div id={`fit-${o.id}`} className={cn("mt-2 space-y-2 text-xs", fitOpen ? "block" : "hidden print:block")}>
                      <div><div className="text-xs font-medium uppercase tracking-wide text-success">Fits when</div><p className="mt-0.5 leading-relaxed">{o.bestWhen}</p></div>
                      <div><div className="text-xs font-medium uppercase tracking-wide text-warning-foreground">Watch out</div><p className="mt-0.5 leading-relaxed">{o.watchOut}</p></div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="rounded-lg border bg-muted/40 p-4 text-xs">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">What {model.name.toLowerCase()} means for {companyLabel(m)}</div>
            <ul id="model-implications" className="mt-2 list-disc space-y-1 pl-4 leading-relaxed">{model.implications.map((i, idx) => <li key={i} className={cn(!showAllImpl && idx >= 3 && "hidden print:list-item")}>{i}</li>)}</ul>
            {model.implications.length > 3 && (
              <button type="button" aria-expanded={showAllImpl} aria-controls="model-implications" onClick={() => setShowAllImpl((v) => !v)}
                className="mt-2 rounded text-xs font-medium text-primary hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring print:hidden">
                {showAllImpl ? "Show less" : `Show all ${model.implications.length}`}
              </button>
            )}
          </div>
        </CardContent>
      </Card>
      </PhoneCollapse>
      <PhoneCollapse id="structure" label="Governance structure" summary={`${m.bodies.length} bodies, ${m.roles.length} roles${vacant > 0 ? `, ${vacant} vacant` : ""}`} alert={vacant > 0}>
      <Card id="structure-card" className="scroll-mt-16">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle>Governance structure</CardTitle>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            {vacant > 0 && <span className="inline-flex items-center gap-1 text-destructive">Vacant ({vacant})</span>}
            {unnamed > 0 && <span>Needs a person ({unnamed})</span>}
            <span>Click a body or role to edit</span>
            <Button size="sm" variant="outline" onClick={addBody}><Plus className="h-4 w-4" />Add body</Button>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto pb-6">
          {m.bodies.length === 0
            ? <EmptyState title="No governance bodies yet" body="Bodies are the groups that meet and decide, such as a data council or a data office. Roles sit inside a body." action={<Button onClick={addBody}><Plus className="h-4 w-4" />Add a body</Button>} />
            : <div className="flex min-w-max justify-center gap-6">{roots.map((b) => <BodyNode key={b.id} m={m} b={b} onEdit={onEdit} onEditBody={setEditBody} />)}</div>}
        </CardContent>
      </Card>
      </PhoneCollapse>
      <BodySheet bodyId={editBody} onClose={() => setEditBody(null)} />
      <PhoneCollapse id="who-answers" label="Who answers for what" summary="Every role against what it owns or looks after"><TeamView m={m} onEdit={onEdit} /></PhoneCollapse>
      <PhoneCollapse id="cde-ownership" label="Critical data element ownership" summary={unownedCount ? `${m.cdes.length} elements, ${unownedCount} without an owner` : `${m.cdes.length} elements, all owned`} alert={unownedCount > 0} forceOpen={Boolean(qUrl || ownerUrl)}>
      <Card id="cde-ownership" className="scroll-mt-16">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
          <CardTitle>Critical data element ownership{m.cdes.length > 0 && <span className="ml-1 font-normal text-muted-foreground">({cdeRows.length === m.cdes.length ? m.cdes.length : `${cdeRows.length} of ${m.cdes.length}`})</span>}</CardTitle>
          <div className="flex flex-wrap items-center gap-3">
            {(m.cdes.length > 6 || cdeQ || cdeOwner !== "all") && (
              <>
                <FacetSelect label="Owner or steward" testId="filter-owner" value={cdeOwner} onChange={setCdeOwner} options={responsibleOptions(m.cdes, m.roles, cdeOwner)} />
                {unownedCount > 0 && <label className="flex items-center gap-2 text-xs"><Switch checked={noOwnerOnly} onCheckedChange={setNoOwnerOnly} />Without an owner ({unownedCount})</label>}
                <FilterBox value={cdeQ} onChange={setCdeQ} label="Search data elements" placeholder="Search data elements" />
              </>
            )}
            <DownloadCsvButton fileName={csvFileName(m, "data-elements")} csv={exportCdesCsv(m)} disabled={m.cdes.length === 0} testId="export-data-elements" />
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {m.cdes.length === 0 ? (
            <EmptyState title="No critical data elements yet" body="Critical data elements are the few fields that matter most, such as customer ID or invoice amount. Add them in the Catalogue, then name an owner and a steward here."
              action={<Button asChild variant="outline"><Link to="/catalog" search={{ tab: "lineage" }}>Open the Catalogue</Link></Button>} />
          ) : (
          <Table className="stack-table">
            <TableHeader><TableRow><TableHead>CDE</TableHead><TableHead>Domain</TableHead><TableHead>Reports</TableHead><TableHead className="w-56">Owner</TableHead><TableHead className="w-56">Steward</TableHead><TableHead>Lineage</TableHead><TableHead>Certified</TableHead></TableRow></TableHeader>
            <TableBody>
              {cdePaged.shown.map((c) => {
                const unowned = !c.ownerRoleId || isVacant(getRole(m, c.ownerRoleId));
                return (
                  <TableRow key={c.id} className={cn(unowned && "bg-destructive/5")}>
                    <TableCell data-sc="title" className="font-medium">{c.name}{unowned && <Badge variant="destructive" className="ml-2 text-xs">No owner</Badge>}</TableCell>
                    <TableCell data-label="Domain" className="text-xs">{c.domain}</TableCell>
                    <TableCell data-label="Reports" className="text-xs text-muted-foreground">{c.regulatoryReports.join(", ")}</TableCell>
                    <TableCell data-label="Owner"><RoleSelect m={m} value={c.ownerRoleId} allowNone onChange={(v) => edit((x) => { const t = x.cdes.find((y) => y.id === c.id)!; t.ownerRoleId = v ?? null; })} /></TableCell>
                    <TableCell data-label="Steward"><RoleSelect m={m} value={c.stewardRoleId} allowNone onChange={(v) => edit((x) => { const t = x.cdes.find((y) => y.id === c.id)!; t.stewardRoleId = v ?? null; })} /></TableCell>
                    <TableCell data-label="Lineage" className={cn("font-mono text-xs", c.lineageCoverage < 60 && "text-destructive")}>{c.lineageCoverage}%</TableCell>
                    <TableCell data-label="Certified"><Switch aria-label={`Certified: ${c.name}`} checked={c.certified} onCheckedChange={(v) => edit((x) => { x.cdes.find((y) => y.id === c.id)!.certified = v; })} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          )}
          {m.cdes.length > 0 && cdeRows.length === 0 && <p className="py-3 text-sm text-muted-foreground" data-testid="cde-no-match">No data element matches. <button type="button" className="underline" onClick={() => { setCdeQ(""); setNoOwnerOnly(false); setCdeOwner("all"); }}>Clear the search</button></p>}
          <ShowMore paged={cdePaged} noun="data elements" />
        </CardContent>
      </Card>
      </PhoneCollapse>
    </div>
  );
}

/* ---------- Body edit sheet ---------- */

function BodySheet({ bodyId, onClose }: { bodyId: string | null; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const b = m.bodies.find((x) => x.id === bodyId);
  const upd = (fn: (b: GovernanceBody) => void) => edit((x) => { const t = x.bodies.find((y) => y.id === bodyId); if (t) fn(t); });
  const refs = b ? bodyReferences(m, b.id) : [];
  const blocked = b ? bodyAndDescendants(m, b.id) : new Set<string>();
  return (
    <Sheet open={!!b} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-[400px] overflow-y-auto sm:max-w-[400px]">
        {b && (
          <>
            <SheetHeader><SheetTitle>{b.name}</SheetTitle><SheetDescription>A group that meets and decides. Roles sit inside it.</SheetDescription></SheetHeader>
            <div className="mt-4 space-y-4">
              <div className="space-y-1.5"><Label>Name</Label><CommitInput value={b.name} onCommit={(v) => upd((t) => { t.name = v.trim() || t.name; })} /></div>
              <div className="space-y-1.5"><Label>Type</Label>
                <Select value={b.type} onValueChange={(v) => upd((t) => { t.type = v as GovernanceBody["type"]; })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{BODY_TYPES.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Reports to</Label>
                <Select value={b.parentId ?? "__none"} onValueChange={(v) => upd((t) => { if (v === "__none") delete t.parentId; else t.parentId = v; })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="__none">Nobody (top level)</SelectItem>{m.bodies.filter((x) => !blocked.has(x.id)).map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>What it does</Label><CommitInput value={b.description} placeholder="For example: approves policies and settles disputes" onCommit={(v) => upd((t) => { t.description = v.trim(); })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Members</Label><CommitInput type="number" min={0} value={b.members} onCommit={(v) => upd((t) => { t.members = Math.max(0, Math.round(Number(v) || 0)); })} /></div>
                <div className="space-y-1.5"><Label>Meets</Label>
                  <Select value={b.cadence ?? "Monthly"} onValueChange={(v) => upd((t) => { t.cadence = v; })}>
                    <SelectTrigger className="h-8 text-xs" aria-label="Meeting cadence"><SelectValue /></SelectTrigger>
                    <SelectContent>{MEETING_CADENCES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select></div>
              </div>
              <div className="border-t pt-4">
                {refs.length ? (
                  <div className="space-y-1 text-xs">
                    <div className="font-medium">Move these first to delete this body:</div>
                    <ul className="list-disc pl-4 text-muted-foreground">{refs.map((r, i) => <li key={i}>{r.kind}: {r.label}</li>)}</ul>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" className="text-destructive" onClick={() => { edit((x) => removeBodyFrom(x, b.id)); onClose(); }}><Trash2 className="h-3.5 w-3.5" />Delete body</Button>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* ---------- Team view: who answers for what ---------- */

function TeamView({ m, onEdit }: { m: ModelState; onEdit: (id: string) => void }) {
  const v = useMemo(() => teamView(m), [m]);
  const [all, setAll] = useState(false);
  /** The clicked cell: a role (or "none") and a type (or null for the whole row). */
  const [sel, setSel] = useState<{ who: string; kind: string | null } | null>(null);
  const detail: RoleItem[] = useMemo(() => {
    if (!sel) return [];
    const base = sel.who === "none" ? v.unowned : roleItems(m, sel.who);
    return sel.kind ? base.filter((i) => i.kind === sel.kind) : base;
  }, [sel, v, m]);
  const pick = (who: string, kind: string | null, n: number) => { if (n > 0) setSel((cur) => (cur && cur.who === who && cur.kind === kind ? null : { who, kind })); };
  const cellBtn = (who: string, kind: string | null, n: number, danger = false) => n === 0
    ? <span className="text-muted-foreground">·</span>
    : <button type="button" data-testid={`team-cell-${who}-${kind ?? "all"}`} aria-pressed={sel?.who === who && sel.kind === kind} aria-label={`Show the ${n} ${kind ?? "items"}`}
        onClick={() => pick(who, kind, n)}
        className={cn("print-keep-button min-w-6 rounded px-1.5 py-0.5 tabular-nums underline-offset-2 hover:bg-primary/10 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring", danger && "font-medium text-destructive", sel?.who === who && sel.kind === kind && "bg-primary/15 font-semibold")}>{n}</button>;
  const selName = sel ? (sel.who === "none" ? "No owner" : m.roles.find((r) => r.id === sel.who)?.name ?? "Role") : "";
  const printIt = () => {
    // Print only this card: hide everything beside it and beside the elements that hold it, then restore.
    const card = document.getElementById("who-answers");
    const hidden: Element[] = [];
    for (let el: Element | null = card; el && el !== document.documentElement; el = el.parentElement) {
      for (const sib of Array.from(el.parentElement?.children ?? [])) if (sib !== el && !hidden.includes(sib)) { sib.setAttribute("data-print-skip", ""); hidden.push(sib); }
    }
    document.body.classList.add("print-team");
    const done = () => { document.body.classList.remove("print-team"); hidden.forEach((h) => h.removeAttribute("data-print-skip")); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
    window.setTimeout(done, 1500);
  };
  return (
    <Card id="who-answers" data-testid="team-view" className="scroll-mt-16">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
        <div>
          <CardTitle>Who answers for what</CardTitle>
          <p className="print-title mt-1 hidden text-xs print:block">{companyLabel(m)} · governance operating model · {new Date().toISOString().slice(0, 10)}</p>
          <p className="mt-1 text-xs text-muted-foreground print:hidden">Every role against the kind of thing it owns, stewards or looks after. Click a number to see what it is. The last line is what nobody answers for yet.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" data-testid="team-view-print" disabled={v.rows.length === 0 && v.unowned.length === 0} onClick={printIt}>Print</Button>
          <Button size="sm" variant="outline" data-testid="team-view-csv" disabled={v.rows.length === 0 && v.unowned.length === 0}
            onClick={() => download("who-answers-for-what.csv", teamViewCsv(v), "text/csv;charset=utf-8")}>Download spreadsheet</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {v.rows.length === 0 && v.unowned.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nothing is owned yet. Name an owner on a term, data element, control or register and it appears here.</p>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <Table className="team-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  {v.kinds.map((k) => <TableHead key={k} className="text-right text-xs">{k}</TableHead>)}
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {v.rows.map((r) => (
                  <TableRow key={r.roleId} data-testid="team-view-row">
                    <TableCell className="whitespace-nowrap">
                      <button type="button" className="print-keep-button text-left font-medium text-primary underline-offset-2 hover:underline" onClick={() => onEdit(r.roleId)}>{r.role}</button>
                      <div className="text-xs text-muted-foreground">{r.person || "No person named"}</div>
                    </TableCell>
                    {v.kinds.map((k) => <TableCell key={k} className="text-right tabular-nums">{cellBtn(r.roleId, k, r.counts[k] ?? 0)}</TableCell>)}
                    <TableCell className="text-right font-semibold tabular-nums">{cellBtn(r.roleId, null, r.total)}</TableCell>
                  </TableRow>
                ))}
                <TableRow data-testid="team-view-unowned-row" className={cn(v.unowned.length > 0 && "bg-destructive/5")}>
                  <TableCell className="font-medium text-destructive">No owner</TableCell>
                  {v.kinds.map((k) => <TableCell key={k} className="text-right tabular-nums">{cellBtn("none", k, v.unowned.filter((u) => u.kind === k).length, true)}</TableCell>)}
                  <TableCell className="text-right font-semibold tabular-nums text-destructive">{cellBtn("none", null, v.unowned.length, true)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        )}
        {sel && detail.length > 0 && (
          <div data-testid="team-view-detail" className="rounded-md border bg-muted/30 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="font-medium">{selName}{sel.kind ? <> · {sel.kind}</> : <> · everything</>} <span className="font-normal text-muted-foreground">({detail.length})</span></div>
              <div className="flex items-center gap-1">
                {sel.kind && ownerListLink(sel.kind, sel.who) && <Link to={ownerListLink(sel.kind, sel.who)!.to} search={ownerListLink(sel.kind, sel.who)!.search} data-testid="team-view-open-list" className="text-xs font-medium text-primary underline-offset-2 hover:underline">Open the filtered list →</Link>}
                <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setSel(null)}>Close</Button>
              </div>
            </div>
            <ul className="mt-1.5 grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
              {detail.map((i, k) => (
                <li key={k} className="truncate">
                  {!sel.kind && <span className="text-muted-foreground">{i.kind}: </span>}
                  {i.to ? <Link to={i.to} {...(i.search ? { search: i.search } : {})} className="text-primary underline underline-offset-2">{i.label}</Link> : i.label}
                </li>
              ))}
            </ul>
          </div>
        )}
        {v.unowned.length > 0 && (
          <div data-testid="team-view-unowned" className="text-xs">
            <div className="font-medium">Nobody answers for these ({v.unowned.length})</div>
            <ul className="mt-1 grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
              {v.unowned.map((u, i) => (
                <li key={i} className={cn("truncate", !all && i >= 8 && "hidden print:list-item")}><span className="text-muted-foreground">{u.kind}: </span>
                  {u.to ? <Link to={u.to} {...(u.search ? { search: u.search } : {})} className="text-primary underline underline-offset-2">{u.label}</Link> : u.label}
                </li>
              ))}
            </ul>
            {v.unowned.length > 8 && <Button type="button" variant="ghost" size="sm" className="mt-1 h-7 text-xs" onClick={() => setAll((x) => !x)}>{all ? "Show fewer" : `Show all ${v.unowned.length}`}</Button>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------- Role edit sheet ---------- */

/** "My items": everything this role is named on, grouped by type, each one a link. */
function RoleItems({ m, roleId, onClose }: { m: ModelState; roleId: string; onClose: () => void }) {
  const items = roleItems(m, roleId);
  const groups = new Map<string, RoleItem[]>();
  for (const i of items) groups.set(i.kind, [...(groups.get(i.kind) ?? []), i]);
  const role = getRole(m, roleId);
  return (
    <div className="space-y-2 border-t pt-3" data-testid="role-items">
      <div className="flex items-center justify-between gap-2">
        <Label>What this role answers for ({items.length})</Label>
        {items.length > 0 && <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" data-testid="role-items-csv"
          onClick={() => download(`${(role?.name ?? "role").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-items.csv`, roleItemsCsv(items), "text/csv;charset=utf-8")}>Download list</Button>}
      </div>
      {items.length === 0 && <p className="text-xs text-muted-foreground">Nothing yet. Name this role as owner or steward on a term, data element, control or register to see it here.</p>}
      {[...groups.entries()].map(([kind, list]) => (
        <div key={kind} className="text-xs">
          <div className="font-medium">{kind} <span className="font-normal text-muted-foreground">({list.length})</span></div>
          <ul className="mt-0.5 space-y-0.5">
            {list.slice(0, 4).map((i, k) => (
              <li key={k} className="truncate">
                {i.to ? <Link to={i.to} {...(i.search ? { search: i.search } : {})} onClick={onClose} className="text-primary underline underline-offset-2">{i.label}</Link> : i.label}
              </li>
            ))}
            {list.length > 4 && <li className="text-muted-foreground">and {list.length - 4} more</li>}
          </ul>
        </div>
      ))}
    </div>
  );
}

function RoleSheet({ roleId, onClose }: { roleId: string | null; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const r = getRole(m, roleId);
  const upd = (fn: (r: Role) => void) => edit((x) => { const t = x.roles.find((y) => y.id === roleId); if (t) fn(t); });
  return (
    <Sheet open={!!r} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-[400px] overflow-y-auto sm:max-w-[400px]">
        {r && (
          <>
            <SheetHeader><SheetTitle>{r.name}</SheetTitle><SheetDescription>{m.bodies.find((b) => b.id === r.bodyId)?.name}</SheetDescription></SheetHeader>
            <div className="mt-4 space-y-4">
              <div className="space-y-1.5"><Label>Role name</Label><CommitInput value={r.name} onCommit={(v) => upd((t) => { t.name = v || t.name; })} /></div>
              <div className="space-y-1.5">
                <Label>Holder</Label>
                <CommitInput value={r.holder ?? ""} placeholder="Assign a person" onCommit={(v) => upd((t) => { const name = v.trim(); if (name) { t.holder = name; delete t.template; if (t.capacity === 0) t.capacity = 50; } else { t.holder = null; t.template = true; } })} />
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => upd((t) => { t.holder = null; t.capacity = 0; delete t.template; })}><UserX className="h-3 w-3" />Mark vacant</Button>
              </div>
              <div className="space-y-1.5"><Label>Availability for governance ({r.capacity}%)</Label><CommitInput type="number" min={0} max={100} value={r.capacity} onCommit={(v) => upd((t) => { t.capacity = Math.max(0, Math.min(100, Number(v) || 0)); })} /></div>
              <div className="space-y-1.5"><Label>Body</Label>
                <Select value={r.bodyId || "__none"} onValueChange={(v) => upd((t) => { t.bodyId = v === "__none" ? "" : v; })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="__none">— none —</SelectItem>{m.bodies.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Domain</Label>
                <Select value={r.domain ?? "__none"} onValueChange={(v) => upd((t) => { if (v === "__none") delete t.domain; else t.domain = v as Domain; })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="__none">— none —</SelectItem>{DOMAINS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Backup role</Label>
                <RoleSelect m={m} value={r.backupRoleId} allowNone onChange={(v) => upd((t) => { if (v && v !== t.id) t.backupRoleId = v; else delete t.backupRoleId; })} />
              </div>
              <RoleItems m={m} roleId={r.id} onClose={onClose} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* ---------- Roles table ---------- */

function RolesTab({ onEdit }: { onEdit: (id: string) => void }) {
  const m = useModel();
  const { q: qUrl } = Route.useSearch();
  const [roleQ, setRoleQ] = useUrlQuery(qUrl);
  const roleRows = m.roles.filter((r) => matchesQuery(roleQ, r.name, r.holder, r.domain, m.bodies.find((b) => b.id === r.bodyId)?.name));
  const rolePaged = usePaged(roleRows, roleQ);
  const phone = usePhoneWidth();
  const edit = useGov((s) => s.edit);
  const addRole = () => edit((x) => { const id = newId("r-new"); x.roles.push({ id, name: "New role", bodyId: x.bodies[0]?.id ?? "", holder: null, capacity: 0, template: true }); });
  const [blocked, setBlocked] = useState<{ name: string; refs: RoleReference[] } | null>(null);
  const tryRemove = (id: string, name: string) => {
    const refs = roleReferences(m, id);
    if (refs.length) setBlocked({ name, refs });
    else edit((x) => removeRoleFrom(x, id));
  };
  const load = useMemo(() => Object.fromEntries(m.roles.map((r) => [r.id, roleReferences(m, r.id).length])), [m]);
  const rs = useMemo(() => {
    const vacant = m.roles.filter((r) => isVacant(r));
    const uncovered = vacant.filter((r) => !r.backupRoleId || isVacant(getRole(m, r.backupRoleId))).length;
    const low = m.roles.filter((r) => !isVacant(r) && r.capacity < 50).length;
    const noBackup = m.roles.filter((r) => !isVacant(r) && !r.backupRoleId).length;
    const fte = m.roles.reduce((a, r) => a + (isVacant(r) ? 0 : r.capacity), 0) / 100;
    const busiest = [...m.roles].sort((a, b) => (load[b.id] ?? 0) - (load[a.id] ?? 0))[0];
    const idle = m.roles.filter((r) => (load[r.id] ?? 0) === 0).length;
    return { filled: m.roles.length - vacant.length, vacant: vacant.length, uncovered, low, noBackup, fte, busiest, idle };
  }, [m, load]);
  return (
    <Card>
      {m.roles.length > 0 && (
        <div data-testid="roles-summary" className={cn("mx-4 mt-4 flex flex-wrap gap-x-3 gap-y-1 rounded-md border px-3 py-2 text-sm", rs.uncovered ? "border-destructive/30 bg-destructive/5" : "bg-muted/30")}>
          <span><b>{rs.filled}</b> of {m.roles.length} roles have a person</span>
          <span className={cn(rs.vacant && "text-destructive")}>· <b>{rs.vacant}</b> vacant{rs.vacant ? ` (${rs.uncovered} with no backup cover)` : ""}</span>
          <span>· <b>{rs.fte.toLocaleString("en-GB", { maximumFractionDigits: 1 })}</b> full-time equivalents of governance time</span>
          {rs.low > 0 && <span>· {rs.low} below half availability</span>}
          {rs.noBackup > 0 && <span>· {rs.noBackup} without a backup</span>}
          {rs.idle > 0 && <span>· {rs.idle} named on nothing yet</span>}
          {rs.busiest && (load[rs.busiest.id] ?? 0) > 0 && <span>· most responsibilities: {rs.busiest.name} ({load[rs.busiest.id]})</span>}
        </div>
      )}
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle>Roles ({roleRows.length === m.roles.length ? m.roles.length : `${roleRows.length} of ${m.roles.length}`})</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
        {(m.roles.length > 6 || roleQ) && <FilterBox value={roleQ} onChange={setRoleQ} label="Search roles" placeholder="Search roles or people" />}
        <Button size="sm" onClick={addRole}><Plus className="h-4 w-4" />Add role</Button>
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {m.roles.length === 0 ? (
          <EmptyState title="No roles yet" body="A role is a seat with a clear job, such as Head of Data Governance or Sales Data Owner. Add the roles first, then put a person in each one." action={<Button onClick={addRole}><Plus className="h-4 w-4" />Add a role</Button>} />
        ) : phone ? (
          <ul className="divide-y" data-testid="roles-phone-list">
            {rolePaged.shown.map((r) => {
              const vacant = isVacant(r);
              const backupOk = r.backupRoleId && !isVacant(getRole(m, r.backupRoleId));
              const status = vacant ? (backupOk ? "Vacant · backup" : "Vacant · no backup") : r.capacity < 50 ? "Low capacity" : !r.backupRoleId ? "No backup" : null;
              return (
                <li key={r.id} data-testid="role-phone-row" className="flex items-start justify-between gap-2 py-2.5">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onEdit(r.id)} aria-label={`Edit ${r.name}`}>
                    <span className="block text-sm font-medium">{r.name}</span>
                    <span className="block text-xs text-muted-foreground">{vacant ? "Nobody named" : r.holder} · {r.capacity}% · {m.bodies.find((b) => b.id === r.bodyId)?.name ?? "No body"} · responsible for {load[r.id] ?? 0}</span>
                  </button>
                  {status && <Badge variant={vacant ? "destructive" : "outline"} className={cn("shrink-0 text-xs", r.capacity < 50 && !vacant && "border-warning")}>{status}</Badge>}
                  <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label={`Remove ${r.name}`} onClick={() => tryRemove(r.id, r.name)}><Trash2 className="h-3.5 w-3.5" /></Button>
                </li>
              );
            })}
          </ul>
        ) : (
        <Table className="stack-table">
          <TableHeader><TableRow><TableHead>Role</TableHead><TableHead>Body</TableHead><TableHead>Holder</TableHead><TableHead>Domain</TableHead><TableHead>Availability</TableHead><TableHead title="Items this role is named on: processes, decisions, terms, data, controls and more">Responsible for</TableHead><TableHead className="w-56">Backup</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {rolePaged.shown.map((r) => {
              const vacant = isVacant(r);
              const backupOk = r.backupRoleId && !isVacant(getRole(m, r.backupRoleId));
              return (
                <TableRow key={r.id}>
                  <TableCell data-sc="title"><button className="font-medium hover:underline" onClick={() => onEdit(r.id)}>{r.name}</button></TableCell>
                  <TableCell data-label="Body" className="text-xs text-muted-foreground">{m.bodies.find((b) => b.id === r.bodyId)?.name}</TableCell>
                  <TableCell data-label="Holder"><CommitInput className="w-36" value={r.holder ?? ""} placeholder="VACANT" onCommit={(v) => edit((x) => { const t = x.roles.find((y) => y.id === r.id)!; t.holder = v.trim() ? v.trim() : null; if (t.holder && t.capacity === 0) t.capacity = 50; })} /></TableCell>
                  <TableCell data-label="Domain" className="text-xs">{r.domain ?? "—"}</TableCell>
                  <TableCell data-label="Availability %"><CommitInput type="number" className="w-20" value={r.capacity} onCommit={(v) => edit((x) => { x.roles.find((y) => y.id === r.id)!.capacity = Math.max(0, Math.min(100, Number(v) || 0)); })} /></TableCell>
                  <TableCell data-label="Responsible for" data-testid="role-load" className="text-xs tabular-nums">{load[r.id] ?? 0} item{(load[r.id] ?? 0) === 1 ? "" : "s"}</TableCell>
                  <TableCell data-label="Backup"><RoleSelect m={m} value={r.backupRoleId} allowNone onChange={(v) => edit((x) => { const t = x.roles.find((y) => y.id === r.id)!; if (v && v !== r.id) t.backupRoleId = v; else delete t.backupRoleId; })} /></TableCell>
                  <TableCell data-label="Status">
                    {vacant ? <Badge variant="destructive" className="text-xs">{backupOk ? "Vacant · backup" : "Vacant · no backup"}</Badge>
                      : r.capacity < 50 ? <Badge variant="outline" className="border-warning text-xs">Low capacity</Badge>
                      : !r.backupRoleId ? <Badge variant="outline" className="text-xs">No backup</Badge>
                      : <Badge variant="secondary" className="text-xs">OK</Badge>}
                  </TableCell>
                  <TableCell data-sc="action"><Button size="icon" variant="ghost" className="h-7 w-7" title="Remove role" aria-label={`Remove ${r.name}`} onClick={() => tryRemove(r.id, r.name)}><Trash2 className="h-3.5 w-3.5" /></Button></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        )}
        {m.roles.length > 0 && roleRows.length === 0 && <p className="py-3 text-sm text-muted-foreground" data-testid="role-no-match">No role matches. <button type="button" className="underline" onClick={() => setRoleQ("")}>Clear the search</button></p>}
        <ShowMore paged={rolePaged} noun="roles" />
      </CardContent>
      <AlertDialog open={blocked !== null} onOpenChange={(v) => { if (!v) setBlocked(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{blocked?.name} is still responsible for {blocked?.refs.length} item{blocked?.refs.length === 1 ? "" : "s"}</AlertDialogTitle>
            <AlertDialogDescription>Give these to another role first, then delete this one.</AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
            {blocked?.refs.map((ref, i) => <li key={i}><span className="text-xs text-muted-foreground">{ref.kind}:</span> {ref.label}</li>)}
          </ul>
          <AlertDialogFooter><AlertDialogCancel>Close</AlertDialogCancel></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

/* ---------- RACI grid ---------- */

const RACI_CLS: Record<string, string> = { R: "bg-chart-3 text-white", A: "bg-primary text-primary-foreground", C: "bg-chart-2/40", I: "bg-muted text-muted-foreground" };

const RACI_WHY: Record<string, string> = {
  "Multiple A": "More than one role answers for this process. Keep exactly one A.",
  "No A": "Nobody answers for this process. Mark one role as A.",
  "No R": "Nobody does the work. Mark at least one role as R.",
  "R is vacant": "Every role marked R has no holder yet. Fill a role or add a backup.",
};

function RaciTab() {
  const m = useModel();
  const cycle = useGov((s) => s.cycleRaci);
  const edit = useGov((s) => s.edit);
  const [blockedProc, setBlockedProc] = useState<{ name: string; refs: RoleReference[] } | null>(null);
  const removeProcess = (id: string, name: string) => {
    const refs = processReferences(m, id);
    if (refs.length) setBlockedProc({ name, refs });
    else edit((x) => removeProcessFrom(x, id));
  };
  const checks = useMemo(() => Object.fromEntries(m.processes.map((p) => [p.id, checkRaciRow(m, p.id)])), [m]);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [view, setView] = useState<"process" | "table">("process");
  const problemCount = m.processes.filter((p) => checks[p.id]!.issues.length > 0).length;
  const { q: qUrl } = Route.useSearch();
  const [procQ, setProcQ] = useUrlQuery(qUrl);
  const shown = m.processes.filter((p) => (!onlyProblems || checks[p.id]!.issues.length > 0) && matchesQuery(procQ, p.name, p.description));
  // By process: the ones that need attention come first, then the rest in their usual order.
  const byProcess = [...shown.filter((p) => checks[p.id]!.issues.length > 0), ...shown.filter((p) => checks[p.id]!.issues.length === 0)];
  const procPaged = usePaged(byProcess, `${onlyProblems}|${procQ}`);
  // The matrix shows the roles that carry a letter somewhere; the others are one tick away.
  const [showUnused, setShowUnused] = useState(false);
  const usedRoleIds = new Set(Object.values(m.raci).flatMap((row) => Object.entries(row ?? {}).filter(([, v]) => v).map(([id]) => id)));
  const unusedRoles = usedRoleIds.size === 0 ? 0 : m.roles.filter((r) => !usedRoleIds.has(r.id)).length;
  const matrixRoles = showUnused || unusedRoles === 0 ? m.roles : m.roles.filter((r) => usedRoleIds.has(r.id));
  return (
    <Card>
      <CardHeader className="space-y-3 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Who does what</CardTitle>
          <Button size="sm" variant="outline" onClick={() => edit((x) => { x.processes.push(newProcess()); })}><Plus className="h-4 w-4" />Add process</Button>
        </div>
        <p className="text-xs text-muted-foreground">R does the work, A answers for it, C is consulted, I is told. Each process needs exactly one A.</p>
        {(m.processes.length > 6 || procQ) && <FilterBox value={procQ} onChange={setProcQ} label="Search processes" placeholder="Search processes" />}
        <div className="flex flex-wrap items-center gap-1.5 text-xs" aria-label="Legend">
          {([["R", "Does the work"], ["A", "Answers for it"], ["C", "Consulted"], ["I", "Told"]] as const).map(([k, l]) => (
            <span key={k} className="inline-flex items-center gap-1 rounded-full border bg-background py-0.5 pl-0.5 pr-2"><span className={cn("rounded-full px-1.5 font-mono", RACI_CLS[k])}>{k}</span>{l}</span>
          ))}
          <span className="text-muted-foreground">· {view === "table" ? "Click a cell to change it." : "Change a letter with its menu, or add a role to a process."}</span>
        </div>
        <div className="inline-flex w-fit rounded-md border p-0.5 text-xs print:hidden" role="group" aria-label="View">
          {([["process", "By process"], ["table", "All roles table"]] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={cn("rounded px-3 py-1 font-medium", view === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>{l}</button>
          ))}
        </div>
        {m.processes.length === 0 ? (
          <div className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">No governance processes yet. Add a process, then say who does the work and who answers for it.</div>
        ) : (
        <div className={cn("flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm", problemCount ? "border-destructive/30 bg-destructive/5" : "border-success/30 bg-success/5")}>
          <span className="font-medium">{problemCount ? `${problemCount} process${problemCount === 1 ? " needs" : "es need"} attention` : "Every process is set up correctly"}</span>
          {problemCount > 0 && <label className="flex items-center gap-2 text-xs print:hidden"><Switch checked={onlyProblems} onCheckedChange={setOnlyProblems} />Show only processes that need attention</label>}
        </div>
        )}
      </CardHeader>
      <CardContent>
        {view === "process" ? (
          <>
          <div className="grid gap-3 md:grid-cols-2 md:items-start">
            {procPaged.shown.map((p) => <ProcessRaciCard key={p.id} m={m} processId={p.id} issues={checks[p.id]!.issues} onDelete={() => removeProcess(p.id, p.name)} />)}
          </div>
          {m.processes.length > 0 && shown.length === 0 && <p className="py-3 text-sm text-muted-foreground" data-testid="process-no-match">No process matches. <button type="button" className="underline" onClick={() => { setProcQ(""); setOnlyProblems(false); }}>Clear the search</button></p>}
          <ShowMore paged={procPaged} noun="processes" />
          </>
        ) : (
        <>
        {unusedRoles > 0 && (
          <label className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={showUnused} onChange={(e) => setShowUnused(e.target.checked)} data-testid="raci-show-unused" />
            Show the {unusedRoles} role{unusedRoles === 1 ? "" : "s"} with no letter yet
          </label>
        )}
        <div className="relative w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring print:overflow-visible" role="region" aria-label="RACI matrix" tabIndex={0}>
        <table className="mr-28 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 min-w-48 bg-card p-1 text-left font-medium">Process</th>
              <th className="min-w-20 p-1 text-left font-medium">Status</th>
              {matrixRoles.map((r) => (
                <th key={r.id} className="relative h-32 w-9 min-w-9 p-0 align-bottom font-normal" title={r.name}>
                  <div className={cn("absolute bottom-2 left-1/2 w-40 origin-bottom-left -rotate-45 truncate text-left", isVacant(r) && "text-destructive")} data-testid="raci-role-header">{r.name}{isVacant(r) && " (vacant)"}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => {
              const c = checks[p.id]!;
              return (
                <tr key={p.id} className="border-t">
                  <td className="sticky left-0 z-10 bg-card p-1.5">
                    <div className="flex items-center gap-1">
                      <CommitInput className="h-7 w-44 font-medium" value={p.name} onCommit={(v) => edit((x) => { const t = x.processes.find((y) => y.id === p.id); if (t && v.trim()) t.name = v.trim(); })} />
                      <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Delete ${p.name}`} onClick={() => removeProcess(p.id, p.name)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                    <label className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><input type="checkbox" checked={p.regulatory} onChange={(e) => edit((x) => { const t = x.processes.find((y) => y.id === p.id); if (t) t.regulatory = e.target.checked; })} />Compliance-critical</label>
                  </td>
                  <td className="p-1">
                    {c.issues.length === 0 ? <Badge variant="secondary" className="text-xs">OK</Badge> : (
                      <Popover>
                        <PopoverTrigger asChild>
                          <button type="button" className="inline-flex flex-col items-start gap-0.5 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1 text-left text-xs font-medium text-destructive focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring" aria-label={`${c.issues.join(", ")} on ${p.name}. Why does it need attention?`}>
                            {c.issues.map((i) => <span key={i} className="inline-flex items-center gap-1 whitespace-nowrap"><span className="h-1.5 w-1.5 rounded-full bg-destructive" aria-hidden />{i}</span>)}
                            <span className="font-normal underline underline-offset-2">Why?</span>
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 text-xs">
                          <div className="mb-1 font-medium">{p.name}</div>
                          <ul className="list-disc space-y-1 pl-4">{c.issues.map((i) => <li key={i}><span className="font-medium">{i}.</span> {RACI_WHY[i]}</li>)}</ul>
                        </PopoverContent>
                      </Popover>
                    )}
                    {c.issues.length > 0 && <span className="hidden text-xs text-destructive print:block">{c.issues.join("; ")}</span>}
                  </td>
                  {matrixRoles.map((r) => {
                    const v = m.raci[p.id]?.[r.id] ?? null;
                    return (
                      <td key={r.id} className="p-0.5 text-center">
                        <button type="button" onClick={() => cycle(p.id, r.id)} aria-label={`${p.name} / ${r.name}: ${v ?? "blank"}`}
                          className={cn("h-7 w-7 rounded border font-mono font-semibold transition-colors hover:ring-2 hover:ring-ring/40", v ? RACI_CLS[v] : "bg-background")}>{v ?? ""}</button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
        </>
        )}
      </CardContent>
      <AlertDialog open={blockedProc !== null} onOpenChange={(v) => { if (!v) setBlockedProc(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{blockedProc?.name} is still in use</AlertDialogTitle>
            <AlertDialogDescription>Move or delete these first. Built-in stress-test scenarios keep their process; rename it instead.</AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">{blockedProc?.refs.map((r, i) => <li key={i}><span className="text-xs text-muted-foreground">{r.kind}:</span> {r.label}</li>)}</ul>
          <AlertDialogFooter><AlertDialogCancel>Close</AlertDialogCancel></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function ProcessRaciCard({ m, processId, issues, onDelete }: { m: ModelState; processId: string; issues: string[]; onDelete: () => void }) {
  const edit = useGov((s) => s.edit);
  const p = m.processes.find((x) => x.id === processId)!;
  const list = raciAssignments(m, processId);
  const free = m.roles.filter((r) => !m.raci[processId]?.[r.id]);
  const setValue = (roleId: string, v: RaciValue) => edit((x) => { const row = (x.raci[processId] ??= {}); if (v) row[roleId] = v; else delete row[roleId]; });
  const [open, setOpen] = useState(false);
  const canFold = issues.length === 0 && list.length > 0;
  const names = (k: RaciValue) => list.filter((a) => a.value === k).map((a) => a.roleName);
  const r = names("R"), cN = names("C"), iN = names("I");
  const few = (xs: string[]) => (xs.length > 2 ? `${xs.slice(0, 2).join(", ")} +${xs.length - 2}` : xs.join(", "));
  const card = (
    <div className={cn("rounded-lg border bg-card p-3 print:break-inside-avoid", issues.length > 0 && "border-destructive/40")} data-testid="raci-card">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <div className="min-w-0">
          <CommitInput className="h-8 w-full font-medium" value={p.name} onCommit={(v) => edit((x) => { const t = x.processes.find((y) => y.id === p.id); if (t && v.trim()) t.name = v.trim(); })} />
          {p.description && <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1 print:hidden">
          {canFold && open && <Button size="sm" variant="ghost" aria-expanded onClick={() => setOpen(false)}>Done</Button>}
          <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label={`Delete ${p.name}`} onClick={onDelete}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        {issues.length === 0 ? <Badge variant="secondary" className="text-xs">OK</Badge> : issues.map((i) => <span key={i} className="rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 font-medium text-destructive" title={RACI_WHY[i]}>{i}</span>)}
        <label className="flex items-center gap-1 text-muted-foreground"><input type="checkbox" checked={p.regulatory} onChange={(e) => edit((x) => { const t = x.processes.find((y) => y.id === p.id); if (t) t.regulatory = e.target.checked; })} />Compliance-critical</label>
      </div>
      {issues.length > 0 && <ul className="mt-1 space-y-0.5 text-xs text-destructive">{issues.map((i) => <li key={i}>{RACI_WHY[i]}</li>)}</ul>}
      {list.length === 0 ? <p className="mt-3 text-xs text-muted-foreground">Nobody is assigned yet. Add the role that does the work and the one that answers for it.</p> : (
        <ul className="mt-3 divide-y">
          {list.map((a) => (
            <li key={a.roleId} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 py-2">
              <Select value={a.value} onValueChange={(v) => setValue(a.roleId, v === "__none" ? null : (v as RaciValue))}>
                <SelectTrigger aria-label={`${a.roleName} on ${p.name}`} className={cn("h-8 w-14 justify-center gap-1 px-1 font-mono font-semibold print:hidden", RACI_CLS[a.value])}><SelectValue>{a.value}</SelectValue></SelectTrigger>
                <SelectContent>
                  {(["R", "A", "C", "I"] as const).map((k) => <SelectItem key={k} value={k}>{k} · {RACI_MEANING[k]}</SelectItem>)}
                  <SelectItem value="__none">Remove from process</SelectItem>
                </SelectContent>
              </Select>
              <span className={cn("hidden h-6 w-8 items-center justify-center rounded font-mono font-semibold print:inline-flex", RACI_CLS[a.value])}>{a.value}</span>
              <div className="min-w-0">
                <div className="text-sm font-medium">{a.roleName}</div>
                <div className="mt-0.5 flex flex-wrap gap-1">
                  {a.reasons.map((r) => <span key={r} className={cn("rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground", !r.startsWith("Held by") && "hidden sm:inline-block print:inline-block")}>{r}</span>)}
                </div>
                {a.warning && <div className="mt-1 text-xs text-destructive">{a.warning}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {free.length > 0 && (
        <div className="mt-2 print:hidden">
          <Select value="" onValueChange={(roleId) => setValue(roleId, list.some((a) => a.value === "R") ? "C" : "R")}>
            <SelectTrigger className="h-8 w-full text-xs" aria-label={`Add a role to ${p.name}`}><Plus className="h-3.5 w-3.5" /><SelectValue placeholder="Add a role" /></SelectTrigger>
            <SelectContent>{free.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}{isVacant(r) ? " (vacant)" : ""}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
  if (!canFold || open) return card;
  return (
    <>
      <div className="rounded-lg border bg-card p-3 print:hidden" data-testid="raci-card-summary">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-medium">{p.name}</div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">A</span> {names("A")[0]} · <span className="font-medium text-foreground">R</span> {r[0]}{r.length > 1 ? ` +${r.length - 1}` : ""}{cN.length > 0 && <> · <span className="font-medium text-foreground">C</span> <span data-testid="raci-summary-c">{few(cN)}</span></>}{iN.length > 0 && <> · <span className="font-medium text-foreground">I</span> <span data-testid="raci-summary-i">{few(iN)}</span></>}
            </p>
          </div>
          <Button size="sm" variant="outline" className="shrink-0" aria-expanded={false} onClick={() => setOpen(true)} aria-label={`Change who does what on ${p.name}`}>Change</Button>
        </div>
      </div>
      <div className="hidden print:block">{card}</div>
    </>
  );
}

/* ---------- Decision rights ---------- */

function RightsTab() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const upd = (id: string, fn: (d: ModelState["decisionRights"][number]) => void) => edit((x) => { const t = x.decisionRights.find((d) => d.id === id); if (t) fn(t); });
  const phone = usePhoneWidth();
  const [editing, setEditing] = useState<string | null>(null);
  const roleText = (id: string | null | undefined) => { const r = id ? getRole(m, id) : undefined; return r ? (r.holder ? `${r.name} — ${r.holder}` : r.name) : "No one"; };
  const remove = (id: string) => edit((x) => { x.decisionRights = x.decisionRights.filter((y) => y.id !== id); });
  const flagsOf = (d: ModelState["decisionRights"][number]) => [
    isVacant(getRole(m, d.ownerRoleId)) && "Owner vacant",
    d.escalationRoleId === d.ownerRoleId && "Escalates to itself",
    d.escalationRoleId !== d.ownerRoleId && isVacant(getRole(m, d.escalationRoleId)) && "Escalation vacant",
    !d.threshold.trim() && "No threshold",
  ].filter((x): x is string => Boolean(x));
  const flagged = m.decisionRights.filter((d) => flagsOf(d).length).length;
  const people = new Set(m.decisionRights.map((d) => d.ownerRoleId)).size;
  const escCount = new Map<string, number>();
  for (const d of m.decisionRights) escCount.set(d.escalationRoleId, (escCount.get(d.escalationRoleId) ?? 0) + 1);
  const topEsc = [...escCount.entries()].sort((a, b) => b[1] - a[1])[0];
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div><CardTitle>Decision rights</CardTitle>
          {m.decisionRights.length > 0 && <p data-testid="rights-summary" className="mt-1 text-xs text-muted-foreground"><span className="font-mono font-semibold text-foreground">{m.decisionRights.length}</span> decisions held by <span className="font-mono font-semibold text-foreground">{people}</span> roles · <span className={cn("font-mono font-semibold", flagged ? "text-destructive" : "text-foreground")}>{flagged}</span> {flagged === 1 ? "needs" : "need"} attention (vacant owner or escalation, escalation to itself, no threshold){topEsc && topEsc[1] > 1 && <> · most escalations go to {getRole(m, topEsc[0])?.name ?? "an unknown role"} (<span className="font-mono">{topEsc[1]}</span>)</>}</p>}
        </div>
        <Button size="sm" disabled={!m.roles.length} title={m.roles.length ? undefined : "Add a role first"} onClick={() => edit((x) => { const d = defaultRoleIds(x); x.decisionRights.push({ id: newId("dr"), decision: "New decision", ownerRoleId: d.owner, escalationRoleId: d.escalation, threshold: "" }); })}><Plus className="h-4 w-4" />Add decision</Button>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {m.decisionRights.length === 0 ? (
          <EmptyState title="No decision rights yet" body="A decision right says who may decide something, such as approving a new definition, and who it goes to when stuck." action={<Button disabled={!m.roles.length} title={m.roles.length ? undefined : "Add a role first"} onClick={() => edit((x) => { const d = defaultRoleIds(x); x.decisionRights.push({ id: newId("dr"), decision: "New decision", ownerRoleId: d.owner, escalationRoleId: d.escalation, threshold: "" }); })}><Plus className="h-4 w-4" />Add a decision</Button>} />
        ) : phone ? (
          <ul className="divide-y" data-testid="rights-phone-list">
            {m.decisionRights.map((d) => {
              const ownerVacant = isVacant(getRole(m, d.ownerRoleId));
              const open = editing === d.id;
              return (
                <li key={d.id} className="py-3" data-testid="right-phone-row">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{d.decision}</div>
                      <dl className="mt-1 grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
                        <dt className="text-muted-foreground">Decides</dt><dd className={cn("min-w-0 break-words", ownerVacant && "font-medium text-destructive")}>{roleText(d.ownerRoleId)}{ownerVacant ? " · vacant" : ""}</dd>
                        <dt className="text-muted-foreground">Escalates to</dt><dd className="min-w-0 break-words">{roleText(d.escalationRoleId)}</dd>
                        <dt className="text-muted-foreground">Threshold</dt><dd className={cn("min-w-0 break-words", !d.threshold.trim() && "text-warning-foreground")}>{d.threshold.trim() || "Not set"}</dd>
                      </dl>
                    </div>
                    <Button size="icon" variant="outline" className="h-8 w-8 shrink-0" aria-label={`${open ? "Done editing" : "Edit"} ${d.decision}`} aria-expanded={open} onClick={() => setEditing(open ? null : d.id)}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label={`Delete ${d.decision}`} onClick={() => remove(d.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                  {open && (
                    <div className="mt-2 grid gap-2 rounded-md border p-2 text-xs" data-testid="right-phone-editor">
                      <label className="space-y-1"><span className="text-muted-foreground">Decision</span><CommitInput label={`Decision ${d.id}`} value={d.decision} onCommit={(v) => upd(d.id, (t) => { t.decision = v; })} /></label>
                      <div className="space-y-1"><span className="text-muted-foreground">Decision owner</span><RoleSelect m={m} value={d.ownerRoleId} label={`Decision owner of ${d.decision}`} className={ownerVacant ? "border-destructive" : undefined} onChange={(v) => v && upd(d.id, (t) => { t.ownerRoleId = v; })} /></div>
                      <div className="space-y-1"><span className="text-muted-foreground">Escalates to</span><RoleSelect m={m} value={d.escalationRoleId} label={`Escalation for ${d.decision}`} onChange={(v) => v && upd(d.id, (t) => { t.escalationRoleId = v; })} /></div>
                      <label className="space-y-1"><span className="text-muted-foreground">Threshold</span><CommitInput label={`Threshold for ${d.decision}`} value={d.threshold} onCommit={(v) => upd(d.id, (t) => { t.threshold = v; })} /></label>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
        <Table className="stack-table">
          <TableHeader><TableRow><TableHead>Decision</TableHead><TableHead className="w-52">Decision owner</TableHead><TableHead className="w-52">Escalates to</TableHead><TableHead className="min-w-48">Threshold</TableHead><TableHead>Check</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {m.decisionRights.map((d) => {
              const ownerVacant = isVacant(getRole(m, d.ownerRoleId));
              return (
                <TableRow key={d.id}>
                  <TableCell data-sc="title" className="min-w-56"><CommitInput value={d.decision} label={`Decision ${d.id}`} onCommit={(v) => upd(d.id, (t) => { t.decision = v; })} /></TableCell>
                  <TableCell data-label="Decision owner"><RoleSelect m={m} value={d.ownerRoleId} className={ownerVacant ? "border-destructive" : undefined} onChange={(v) => v && upd(d.id, (t) => { t.ownerRoleId = v; })} /></TableCell>
                  <TableCell data-label="Escalates to"><RoleSelect m={m} value={d.escalationRoleId} onChange={(v) => v && upd(d.id, (t) => { t.escalationRoleId = v; })} /></TableCell>
                  <TableCell data-label="Threshold" className="min-w-48"><CommitInput value={d.threshold} label={`Threshold for ${d.decision}`} onCommit={(v) => upd(d.id, (t) => { t.threshold = v; })} /></TableCell>
                  <TableCell data-label="Check">{flagsOf(d).length === 0 ? <Badge variant="secondary" className="text-xs">OK</Badge> : <Badge variant="outline" data-testid="right-flag" className="whitespace-nowrap border-warning/40 bg-warning/15 text-xs text-warning-foreground" title={flagsOf(d).join("; ")}>{flagsOf(d)[0]}{flagsOf(d).length > 1 && ` +${flagsOf(d).length - 1}`}</Badge>}</TableCell>
                  <TableCell data-sc="action"><Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Delete ${d.decision}`} onClick={() => remove(d.id)}><Trash2 className="h-3.5 w-3.5" /></Button></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        )}
      </CardContent>
    </Card>
  );
}
