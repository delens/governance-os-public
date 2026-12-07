import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, History, Pencil, Plus, X } from "lucide-react";
import { CommitInput, OverflowMenu, PageHeader, RoleSelect } from "@/components/gov/ui";
import { EmptyState, FieldHelp } from "@/components/gov/help";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { download, downloadRegistersWorkbook, tabSearch } from "@/lib/gov-utils";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { ART9_CONDITIONS, ART9_NOT_APPLICABLE, DOMAINS, LAWFUL_BASES, PROCESSING_ROLES, SURVIVORSHIP_RULES, TRANSFER_SAFEGUARDS } from "@/domain/types";
import type { MasterAttribute, ProcessingRole, SurvivorshipRule, TransferSafeguard } from "@/domain/types";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { CodeList, DataContract, Domain, LawfulBasis, MasterEntity, ModelState, ProcessingActivity, ReportAsset, RetentionRule } from "@/domain/types";
import {
  attributeSummary, codeListOverdue, codeLists, contractGaps, criticalFlows, disposalOverdue, duplicatesOverTolerance, newMasterAttribute, emptyContract, failingCdesOf, hasTransfer, HIGH_STAKES, masterEntities, newCodeList, newMasterEntity, newProcessingActivity, newReportAsset, newRetentionRule,
  personalDataSystemsWithoutRecord, processingActivities, recertificationOverdue, reportAssets, retentionRules,
  art9Letter, art9Missing,
} from "@/domain/engine/registers";
import { flowLineage } from "@/domain/engine/lineage";
import { codeListGaps, documentGaps, flowContractGaps, masterGaps, recordGaps, registerGapCounts, reportGaps, retentionGaps } from "@/domain/engine/register-gaps";
import { documentHistory, documentReviewOverdue, documents, newDocument } from "@/domain/engine/documents";
import { changeLogCsv, changesSince, summarizeChanges } from "@/domain/engine/audit";
import { lastPeriod } from "@/domain/engine/periods";
import { DOCUMENT_KINDS, DOCUMENT_STATUSES } from "@/domain/types";
import type { AuditEntry, DocumentRecord } from "@/domain/types";
import { useState } from "react";
import { useFilteredList } from "@/lib/filtered-list";
import { urlQuery } from "@/lib/url-query";
import { FacetSelect, ListMore, ListTools } from "@/components/gov/ListControls";
import { ownerFacetOptions, urlOwner, useOwnerStatus } from "@/lib/list-facets";
import { REGISTER_CSV, csvFileName, exportContractsCsv } from "@/domain/engine/sheet-export";
import { TraceabilityView } from "@/components/gov/TraceabilityView";
import { Field, ReadField, ReadFirstCard } from "@/components/gov/ReadFirst";
import { traceChains } from "@/domain/engine/traceability";
import { ExceptionsRegister } from "@/components/gov/ExceptionsRegister";
import { AssetTrend } from "@/components/gov/AssetTrend";
import { reportHistory } from "@/domain/engine/periods";
import { policyExceptions } from "@/domain/engine/registers";

export const Route = createFileRoute("/registers")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; q?: string; owner?: string } => ({ ...tabSearch(s), ...urlQuery(s), ...urlOwner(s) }),
  head: () => ({ meta: [
    { title: "Registers · Governance OS" },
    { name: "description", content: "Master data, code lists, GDPR Article 30 records, retention schedule, certified reports, data contracts and governed documents, each with an owner, plus a log of every change." },
    { property: "og:title", content: "Registers · Governance OS" },
    { property: "og:description", content: "Master data, code lists, GDPR Article 30 records, retention schedule, certified reports, data contracts and governed documents, each with an owner, plus a log of every change." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Registers,
});

const TABS = ["master", "reference", "processing", "retention", "documents", "exceptions", "reports", "contracts", "traceability", "changes"] as const;
const NONE = "__none";

function Registers() {
  const { tab, q: qUrl, owner: ownerUrl } = Route.useSearch();
  const navigate = Route.useNavigate();
  const m = useModel();
  const current = TABS.includes(tab as (typeof TABS)[number]) ? tab! : "master";
  return (
    <div className="space-y-4">
      <PageHeader title="Registers" desc="Master data, code lists, records of processing, retention, policy exceptions, certified reports, data contracts, batch and lot traceability, documents and the change log."
        actions={<Button size="sm" variant="outline" data-testid="export-all-xlsx" onClick={() => void downloadRegistersWorkbook(m)}><Download className="h-4 w-4" />All registers (Excel)</Button>} />
      <Tabs value={current} onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}>
        <RegisterNav m={m} current={current} onPick={(v) => void navigate({ search: { tab: v }, replace: true })} />
        <TabsContent value="master"><MasterTab /></TabsContent>
        <TabsContent value="reference"><ReferenceTab /></TabsContent>
        <TabsContent value="processing"><ProcessingTab /></TabsContent>
        <TabsContent value="retention"><RetentionTab /></TabsContent>
        <TabsContent value="exceptions"><ExceptionsRegister q={qUrl} owner={ownerUrl} /></TabsContent>
        <TabsContent value="reports"><ReportsTab /></TabsContent>
        <TabsContent value="contracts"><ContractsTab /></TabsContent>
        <TabsContent value="traceability"><TraceabilityView m={m} /></TabsContent>
        <TabsContent value="documents"><DocumentsTab /></TabsContent>
        <TabsContent value="changes"><ChangeLogTab /></TabsContent>
      </Tabs>
    </div>
  );
}

function SystemSelect({ m, value, onChange, label, allowNone = true }: { m: ModelState; value: string | null | undefined; onChange: (v: string | null) => void; label: string; allowNone?: boolean }) {
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger className={cn("h-8 text-xs", !value && "border-warning")} aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>
        {allowNone && <SelectItem value={NONE}>Not set</SelectItem>}
        {m.systems.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Chips with remove buttons plus an "add" select, for lists of CDE or system ids. */
function IdChips({ ids, options, onChange, addLabel, label }: { ids: string[]; options: { id: string; name: string }[]; onChange: (ids: string[]) => void; addLabel: string; label: string }) {
  const name = (id: string) => options.find((o) => o.id === id)?.name ?? id;
  const rest = options.filter((o) => !ids.includes(o.id));
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1">
        {ids.map((id) => (
          <Badge key={id} variant="outline" className="gap-1 pr-1 text-xs font-normal">{name(id)}
            <button type="button" className="rounded p-0.5 hover:bg-muted" aria-label={`Remove ${name(id)} from ${label}`} onClick={() => onChange(ids.filter((x) => x !== id))}><X className="h-3 w-3" /></button>
          </Badge>
        ))}
        {!ids.length && <span className="text-xs text-muted-foreground">None yet</span>}
      </div>
      {rest.length > 0 && (
        <Select value="" onValueChange={(v) => onChange([...ids, v])}>
          <SelectTrigger className="h-7 text-xs text-muted-foreground" aria-label={`${addLabel} (${label})`}><SelectValue placeholder={`+ ${addLabel}`} /></SelectTrigger>
          <SelectContent>{rest.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent>
        </Select>
      )}
    </div>
  );
}

function useUpdater<K extends "masterEntities" | "codeLists" | "processingActivities" | "retentionRules" | "reports" | "documents">(key: K) {
  const edit = useGov((s) => s.edit);
  type T = NonNullable<ModelState[K]>[number];
  return {
    upd: (id: string, fn: (x: T) => void) => edit((m) => { const list = (m[key] ?? []) as T[]; const t = list.find((x) => x.id === id); if (t) fn(t); }),
    add: (x: T) => edit((m) => { m[key] = [...((m[key] ?? []) as T[]), x] as ModelState[K]; }),
    remove: (id: string) => edit((m) => { m[key] = ((m[key] ?? []) as T[]).filter((x) => x.id !== id) as ModelState[K]; }),
  };
}

/** Search words for a record's owner, so "no owner" or a role name finds the right rows. */
function ownerWordsFor(m: { roles: { id: string; name: string }[] }) {
  const names = new Map(m.roles.map((r) => [r.id, r.name]));
  return (id: string | null | undefined): string[] => (id ? [names.get(id) ?? ""] : ["no owner"]);
}

function MasterTab() {
  const m = useModel();
  const who = ownerWordsFor(m);
  const { upd, add, remove } = useUpdater("masterEntities");
  const { sysName, roleName } = useNames(m);
  const list = masterEntities(m);
  const { q: qUrl } = Route.useSearch();
  const facets = useOwnerStatus(list, (x) => x.ownerRoleId, undefined, Route.useSearch().owner);
  const f = useFilteredList(facets.visible, (x) => [x.name, x.domain, ...who(x.ownerRoleId)], qUrl);
  const cdes = m.cdes.map((c) => ({ id: c.id, name: c.name }));
  const systems = m.systems.map((s) => ({ id: s.id, name: s.name }));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">One golden version of each shared business object: where it is mastered, who owns it, how duplicates are found and which value wins. ISO 8000-110 covers how master data is exchanged with its meaning intact.</p>
        <Button size="sm" onClick={() => add(newMasterEntity())}><Plus className="h-4 w-4" />Add master entity</Button>
      </div>
      <ListTools f={f} noun="master entities" total={list.length} fileName={csvFileName(m, "master-data")} csv={REGISTER_CSV.master!.build(m)} testId="export-master-data">
        <FacetSelect label="Owner" testId="filter-owner" value={facets.owner} onChange={facets.setOwner} options={ownerFacetOptions(list.map((x) => x.ownerRoleId), m.roles)} />
      </ListTools>
      {list.length === 0 && <EmptyState title="No master data entities yet" body="Start with the objects every system shares: customer, supplier, material or product, plant and legal entity." action={<Button onClick={() => add(newMasterEntity())}><Plus className="h-4 w-4" />Add master entity</Button>} />}
      {f.paged.shown.map((e: MasterEntity) => {
        const over = duplicatesOverTolerance(e);
        const attr = attributeSummary(e);
        return (
          <ReadFirstCard key={e.id} testId="master-row" title={e.name} badge={<Badge variant={over ? "destructive" : "secondary"} className="whitespace-nowrap text-xs">{e.duplicatePct}% duplicates · tolerance {e.duplicateTolerancePct}%</Badge>}
            menu={<OverflowMenu label={`Actions for ${e.name}`} items={[{ label: "Delete master entity", destructive: true, onClick: () => remove(e.id) }]} />}
            facts={[["System of record", sysName(e.systemOfRecordId), !e.systemOfRecordId], ["Domain", e.domain], ["Owner", roleName(e.ownerRoleId), !e.ownerRoleId], ["Steward", roleName(e.stewardRoleId), !e.stewardRoleId], ["Golden records", e.records.toLocaleString("en-GB")], ["Match rule", e.matchRule.trim() || "Not written", !e.matchRule.trim()],
              ["Key attributes", attr.total ? (attr.settled === attr.total ? `${attr.total}, each with a survivorship rule` : `${attr.total}, ${attr.total - attr.settled} without a winning system`) : "None listed", !attr.total || attr.settled < attr.total],
              ["Complete golden records", e.completePct === undefined ? "Not measured" : `${e.completePct}%`, e.completePct === undefined],
              ["Waiting for a steward", e.stewardQueue === undefined ? "Not counted" : `${e.stewardQueue.toLocaleString("en-GB")} possible duplicate${e.stewardQueue === 1 ? "" : "s"}`]]}
            gaps={masterGaps(m, e)} description="Master data entity. Each field saves when you leave it.">
              <Field label="Name" className="sm:col-span-2"><CommitInput label={`Name of master entity ${e.id}`} value={e.name} onCommit={(v) => upd(e.id, (t) => { t.name = v || t.name; })} /></Field>
              <Field label="Domain">
                <Select value={e.domain} onValueChange={(v) => upd(e.id, (t) => { t.domain = v as Domain; })}>
                  <SelectTrigger className="h-8 text-xs" aria-label={`Domain of ${e.name}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{DOMAINS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="System of record"><SystemSelect m={m} label={`System of record for ${e.name}`} value={e.systemOfRecordId} onChange={(v) => upd(e.id, (t) => { t.systemOfRecordId = v; })} /></Field>
              <Field label="Matching hub (optional)"><SystemSelect m={m} label={`Matching hub for ${e.name}`} value={e.hubSystemId ?? null} onChange={(v) => upd(e.id, (t) => { t.hubSystemId = v; })} /></Field>
              <Field label="Business owner"><RoleSelect m={m} value={e.ownerRoleId} allowNone label={`Owner of ${e.name}`} onChange={(v) => upd(e.id, (t) => { t.ownerRoleId = v ?? null; })} /></Field>
              <Field label="Steward"><RoleSelect m={m} value={e.stewardRoleId} allowNone label={`Steward of ${e.name}`} onChange={(v) => upd(e.id, (t) => { t.stewardRoleId = v ?? null; })} /></Field>
              <Field label="Match rule: when two records are the same" className="sm:col-span-2"><CommitInput label={`Match rule for ${e.name}`} className={cn(!e.matchRule.trim() && "border-warning")} placeholder="e.g. same VAT number, or same name and postcode" value={e.matchRule} onCommit={(v) => upd(e.id, (t) => { t.matchRule = v; })} /></Field>
              <Field label="Survivorship: which value wins" className="sm:col-span-2"><CommitInput label={`Survivorship rule for ${e.name}`} className={cn(!e.survivorship.trim() && "border-warning")} placeholder="e.g. ERP wins for addresses, CRM for contacts" value={e.survivorship} onCommit={(v) => upd(e.id, (t) => { t.survivorship = v; })} /></Field>
              <Field label="Golden records"><CommitInput type="number" min={0} label={`Golden records of ${e.name}`} value={e.records} onCommit={(v) => upd(e.id, (t) => { t.records = Math.max(0, Math.round(Number(v) || 0)); })} /></Field>
              <Field label="Duplicates now / accepted (%)">
                <div className="flex gap-1">
                  <CommitInput type="number" step="0.1" min={0} max={100} label={`Duplicate share of ${e.name}`} className={cn(over && "border-destructive text-destructive")} value={e.duplicatePct} onCommit={(v) => upd(e.id, (t) => { t.duplicatePct = Math.min(100, Math.max(0, Number(v) || 0)); })} />
                  <CommitInput type="number" step="0.1" min={0} max={100} label={`Accepted duplicate share of ${e.name}`} value={e.duplicateTolerancePct} onCommit={(v) => upd(e.id, (t) => { t.duplicateTolerancePct = Math.min(100, Math.max(0, Number(v) || 0)); })} />
                </div>
              </Field>
              <Field label="Complete golden records (%)"><CommitInput type="number" step="0.1" min={0} max={100} label={`Complete golden records of ${e.name}`} value={e.completePct ?? ""} placeholder="Not measured" onCommit={(v) => upd(e.id, (t) => { if (v.trim() === "") delete t.completePct; else t.completePct = Math.min(100, Math.max(0, Number(v) || 0)); })} /></Field>
              <Field label="Possible duplicates waiting for a steward"><CommitInput type="number" min={0} label={`Steward queue of ${e.name}`} value={e.stewardQueue ?? ""} placeholder="Not counted" onCommit={(v) => upd(e.id, (t) => { if (v.trim() === "") delete t.stewardQueue; else t.stewardQueue = Math.max(0, Math.round(Number(v) || 0)); })} /></Field>
              <Field label="Key attributes: which value survives a merge" className="sm:col-span-2"><MasterAttributesEditor m={m} e={e} onChange={(fn) => upd(e.id, fn)} /></Field>
              <Field label="Critical data it carries"><IdChips label={e.name} ids={e.cdeIds} options={cdes} addLabel="Link CDE" onChange={(ids) => upd(e.id, (t) => { t.cdeIds = ids; })} /></Field>
              <Field label="Systems that use it"><IdChips label={`${e.name} consumers`} ids={e.consumerSystemIds} options={systems} addLabel="Add system" onChange={(ids) => upd(e.id, (t) => { t.consumerSystemIds = ids; })} /></Field>
            </ReadFirstCard>
        );
      })}
      <ListMore f={f} noun="master entities" />
    </div>
  );
}

function ReferenceTab() {
  const m = useModel();
  const who = ownerWordsFor(m);
  const { upd, add, remove } = useUpdater("codeLists");
  const { sysName, roleName } = useNames(m);
  const list = codeLists(m);
  const { q: qUrl } = Route.useSearch();
  const facets = useOwnerStatus(list, (x) => x.ownerRoleId, undefined, Route.useSearch().owner);
  const f = useFilteredList(facets.visible, (x) => [x.name, x.standard, ...who(x.ownerRoleId)], qUrl);
  const cdes = m.cdes.map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">Lists of allowed values used across systems. Follow an external standard where one exists (ISO 4217 currencies, ISO 3166 countries, UN/ECE Recommendation 20 units of measure) and give every list an owner, a change process and a review date.</p>
        <Button size="sm" onClick={() => add(newCodeList())}><Plus className="h-4 w-4" />Add code list</Button>
      </div>
      <ListTools f={f} noun="code lists" total={list.length} fileName={csvFileName(m, "code-lists")} csv={REGISTER_CSV.reference!.build(m)} testId="export-code-lists">
        <FacetSelect label="Owner" testId="filter-owner" value={facets.owner} onChange={facets.setOwner} options={ownerFacetOptions(list.map((x) => x.ownerRoleId), m.roles)} />
      </ListTools>
      {list.length === 0 && <EmptyState title="No code lists yet" body="Start with currencies, countries, units of measure and your own reason codes." action={<Button onClick={() => add(newCodeList())}><Plus className="h-4 w-4" />Add code list</Button>} />}
      {f.paged.shown.map((c: CodeList) => {
        const late = codeListOverdue(c);
        return (
          <ReadFirstCard key={c.id} testId="code-list-row" title={c.name} badge={<Badge variant={late ? "destructive" : "secondary"} className="whitespace-nowrap text-xs">{late ? "Review overdue" : `Review due ${c.reviewDue.slice(0, 10)}`}</Badge>}
            menu={<OverflowMenu label={`Actions for ${c.name}`} items={[{ label: "Delete code list", destructive: true, onClick: () => remove(c.id) }]} />}
            facts={[["Standard", c.standard || "Internal"], ["Owner", roleName(c.ownerRoleId), !c.ownerRoleId], ["Maintained in", sysName(c.systemId), !c.systemId], ["Values", c.values.toLocaleString("en-GB")], ["Next review", c.reviewDue.slice(0, 10) || "Not set", late], ["Change process", c.changeProcess.trim() || "Not written", !c.changeProcess.trim()]]}
            gaps={codeListGaps(m, c)} description="Code list. Each field saves when you leave it.">
              <Field label="Name" className="sm:col-span-2"><CommitInput label={`Name of code list ${c.id}`} value={c.name} onCommit={(v) => upd(c.id, (t) => { t.name = v || t.name; })} /></Field>
              <Field label="Standard"><CommitInput label={`Standard for ${c.name}`} placeholder="e.g. ISO 4217, or Internal" value={c.standard} onCommit={(v) => upd(c.id, (t) => { t.standard = v || "Internal"; })} /></Field>
              <Field label="Owner"><RoleSelect m={m} value={c.ownerRoleId} allowNone label={`Owner of ${c.name}`} onChange={(v) => upd(c.id, (t) => { t.ownerRoleId = v ?? null; })} /></Field>
              <Field label="Maintained in"><SystemSelect m={m} label={`System that maintains ${c.name}`} value={c.systemId} onChange={(v) => upd(c.id, (t) => { t.systemId = v; })} /></Field>
              <Field label="Values"><CommitInput type="number" min={0} label={`Number of values in ${c.name}`} value={c.values} onCommit={(v) => upd(c.id, (t) => { t.values = Math.max(0, Math.round(Number(v) || 0)); })} /></Field>
              <Field label="How a value is added or retired" className="sm:col-span-2"><CommitInput label={`Change process for ${c.name}`} placeholder="e.g. request to the owner, approved in the monthly data council" value={c.changeProcess} onCommit={(v) => upd(c.id, (t) => { t.changeProcess = v; })} /></Field>
              <Field label="Last reviewed / next review">
                <div className="flex gap-1">
                  <CommitInput label={`Last review of ${c.name}`} placeholder="YYYY-MM-DD" value={c.lastReviewed.slice(0, 10)} onCommit={(v) => upd(c.id, (t) => { t.lastReviewed = v; })} />
                  <CommitInput label={`Next review of ${c.name}`} placeholder="YYYY-MM-DD" className={cn(late && "border-destructive")} value={c.reviewDue.slice(0, 10)} onCommit={(v) => upd(c.id, (t) => { t.reviewDue = v; })} />
                </div>
              </Field>
              <Field label="Critical data that uses it"><IdChips label={c.name} ids={c.cdeIds} options={cdes} addLabel="Link CDE" onChange={(ids) => upd(c.id, (t) => { t.cdeIds = ids; })} /></Field>
            </ReadFirstCard>
        );
      })}
      <ListMore f={f} noun="code lists" />
    </div>
  );
}

const DPIA: { id: ProcessingActivity["dpia"]; label: string }[] = [
  { id: "not-assessed", label: "Not assessed" }, { id: "not-needed", label: "Not needed" }, { id: "needed", label: "Needed, not done" }, { id: "done", label: "Done" },
];

function ProcessingTab() {
  const m = useModel();
  const who = ownerWordsFor(m);
  const { add, remove } = useUpdater("processingActivities");
  const list = processingActivities(m);
  const { q: qUrl } = Route.useSearch();
  const facets = useOwnerStatus(list, (x) => x.ownerRoleId, undefined, Route.useSearch().owner);
  const f = useFilteredList(facets.visible, (x) => [x.name, x.purpose, x.dataCategories, ...who(x.ownerRoleId)], qUrl);
  const uncovered = personalDataSystemsWithoutRecord(m);
  const [editing, setEditing] = useState<string | null>(null);
  const editingRec = list.find((x) => x.id === editing);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">The record GDPR Article 30(1) asks a controller to keep: purposes, categories of people and data, recipients, transfers outside the EEA, time limits for erasure and security measures. The lawful basis (Article 6) and the DPIA decision (Article 35) are kept with it. This is guidance, not legal advice.</p>
        <Button size="sm" onClick={() => add(newProcessingActivity())}><Plus className="h-4 w-4" />Add processing record</Button>
      </div>
      {uncovered.length > 0 && (
        <div className="rounded-md border border-warning/50 bg-warning/10 p-3 text-xs" role="status">
          <span className="font-medium">Systems with personal data that no record lists: </span>{uncovered.map((s) => s.name).join(", ")}.
        </div>
      )}
      <ListTools f={f} noun="processing records" total={list.length} fileName={csvFileName(m, "processing-records")} csv={REGISTER_CSV.processing!.build(m)} testId="export-processing-records">
        <FacetSelect label="Owner" testId="filter-owner" value={facets.owner} onChange={facets.setOwner} options={ownerFacetOptions(list.map((x) => x.ownerRoleId), m.roles)} />
      </ListTools>
      {list.length === 0 && <EmptyState title="No processing records yet" body="Start with customer accounts, order fulfilment and employee administration, then link the systems that carry each one." action={<Button onClick={() => add(newProcessingActivity())}><Plus className="h-4 w-4" />Add processing record</Button>} />}
      {f.paged.shown.map((a: ProcessingActivity) => {
        const gaps = recordGaps(a);
        return (
          <Card key={a.id} data-testid="processing-row">
            <CardContent className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
              <div className="min-w-0 space-y-1.5">
                <CardTitle className="text-base">{a.name}</CardTitle>
                <p className={cn("text-sm", a.purpose.trim() ? "text-muted-foreground" : "text-warning-foreground")}>{a.purpose.trim() || "No purpose written yet"}</p>
                <dl className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs sm:grid-cols-2 sm:gap-x-4 sm:gap-y-1 lg:grid-cols-3">
                  <ReadField label="Role">{PROCESSING_ROLES.find((r) => r.id === (a.role ?? "controller"))?.label}</ReadField>
                  {a.role === "processor"
                    ? <ReadField label="Acts for" warn={!a.controllersServed?.trim()}>{a.controllersServed?.trim() || "No controller named"}</ReadField>
                    : <ReadField label="Lawful basis" warn={a.lawfulBasis === "not-set"}>{LAWFUL_BASES.find((b) => b.id === a.lawfulBasis)?.label ?? "Not set"}</ReadField>}
                  <ReadField label="Owner" warn={!a.ownerRoleId}>{a.ownerRoleId ? who(a.ownerRoleId)[0] : "None"}</ReadField>
                  <ReadField label="Kept for" warn={!a.retention.trim()}>{a.retention.trim() || "Not set"}</ReadField>
                  <ReadField label="DPIA" warn={a.dpia === "needed"}>{DPIA.find((d) => d.id === a.dpia)?.label}</ReadField>
                  <ReadField label="Outside the EEA" warn={hasTransfer(a) && (a.transferSafeguard ?? "not-set") === "not-set"}>{hasTransfer(a) ? `${a.transfers.trim()} · ${TRANSFER_SAFEGUARDS.find((t) => t.id === (a.transferSafeguard ?? "not-set"))?.label}` : "None"}</ReadField>
                  {a.specialCategories?.trim() && <ReadField label="Special categories (Art. 9)" warn={a.role !== "processor" && art9Missing(a)}>{a.specialCategories.trim()}{art9Letter(a.art9Condition) ? ` · ${a.art9Condition!.trim()}` : a.role === "processor" ? " · condition set by the controller" : " · no condition"}</ReadField>}
                </dl>
                {gaps.length > 0 && <p className="text-xs text-warning-foreground" data-testid="processing-gaps">To complete: {gaps.join(", ")}.</p>}
              </div>
              <div className="flex items-center gap-1 sm:justify-end">
                <Button size="sm" variant="outline" aria-label={`Edit ${a.name}`} onClick={() => setEditing(a.id)}><Pencil className="h-3.5 w-3.5" />Edit</Button>
                <OverflowMenu label={`Actions for ${a.name}`} items={[{ label: "Delete processing record", destructive: true, onClick: () => remove(a.id) }]} />
              </div>
            </CardContent>
          </Card>
        );
      })}
      <Sheet open={!!editingRec} onOpenChange={(v) => { if (!v) setEditing(null); }}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          {editingRec && <ProcessingEditor a={editingRec} />}
        </SheetContent>
      </Sheet>
      <ListMore f={f} noun="processing records" />
    </div>
  );
}

/** Plain names for ids on a read-first card. */
function useNames(m: ModelState) {
  return {
    sysName: (id: string | null | undefined) => (id ? m.systems.find((x) => x.id === id)?.name ?? id : "None"),
    roleName: (id: string | null | undefined) => (id ? m.roles.find((x) => x.id === id)?.name ?? id : "None"),
  };
}

/** Key attributes of a master entity, one row each: name, survivorship rule, winning system, required. Each change saves at once. */
function MasterAttributesEditor({ m, e, onChange }: { m: ModelState; e: MasterEntity; onChange: (fn: (t: MasterEntity) => void) => void }) {
  const list = e.attributes ?? [];
  const set = (i: number, fn: (a: MasterAttribute) => void) => onChange((t) => { const a = (t.attributes ??= [])[i]; if (a) fn(a); });
  return (
    <div className="space-y-2" data-testid="master-attributes">
      {list.length === 0 && <p className="text-xs text-muted-foreground">List the attributes that make a golden record, such as VAT number, legal name and delivery address, and say which value wins when systems disagree.</p>}
      {list.map((a, i) => (
        <div key={i} className="grid gap-1.5 rounded border p-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <CommitInput label={`Attribute ${i + 1} of ${e.name}`} placeholder="Attribute, e.g. VAT number" value={a.name} onCommit={(v) => set(i, (x) => { x.name = v; })} />
          <Select value={a.rule} onValueChange={(v) => set(i, (x) => { x.rule = v as SurvivorshipRule; if (v !== "source-priority") x.winnerSystemId = null; })}>
            <SelectTrigger className="h-8 text-xs" aria-label={`Survivorship rule for ${a.name || `attribute ${i + 1}`}`}><SelectValue /></SelectTrigger>
            <SelectContent>{SURVIVORSHIP_RULES.map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}</SelectContent>
          </Select>
          {a.rule === "source-priority" ? (
            <SystemSelect m={m} label={`Winning system for ${a.name || `attribute ${i + 1}`}`} value={a.winnerSystemId} onChange={(v) => set(i, (x) => { x.winnerSystemId = v; })} />
          ) : <span className="self-center text-xs text-muted-foreground">No single system wins</span>}
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={a.required} onChange={(ev) => set(i, (x) => { x.required = ev.target.checked; })} />Required</label>
            <Button type="button" size="sm" variant="ghost" aria-label={`Remove ${a.name || `attribute ${i + 1}`}`} onClick={() => onChange((t) => { t.attributes = (t.attributes ?? []).filter((_, k) => k !== i); })}><X className="h-3.5 w-3.5" /></Button>
          </div>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => onChange((t) => { (t.attributes ??= []).push(newMasterAttribute()); })}><Plus className="h-3.5 w-3.5" />Add attribute</Button>
    </div>
  );
}

/** The full Article 30 record in a side drawer: every field saves as you leave it. */
function ProcessingEditor({ a }: { a: ProcessingActivity }) {
  const m = useModel();
  const processor = a.role === "processor";
  const { upd } = useUpdater("processingActivities");
  const systems = m.systems.map((s) => ({ id: s.id, name: s.name }));
  return (
    <>
      <SheetHeader>
        <SheetTitle>{a.name}</SheetTitle>
        <SheetDescription>GDPR Article 30 record. Each field saves when you leave it.</SheetDescription>
      </SheetHeader>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2"><CommitInput label={`Name of processing record ${a.id}`} value={a.name} onCommit={(v) => upd(a.id, (t) => { t.name = v || t.name; })} /></Field>
        <Field label="Role">
          <Select value={a.role ?? "controller"} onValueChange={(v) => upd(a.id, (t) => { t.role = v as ProcessingRole; })}>
            <SelectTrigger className="h-8 text-xs" aria-label={`Role in ${a.name}`}><SelectValue /></SelectTrigger>
            <SelectContent>{PROCESSING_ROLES.map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label={processor ? "Our name and contact (processor)" : "Controller contact"}><CommitInput label={`Controller contact of ${a.name}`} className={cn(!a.controllerContact?.trim() && "border-warning")} placeholder="Company, department, email" value={a.controllerContact ?? ""} onCommit={(v) => upd(a.id, (t) => { t.controllerContact = v; })} /></Field>
        <Field label="Data protection officer"><CommitInput label={`DPO contact of ${a.name}`} placeholder="Name or role, email (if you have a DPO)" value={a.dpoContact ?? ""} onCommit={(v) => upd(a.id, (t) => { t.dpoContact = v; })} /></Field>
        {processor && (
          <div className="grid gap-3 rounded-md border border-primary/30 bg-primary/5 p-3 sm:col-span-2 sm:grid-cols-2" data-testid="art30-2">
            <p className="text-xs text-muted-foreground sm:col-span-2">As a processor you keep the Article 30(2) record: each controller you act for, what you do for each, transfers and security. Purpose, lawful basis and retention are the controller's to decide.</p>
            <Field label="Controllers we act for (name and contact)" className="sm:col-span-2"><CommitInput label={`Controllers served by ${a.name}`} className={cn(!a.controllersServed?.trim() && "border-warning")} placeholder="e.g. Customer AB, privacy@customer.example" value={a.controllersServed ?? ""} onCommit={(v) => upd(a.id, (t) => { t.controllersServed = v; })} /></Field>
            <Field label="Processing done for each controller" className="sm:col-span-2"><CommitInput label={`Processing done for controllers in ${a.name}`} className={cn(!a.processingForControllers?.trim() && "border-warning")} placeholder="e.g. hosting and support of their order data" value={a.processingForControllers ?? ""} onCommit={(v) => upd(a.id, (t) => { t.processingForControllers = v; })} /></Field>
          </div>
        )}

            <Field label="Purpose" className="sm:col-span-2"><CommitInput label={`Purpose of ${a.name}`} className={cn(!processor && !a.purpose.trim() && "border-warning")} value={a.purpose} onCommit={(v) => upd(a.id, (t) => { t.purpose = v; })} /></Field>
            <Field label="Lawful basis">
              <Select value={a.lawfulBasis} onValueChange={(v) => upd(a.id, (t) => { t.lawfulBasis = v as LawfulBasis; })}>
                <SelectTrigger className={cn("h-8 text-xs", !processor && a.lawfulBasis === "not-set" && "border-warning")} aria-label={`Lawful basis of ${a.name}`}><SelectValue /></SelectTrigger>
                <SelectContent>{LAWFUL_BASES.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Owner"><RoleSelect m={m} value={a.ownerRoleId} allowNone label={`Owner of ${a.name}`} onChange={(v) => upd(a.id, (t) => { t.ownerRoleId = v ?? null; })} /></Field>
            <Field label="People concerned"><CommitInput label={`Data subjects of ${a.name}`} placeholder="e.g. customers' contact persons" value={a.dataSubjects} onCommit={(v) => upd(a.id, (t) => { t.dataSubjects = v; })} /></Field>
            <Field label="Personal data"><CommitInput label={`Data categories of ${a.name}`} placeholder="e.g. name, work email, phone" value={a.dataCategories} onCommit={(v) => upd(a.id, (t) => { t.dataCategories = v; })} /></Field>
            <Field label="Recipients"><CommitInput label={`Recipients of ${a.name}`} placeholder="e.g. carriers, payroll provider" value={a.recipients} onCommit={(v) => upd(a.id, (t) => { t.recipients = v; })} /></Field>
            <Field label="Transfers outside the EEA"><CommitInput label={`Transfers of ${a.name}`} placeholder="None, or country and safeguard" value={a.transfers} onCommit={(v) => upd(a.id, (t) => { t.transfers = v; })} /></Field>
            <Field label="Kept for"><CommitInput label={`Retention of ${a.name}`} className={cn(!processor && !a.retention.trim() && "border-warning")} placeholder="e.g. contract + 6 years" value={a.retention} onCommit={(v) => upd(a.id, (t) => { t.retention = v; })} /></Field>
            <Field label="Security measures"><CommitInput label={`Security measures of ${a.name}`} className={cn(!a.security.trim() && "border-warning")} placeholder="e.g. role-based access, encryption at rest" value={a.security} onCommit={(v) => upd(a.id, (t) => { t.security = v; })} /></Field>
            <Field label="DPIA">
              <Select value={a.dpia} onValueChange={(v) => upd(a.id, (t) => { t.dpia = v as ProcessingActivity["dpia"]; })}>
                <SelectTrigger className={cn("h-8 text-xs", a.dpia === "needed" && "border-destructive")} aria-label={`DPIA status of ${a.name}`}><SelectValue /></SelectTrigger>
                <SelectContent>{DPIA.map((d) => <SelectItem key={d.id} value={d.id}>{d.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Systems that carry it"><IdChips label={a.name} ids={a.systemIds} options={systems} addLabel="Add system" onChange={(ids) => upd(a.id, (t) => { t.systemIds = ids; })} /></Field>

        <Field label="Special categories (Art. 9)"><CommitInput label={`Special categories of ${a.name}`} placeholder="None, or e.g. health data in sick-leave notes" value={a.specialCategories ?? ""} onCommit={(v) => upd(a.id, (t) => { t.specialCategories = v; })} /></Field>
        <Field label="Article 9 condition">
          <Select value={art9Letter(a.art9Condition) ?? (a.art9Condition?.trim() === ART9_NOT_APPLICABLE ? "na" : "__none")} onValueChange={(v) => upd(a.id, (t) => { t.art9Condition = v === "__none" ? "" : v === "na" ? ART9_NOT_APPLICABLE : ART9_CONDITIONS.find((c) => c.id === v)!.label; })}>
            <SelectTrigger className={cn("h-8 text-xs", !processor && art9Missing(a) && "border-warning")} aria-label={`Article 9 condition of ${a.name}`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">Not set</SelectItem>
              <SelectItem value="na">Not applicable (no special categories)</SelectItem>
              {ART9_CONDITIONS.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Transfer safeguard">
          <Select value={a.transferSafeguard ?? "not-set"} onValueChange={(v) => upd(a.id, (t) => { t.transferSafeguard = v as TransferSafeguard; })}>
            <SelectTrigger className={cn("h-8 text-xs", hasTransfer(a) && (a.transferSafeguard ?? "not-set") === "not-set" && "border-warning")} aria-label={`Transfer safeguard of ${a.name}`}><SelectValue /></SelectTrigger>
            <SelectContent>{TRANSFER_SAFEGUARDS.map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
      </div>
    </>
  );
}

const ACTIONS: { id: RetentionRule["action"]; label: string }[] = [
  { id: "delete", label: "Delete" }, { id: "anonymise", label: "Anonymise" }, { id: "archive", label: "Archive, then delete" }, { id: "review", label: "Review case by case" },
];

function RetentionTab() {
  const m = useModel();
  const who = ownerWordsFor(m);
  const { upd, add, remove } = useUpdater("retentionRules");
  const { roleName } = useNames(m);
  const list = retentionRules(m);
  const { q: qUrl } = Route.useSearch();
  const facets = useOwnerStatus(list, (x) => x.ownerRoleId, undefined, Route.useSearch().owner);
  const f = useFilteredList(facets.visible, (x) => [x.recordClass, x.basis, ...who(x.ownerRoleId)], qUrl);
  const systems = m.systems.map((s) => ({ id: s.id, name: s.name }));
  const acts = processingActivities(m).map((a) => ({ id: a.id, name: a.name }));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">How long each class of records is kept, what starts the clock and what happens at the end. Personal data may be kept no longer than needed (GDPR Art. 5(1)(e)); a legal hold stops disposal. Record each disposal run as evidence.</p>
        <Button size="sm" onClick={() => add(newRetentionRule())}><Plus className="h-4 w-4" />Add retention rule</Button>
      </div>
      <ListTools f={f} noun="retention rules" total={list.length} fileName={csvFileName(m, "retention")} csv={REGISTER_CSV.retention!.build(m)} testId="export-retention">
        <FacetSelect label="Owner" testId="filter-owner" value={facets.owner} onChange={facets.setOwner} options={ownerFacetOptions(list.map((x) => x.ownerRoleId), m.roles)} />
      </ListTools>
      {list.length === 0 && <EmptyState title="No retention rules yet" body="Start with accounting records, customer contacts, employee files and analytics extracts." action={<Button onClick={() => add(newRetentionRule())}><Plus className="h-4 w-4" />Add retention rule</Button>} />}
      {f.paged.shown.map((r: RetentionRule) => {
        const late = disposalOverdue(r);
        return (
          <ReadFirstCard key={r.id} testId="retention-row" title={r.recordClass} badge={<Badge variant={r.legalHold ? "secondary" : late ? "destructive" : "secondary"} className="whitespace-nowrap text-xs">{r.legalHold ? "Legal hold" : late ? (r.action === "archive" ? "Archive run not evidenced" : "Disposal not evidenced") : `${r.action === "archive" ? "Archived" : "Disposed"} ${r.lastDisposal.slice(0, 10)}`}</Badge>}
            menu={<OverflowMenu label={`Actions for ${r.recordClass}`} items={[{ label: "Delete retention rule", destructive: true, onClick: () => remove(r.id) }]} />}
            facts={[["Kept for", `${r.months} months`], ["Clock starts at", r.trigger.trim() || "Not set", !r.trigger.trim()], ["At the end", ACTIONS.find((a) => a.id === r.action)?.label ?? r.action], ["Owner", roleName(r.ownerRoleId), !r.ownerRoleId], ["Why this period", r.basis.trim() || "Not written", !r.basis.trim()], [r.action === "archive" ? "Last archive run" : "Last disposal run", r.lastDisposal.slice(0, 10) || "Never", late && !r.legalHold]]}
            gaps={retentionGaps(m, r)} description="Retention rule. Each field saves when you leave it.">
              <Field label="Record class" className="sm:col-span-2"><CommitInput label={`Record class ${r.id}`} value={r.recordClass} onCommit={(v) => upd(r.id, (t) => { t.recordClass = v || t.recordClass; })} /></Field>
              <Field label="Kept for (months)"><CommitInput type="number" min={0} label={`Months kept for ${r.recordClass}`} value={r.months} onCommit={(v) => upd(r.id, (t) => { t.months = Math.max(0, Math.round(Number(v) || 0)); })} /></Field>
              <Field label="Clock starts at"><CommitInput label={`Trigger for ${r.recordClass}`} placeholder="e.g. end of the contract" value={r.trigger} onCommit={(v) => upd(r.id, (t) => { t.trigger = v; })} /></Field>
              <Field label="At the end">
                <Select value={r.action} onValueChange={(v) => upd(r.id, (t) => { t.action = v as RetentionRule["action"]; })}>
                  <SelectTrigger className="h-8 text-xs" aria-label={`End action for ${r.recordClass}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{ACTIONS.map((a) => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Owner"><RoleSelect m={m} value={r.ownerRoleId} allowNone label={`Owner of ${r.recordClass}`} onChange={(v) => upd(r.id, (t) => { t.ownerRoleId = v ?? null; })} /></Field>
              <Field label="Why this period" className="sm:col-span-2"><CommitInput label={`Basis for ${r.recordClass}`} placeholder="e.g. accounting law, limitation period" value={r.basis} onCommit={(v) => upd(r.id, (t) => { t.basis = v; })} /></Field>
              <Field label={r.action === "archive" ? "Last archive run" : "Last disposal run"}>
                <CommitInput label={`Last disposal of ${r.recordClass}`} placeholder="YYYY-MM-DD" className={cn(late && "border-destructive")} value={r.lastDisposal.slice(0, 10)} onCommit={(v) => upd(r.id, (t) => { t.lastDisposal = v; })} />
              </Field>
              <Field label="Legal hold">
                <Select value={r.legalHold ? "yes" : "no"} onValueChange={(v) => upd(r.id, (t) => { t.legalHold = v === "yes"; })}>
                  <SelectTrigger className="h-8 text-xs" aria-label={`Legal hold on ${r.recordClass}`}><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="no">No hold</SelectItem><SelectItem value="yes">On hold: do not dispose</SelectItem></SelectContent>
                </Select>
                <FieldHelp>Only for a lawsuit, an investigation or an audit that is under way, never for the normal period.</FieldHelp>
              </Field>
              <Field label="Systems that hold the records" className="sm:col-span-2"><IdChips label={r.recordClass} ids={r.systemIds} options={systems} addLabel="Add system" onChange={(ids) => upd(r.id, (t) => { t.systemIds = ids; })} /></Field>
              <Field label="Processing records it serves" className="sm:col-span-2"><IdChips label={`${r.recordClass} processing`} ids={r.processingActivityIds} options={acts} addLabel="Link processing record" onChange={(ids) => upd(r.id, (t) => { t.processingActivityIds = ids; })} /></Field>
            </ReadFirstCard>
        );
      })}
      <ListMore f={f} noun="retention rules" />
    </div>
  );
}

const AUDIENCES: { id: ReportAsset["audience"]; label: string }[] = [
  { id: "board", label: "Board" }, { id: "regulator", label: "Regulator" }, { id: "external", label: "External (auditors, investors, customers)" }, { id: "management", label: "Management" }, { id: "operational", label: "Operational" },
];
const STATUSES: { id: ReportAsset["status"]; label: string }[] = [
  { id: "certified", label: "Certified" }, { id: "in-review", label: "In review" }, { id: "not-certified", label: "Not certified" },
];

function ReportsTab() {
  const m = useModel();
  const who = ownerWordsFor(m);
  const { upd, add, remove } = useUpdater("reports");
  const { sysName, roleName } = useNames(m);
  const list = reportAssets(m);
  const { q: qUrl } = Route.useSearch();
  const facets = useOwnerStatus(list, (x) => x.ownerRoleId, (x) => x.status, Route.useSearch().owner);
  const f = useFilteredList(facets.visible, (x) => [x.name, x.audience, x.status.replace(/-/g, " "), ...who(x.ownerRoleId)], qUrl);
  const cdes = m.cdes.map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">Reports and dashboards that decisions rely on. Certifying a report means its owner signs off the definitions, the quality results and the lineage of the critical data behind it, and repeats this before the certificate expires.</p>
        <Button size="sm" onClick={() => add(newReportAsset())}><Plus className="h-4 w-4" />Add report</Button>
      </div>
      <ListTools f={f} noun="reports" total={list.length} fileName={csvFileName(m, "reports")} csv={REGISTER_CSV.reports!.build(m)} testId="export-reports">
        <FacetSelect label="Owner" testId="filter-owner" value={facets.owner} onChange={facets.setOwner} options={ownerFacetOptions(list.map((x) => x.ownerRoleId), m.roles)} />
        <FacetSelect label="Status" testId="filter-status" value={facets.status} onChange={facets.setStatus} options={[{ id: "all", label: "All statuses" }, ...STATUSES.map((x) => ({ id: x.id, label: x.label }))]} />
      </ListTools>
      {list.length === 0 && <EmptyState title="No reports yet" body="Start with what goes to the board, regulators and auditors." action={<Button onClick={() => add(newReportAsset())}><Plus className="h-4 w-4" />Add report</Button>} />}
      {f.paged.shown.map((r: ReportAsset) => {
        const failing = failingCdesOf(m, r);
        const expired = recertificationOverdue(r);
        const exposed = HIGH_STAKES.includes(r.audience) && r.status !== "certified";
        return (
          <ReadFirstCard key={r.id} testId="report-row" title={r.name} badge={<><Badge variant={r.status === "certified" && !expired ? "secondary" : exposed || expired ? "destructive" : "outline"} className="whitespace-nowrap text-xs">{expired ? "Certificate expired" : STATUSES.find((x) => x.id === r.status)!.label}</Badge>{failing.length > 0 && <Badge variant="destructive" className="whitespace-nowrap text-xs">{failing.length} red CDE{failing.length === 1 ? "" : "s"}</Badge>}</>}
            menu={<OverflowMenu label={`Actions for ${r.name}`} items={[{ label: "Delete report", destructive: true, onClick: () => remove(r.id) }]} />}
            facts={[["Audience", AUDIENCES.find((a) => a.id === r.audience)?.label ?? r.audience], ["Owner", roleName(r.ownerRoleId), !r.ownerRoleId], ["Built in", sysName(r.systemId), !r.systemId], ["Recertify by", r.recertifyDue.slice(0, 10) || "Not set", expired], ["Critical data", r.cdeIds.length ? `${r.cdeIds.length} linked: ${r.cdeIds.slice(0, 3).map((id) => m.cdes.find((c) => c.id === id)?.name ?? id).join(", ")}${r.cdeIds.length > 3 ? ` and ${r.cdeIds.length - 3} more` : ""}` : "None linked", !r.cdeIds.length]]}
            gaps={reportGaps(m, r)} description="Report and its certification. Each field saves when you leave it." sub={failing.length > 0 ? <p className="text-xs text-destructive">Below the quality minimum: {failing.map((id) => m.cdes.find((c) => c.id === id)?.name ?? id).join(", ")}.</p> : null}>
              <Field label="Name" className="sm:col-span-2"><CommitInput label={`Name of report ${r.id}`} value={r.name} onCommit={(v) => upd(r.id, (t) => { t.name = v || t.name; })} /></Field>
              <Field label="History" className="sm:col-span-2"><AssetTrend points={reportHistory(m, r.id)} testId="report-trend" /></Field>
              <Field label="Audience">
                <Select value={r.audience} onValueChange={(v) => upd(r.id, (t) => { t.audience = v as ReportAsset["audience"]; })}>
                  <SelectTrigger className="h-8 text-xs" aria-label={`Audience of ${r.name}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{AUDIENCES.map((a) => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Certification">
                <Select value={r.status} onValueChange={(v) => upd(r.id, (t) => {
                  t.status = v as ReportAsset["status"];
                  if (t.status === "certified") { t.certifiedOn = new Date().toISOString().slice(0, 10); t.recertifyDue = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10); }
                })}>
                  <SelectTrigger className="h-8 text-xs" aria-label={`Certification of ${r.name}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUSES.map((a) => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Owner"><RoleSelect m={m} value={r.ownerRoleId} allowNone label={`Owner of ${r.name}`} onChange={(v) => upd(r.id, (t) => { t.ownerRoleId = v ?? null; })} /></Field>
              <Field label="Built in"><SystemSelect m={m} label={`System of ${r.name}`} value={r.systemId} onChange={(v) => upd(r.id, (t) => { t.systemId = v; })} /></Field>
              <Field label="Certified on / recertify by">
                <div className="flex gap-1">
                  <CommitInput label={`Certified on, ${r.name}`} placeholder="YYYY-MM-DD" value={r.certifiedOn.slice(0, 10)} onCommit={(v) => upd(r.id, (t) => { t.certifiedOn = v; })} />
                  <CommitInput label={`Recertify by, ${r.name}`} placeholder="YYYY-MM-DD" className={cn(expired && "border-destructive")} value={r.recertifyDue.slice(0, 10)} onCommit={(v) => upd(r.id, (t) => { t.recertifyDue = v; })} />
                </div>
              </Field>
              <Field label="Critical data it uses" className="sm:col-span-2"><IdChips label={r.name} ids={r.cdeIds} options={cdes} addLabel="Link CDE" onChange={(ids) => upd(r.id, (t) => { t.cdeIds = ids; })} /></Field>
              {failing.length > 0 && <p className="text-xs text-destructive sm:col-span-2">Below the quality minimum: {failing.map((id) => m.cdes.find((c) => c.id === id)?.name ?? id).join(", ")}.</p>}
            </ReadFirstCard>
        );
      })}
      <ListMore f={f} noun="reports" />
    </div>
  );
}

const CONTRACT_STATUS: { id: DataContract["status"]; label: string }[] = [
  { id: "none", label: "No contract" }, { id: "draft", label: "Draft" }, { id: "agreed", label: "Agreed" },
];

function ContractsTab() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const crit = new Set(criticalFlows(m).map((f) => f.id));
  const sys = (id: string) => m.systems.find((s) => s.id === id)?.name ?? id;
  const { roleName } = useNames(m);
  const rules = m.dqRules.filter((r) => r.kind !== "technical").map((r) => ({ id: r.id, name: r.name }));
  const updContract = (flowId: string, fn: (c: DataContract) => void) => edit((x) => {
    const f = x.flows.find((y) => y.id === flowId);
    if (!f) return;
    f.contract ??= emptyContract();
    fn(f.contract);
  });
  const { q: qUrl } = Route.useSearch();
  const sortedFlows = [...m.flows].sort((a, b) => Number(crit.has(b.id)) - Number(crit.has(a.id)));
  const [owner, setOwner] = useState("all");
  const [status, setStatus] = useState("all");
  const ownersOf = (x: (typeof sortedFlows)[number]) => [x.contract?.producerRoleId, x.contract?.consumerRoleId];
  const visible = sortedFlows.filter((x) => {
    const ids = ownersOf(x);
    const own = owner === "all" || (owner === "none" ? ids.every((id) => !id) : ids.includes(owner));
    const st = status === "all" || (x.contract?.status ?? "none") === status;
    return own && st;
  });
  const f = useFilteredList(visible, (x) => [sys(x.from), sys(x.to), x.mode], qUrl);
  if (!m.flows.length) return <EmptyState title="No data flows yet" body="Document the hops between systems in the catalogue's lineage view first; each hop can then carry a data contract." action={<Button asChild><Link to="/catalog" search={{ tab: "lineage" }}>Open the lineage view</Link></Button>} />;
  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-xs text-muted-foreground">A data contract is what the sending side promises the receiving side: the layout, how fresh the data is, which quality rules it passes, and how a change is announced. Flows that carry critical data come first. Lineage coverage of each CDE is worked out from these hops: reaching from a source to a report, and how many hops have a reconciliation control.</p>
      <ListTools f={f} noun="data flows" total={sortedFlows.length} fileName={csvFileName(m, "data-flows")} csv={exportContractsCsv(m)} testId="export-data-flows">
        <FacetSelect label="Owner" testId="filter-owner" value={owner} onChange={setOwner} options={ownerFacetOptions(sortedFlows.flatMap(ownersOf), m.roles)} />
        <FacetSelect label="Status" testId="filter-status" value={status} onChange={setStatus} options={[{ id: "all", label: "All statuses" }, ...CONTRACT_STATUS]} />
      </ListTools>
      {f.paged.shown.map((f) => {
        const c = f.contract;
        const gaps = contractGaps(c);
        const name = `${sys(f.from)} → ${sys(f.to)}`;
        const on = !!c && c.status !== "none";
        const carries = f.cdeIds.map((id) => { const cde = m.cdes.find((x) => x.id === id); const l = flowLineage(m, id); return cde ? `${cde.name}${l ? ` (lineage ${l.coverage}%)` : ""}` : id; }).join(", ") || "no CDEs";
        const ruleNames = (c?.ruleIds ?? []).map((id) => rules.find((r) => r.id === id)?.name ?? id);
        return (
          <ReadFirstCard key={f.id} testId="contract-row" title={name}
            badge={<span className="flex flex-wrap gap-1">
              {crit.has(f.id) && <Badge variant="outline" className="whitespace-nowrap text-xs">Critical data</Badge>}
              <Badge variant={c?.status === "agreed" ? (gaps.length ? "destructive" : "secondary") : crit.has(f.id) ? "destructive" : "outline"} className="whitespace-nowrap text-xs">{c?.status === "agreed" ? (gaps.length ? "Agreed, incomplete" : "Agreed") : c?.status === "draft" ? "Draft" : "No contract"}</Badge>
            </span>}
            sub={<div className="space-y-0.5 text-xs text-muted-foreground">
              <p>{f.mode}{f.controlled ? ", reconciled" : ", no reconciliation"} · Carries: {carries}</p>
              {on && <p data-testid="contract-terms"><span className="text-foreground">Layout:</span> {c.schema.trim() || <span className="text-warning-foreground">not described</span>} · <span className="text-foreground">Change notice:</span> {c.changeNotice.trim() || <span className="text-warning-foreground">not agreed</span>}</p>}
            </div>}
            facts={on ? [
              ["Producer owner", roleName(c.producerRoleId), !c.producerRoleId],
              ["Consumer owner", roleName(c.consumerRoleId), !c.consumerRoleId],
              ["Fresh within", c.freshnessHours == null ? "Not set" : `${c.freshnessHours} h`, c.freshnessHours == null],
              ["Version", c.version || "Not set", !c.version],
              ["Quality rules on delivery", ruleNames.length ? ruleNames.join(", ") : "None", !ruleNames.length],
            ] : []}
            gaps={flowContractGaps(c, crit.has(f.id))}
            description="Data contract for this hop. Each field saves when you leave it.">
            <Field label="Contract">
              <Select value={c?.status ?? "none"} onValueChange={(v) => updContract(f.id, (t) => { t.status = v as DataContract["status"]; })}>
                <SelectTrigger className="h-8 text-xs" aria-label={`Contract status ${name}`}><SelectValue /></SelectTrigger>
                <SelectContent>{CONTRACT_STATUS.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            {c && c.status !== "none" && (
              <>
                <Field label="Producer owner"><RoleSelect m={m} value={c.producerRoleId} allowNone label={`Producer owner ${name}`} onChange={(v) => updContract(f.id, (t) => { t.producerRoleId = v ?? null; })} /></Field>
                <Field label="Consumer owner"><RoleSelect m={m} value={c.consumerRoleId} allowNone label={`Consumer owner ${name}`} onChange={(v) => updContract(f.id, (t) => { t.consumerRoleId = v ?? null; })} /></Field>
                <Field label="Fresh within (hours)"><CommitInput type="number" min={0} label={`Freshness ${name}`} value={c.freshnessHours ?? ""} onCommit={(v) => updContract(f.id, (t) => { t.freshnessHours = v === "" ? null : Math.max(0, Number(v) || 0); })} /></Field>
                <Field label="Layout / schema" className="sm:col-span-2"><CommitInput label={`Schema ${name}`} placeholder="Where the layout is described" value={c.schema} onCommit={(v) => updContract(f.id, (t) => { t.schema = v; })} /></Field>
                <Field label="Change notice" className="sm:col-span-2"><CommitInput label={`Change notice ${name}`} placeholder="e.g. 30 days' notice to the consumer owner" value={c.changeNotice} onCommit={(v) => updContract(f.id, (t) => { t.changeNotice = v; })} /></Field>
                <Field label="Quality rules checked on delivery" className="sm:col-span-2"><IdChips label={`rules ${name}`} ids={c.ruleIds} options={rules} addLabel="Add rule" onChange={(ids) => updContract(f.id, (t) => { t.ruleIds = ids; })} /></Field>
                <Field label="Version"><CommitInput label={`Version ${name}`} value={c.version} onCommit={(v) => updContract(f.id, (t) => { t.version = v; })} /></Field>
              </>
            )}
          </ReadFirstCard>
        );
      })}
      <ListMore f={f} noun="data flows" />
    </div>
  );
}

const STATUS_LABEL: Record<DocumentRecord["status"], string> = { draft: "Draft", "in-review": "In review", approved: "Approved", retired: "Retired" };

function DocumentsTab() {
  const m = useModel();
  const who = ownerWordsFor(m);
  const { upd, add, remove } = useUpdater("documents");
  const { roleName } = useNames(m);
  const list = documents(m);
  const { q: qUrl } = Route.useSearch();
  const facets = useOwnerStatus(list, (x) => x.ownerRoleId, (x) => x.status, Route.useSearch().owner);
  const f = useFilteredList(facets.visible, (x) => [x.title, x.kind, x.status.replace(/-/g, " "), ...who(x.ownerRoleId)], qUrl);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">Policies, standards, procedures, guidelines and kept records, each with an owner, a different approver (four eyes), the approved version and the next review. Approving a document writes it to the change log.</p>
        <Button size="sm" onClick={() => add(newDocument())}><Plus className="h-4 w-4" />Add document</Button>
      </div>
      <ListTools f={f} noun="documents" total={list.length} fileName={csvFileName(m, "documents")} csv={REGISTER_CSV.documents!.build(m)} testId="export-documents">
        <FacetSelect label="Owner" testId="filter-owner" value={facets.owner} onChange={facets.setOwner} options={ownerFacetOptions(list.map((x) => x.ownerRoleId), m.roles)} />
        <FacetSelect label="Status" testId="filter-status" value={facets.status} onChange={facets.setStatus} options={[{ id: "all", label: "All statuses" }, ...DOCUMENT_STATUSES.map((id) => ({ id, label: STATUS_LABEL[id] }))]} />
      </ListTools>
      {list.length === 0 && <EmptyState title="No documents yet" body="Start with the data governance policy, the data quality standard and the issue procedure." action={<Button onClick={() => add(newDocument())}><Plus className="h-4 w-4" />Add document</Button>} />}
      {f.paged.shown.map((d) => {
        const late = documentReviewOverdue(d);
        const selfApproved = !!d.ownerRoleId && d.ownerRoleId === d.approverRoleId;
        return (
          <ReadFirstCard key={d.id} testId="document-row" title={d.title} badge={<Badge variant={late ? "destructive" : d.status === "approved" ? "secondary" : "outline"} className="whitespace-nowrap text-xs">{late ? "Review overdue" : `${STATUS_LABEL[d.status]} · v${d.version}`}</Badge>}
            menu={<OverflowMenu label={`Actions for ${d.title}`} items={[{ label: "Delete document", destructive: true, onClick: () => remove(d.id) }]} />}
            facts={[["Type", d.kind.charAt(0).toUpperCase() + d.kind.slice(1)], ["Owner", roleName(d.ownerRoleId), !d.ownerRoleId], ["Approver", roleName(d.approverRoleId), !d.approverRoleId || selfApproved], ["Approved on", d.approvedOn.slice(0, 10) || "Not yet"], ["Next review", d.reviewDue.slice(0, 10) || "Not set", late], ["Where it lives", d.location.trim() || "Not recorded", !d.location.trim()]]}
            gaps={documentGaps(m, d)} description="Document. Each field saves when you leave it.">
              <Field label="Title" className="sm:col-span-2"><CommitInput label={`Title of ${d.id}`} value={d.title} onCommit={(v) => upd(d.id, (t) => { t.title = v || t.title; })} /></Field>
              <Field label="Type">
                <Select value={d.kind} onValueChange={(v) => upd(d.id, (t) => { t.kind = v as DocumentRecord["kind"]; })}>
                  <SelectTrigger className="h-8 text-xs capitalize" aria-label={`Type of ${d.title}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{DOCUMENT_KINDS.map((k) => <SelectItem key={k} value={k} className="capitalize">{k}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Status">
                <Select value={d.status} onValueChange={(v) => upd(d.id, (t) => {
                  t.status = v as DocumentRecord["status"];
                  if (t.status === "approved") {
                    const today = new Date().toISOString().slice(0, 10);
                    t.approvedOn = today;
                    if (!t.reviewDue || Date.parse(t.reviewDue) < Date.now()) t.reviewDue = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
                  }
                })}>
                  <SelectTrigger className="h-8 text-xs" aria-label={`Status of ${d.title}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{DOCUMENT_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Version"><CommitInput label={`Version of ${d.title}`} value={d.version} onCommit={(v) => upd(d.id, (t) => { t.version = v; })} /></Field>
              <Field label="Next review"><CommitInput label={`Next review of ${d.title}`} placeholder="YYYY-MM-DD" className={cn(late && "border-destructive")} value={d.reviewDue.slice(0, 10)} onCommit={(v) => upd(d.id, (t) => { t.reviewDue = v; })} /></Field>
              <Field label="Owner"><RoleSelect m={m} value={d.ownerRoleId} allowNone label={`Owner of ${d.title}`} onChange={(v) => upd(d.id, (t) => { t.ownerRoleId = v ?? null; })} /></Field>
              <Field label="Approver"><RoleSelect m={m} value={d.approverRoleId} allowNone label={`Approver of ${d.title}`} onChange={(v) => upd(d.id, (t) => { t.approverRoleId = v ?? null; })} />
                {selfApproved && <p className="mt-1 text-xs text-warning-foreground">Owner and approver are the same role: pick a second pair of eyes.</p>}
              </Field>
              <Field label="Approved on"><CommitInput label={`Approval date of ${d.title}`} placeholder="YYYY-MM-DD" value={d.approvedOn.slice(0, 10)} onCommit={(v) => upd(d.id, (t) => { t.approvedOn = v; })} /></Field>
              <Field label="Where it lives"><CommitInput label={`Location of ${d.title}`} placeholder="Address or path" value={d.location} onCommit={(v) => upd(d.id, (t) => { t.location = v; })} /></Field>
              <Field label="What it covers" className="sm:col-span-2"><CommitInput label={`Summary of ${d.title}`} value={d.summary} onCommit={(v) => upd(d.id, (t) => { t.summary = v; })} /></Field>
              <DocumentHistory m={m} d={d} />
            </ReadFirstCard>
        );
      })}
      <ListMore f={f} noun="documents" />
    </div>
  );
}

const KIND_LABEL: Record<AuditEntry["kind"], string> = { change: "Change", approval: "Approval", "period-close": "Period close" };

function ChangeLogTab() {
  const m = useModel();
  const last = lastPeriod(m);
  const fallback = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [since, setSince] = useState((last?.at ?? fallback).slice(0, 10));
  const [kind, setKind] = useState<"all" | AuditEntry["kind"]>("all");
  const all = changesSince(m, since);
  const rows = kind === "all" ? all : all.filter((e) => e.kind === kind);
  const sum = summarizeChanges(all);
  const days = new Map<string, AuditEntry[]>();
  // Group by the reader's local day, show local times.
  const localDay = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  for (const e of rows) { const d = localDay(e.at); days.set(d, [...(days.get(d) ?? []), e]); }
  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-xs text-muted-foreground">Every edit is written here automatically: what was added, changed, removed or approved, and when. Pick a date to see what changed since then. The log keeps the newest 400 lines; a period close keeps its own snapshot.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs">
          <span className="block font-medium">What changed since</span>
          <input type="date" value={since} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setSince(e.target.value || fallback)} className="h-8 rounded-md border bg-background px-2 text-sm" aria-label="Show changes since" />
        </label>
        {last && <Button size="sm" variant="outline" onClick={() => setSince(last.at.slice(0, 10))}>Since {last.label}</Button>}
        <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
          <SelectTrigger className="h-8 w-40 text-xs" aria-label="Filter by type"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All entries</SelectItem><SelectItem value="change">Changes</SelectItem><SelectItem value="approval">Approvals</SelectItem><SelectItem value="period-close">Period closes</SelectItem></SelectContent>
        </Select>
        <Button size="sm" variant="outline" disabled={!rows.length} onClick={() => download(`change-log-since-${since}.csv`, changeLogCsv(rows), "text/csv;charset=utf-8")}><Download className="h-4 w-4" />Download CSV</Button>
      </div>
      <Card>
        <CardContent className="flex flex-wrap gap-x-6 gap-y-1 py-3 text-sm" data-testid="change-summary">
          <span><span className="font-semibold">{sum.total}</span> entries</span>
          <span><span className="font-semibold">{sum.added}</span> added</span>
          <span><span className="font-semibold">{sum.changed}</span> changed</span>
          <span><span className="font-semibold">{sum.removed}</span> removed</span>
          <span><span className="font-semibold">{sum.approvals}</span> approvals</span>
          {sum.areas.length > 0 && <span className="text-muted-foreground">Most active: {sum.areas.slice(0, 3).map(([a, n]) => `${a} (${n})`).join(", ")}</span>}
        </CardContent>
      </Card>
      {rows.length === 0 && <EmptyState title="Nothing changed in this window" body="Pick an earlier date, or make a change: it appears here straight away." />}
      {[...days.entries()].map(([d, es]) => (
        <div key={d}>
          <h3 className="mb-1 text-xs font-semibold text-muted-foreground">{d}</h3>
          <ul className="divide-y rounded-md border text-sm">
            {es.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline gap-x-2 px-3 py-1.5">
                <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">{new Date(e.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                <Badge variant={e.kind === "approval" ? "secondary" : "outline"} className="text-xs">{KIND_LABEL[e.kind]}</Badge>
                <span className="text-muted-foreground">{e.area}:</span>
                <span className="font-medium">{e.label}</span>
                <span className="text-muted-foreground">{e.action}</span>
                {e.detail && <span className="text-xs text-muted-foreground">({e.detail})</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Version history of one document, read from the change log. */
function DocumentHistory({ m, d }: { m: ModelState; d: DocumentRecord }) {
  const h = documentHistory(m, d);
  return (
    <details className="text-xs sm:col-span-2 lg:col-span-4" data-testid="doc-history">
      <summary className="flex cursor-pointer items-center gap-1 text-muted-foreground"><History className="h-3.5 w-3.5" />Version history ({h.length})</summary>
      {h.length === 0 ? <p className="mt-1 text-muted-foreground">No change recorded yet. Changes made from now on appear here.</p> : (
        <ol className="mt-1 space-y-0.5 border-l pl-3">
          {h.map((e) => <li key={e.id}><span className="font-mono text-muted-foreground">{e.at.slice(0, 10)}</span> · <span className="font-medium">{e.action}</span>{e.detail ? ` — ${e.detail}` : ""}</li>)}
        </ol>
      )}
    </details>
  );
}

type RegisterTab = (typeof TABS)[number];

/** The registers in three groups: the data you share, privacy and records, and the proof you can show (policy exceptions sit with the proof). */
function registerGroups(m: ModelState): { label: string; tabs: { id: RegisterTab; name: string; n?: number; of?: number }[] }[] {
  return [
    { label: "Shared data", tabs: [
      { id: "master", name: "Master data", n: masterEntities(m).length },
      { id: "reference", name: "Code lists", n: codeLists(m).length },
      { id: "contracts", name: "Data contracts", n: (m.flows ?? []).filter((f) => f.contract && f.contract.status !== "none").length, of: (m.flows ?? []).length },
    ] },
    { label: "Privacy and records", tabs: [
      { id: "processing", name: "Processing records", n: processingActivities(m).length },
      { id: "retention", name: "Retention", n: retentionRules(m).length },
      { id: "documents", name: "Documents", n: documents(m).length },
    ] },
    { label: "Proof", tabs: [
      { id: "reports", name: "Certified reports", n: reportAssets(m).length },
      { id: "exceptions", name: "Policy exceptions", n: policyExceptions(m).length },
      { id: "traceability", name: "Traceability", n: traceChains(m).length },
      { id: "changes", name: "Change log" },
    ] },
  ];
}

function RegisterNav({ m, current, onPick }: { m: ModelState; current: string; onPick: (v: RegisterTab) => void }) {
  const groups = registerGroups(m);
  const gaps = registerGapCounts(m) as Partial<Record<RegisterTab, number>>;
  const label = (t: { name: string; n?: number; of?: number }) => (t.n === undefined ? t.name : t.of !== undefined && t.of !== t.n ? `${t.name} (${t.n}/${t.of})` : `${t.name} (${t.n})`);
  const phoneLabel = (t: { id: RegisterTab; name: string; n?: number; of?: number }) => `${label(t)}${gaps[t.id] ? ` · ${gaps[t.id]} to complete` : ""}`;
  const gapBadge = (t: { id: RegisterTab }) => (gaps[t.id] ? <span data-testid="register-gap-count" title={`${gaps[t.id]} to complete`} aria-label={`${gaps[t.id]} to complete`} className="inline-flex h-5 items-center rounded-full bg-destructive/10 px-1.5 font-mono text-xs font-semibold leading-none text-destructive">{gaps[t.id]}</span> : null);
  const total = Object.values(gaps).reduce((a, b) => a + (b ?? 0), 0);
  const registersWithGaps = Object.values(gaps).filter((x) => x).length;
  return (
    <>
      <div className="sm:hidden">
        <Select value={current} onValueChange={(v) => onPick(v as RegisterTab)}>
          <SelectTrigger className="h-10 w-full" aria-label="Choose a register"><SelectValue /></SelectTrigger>
          <SelectContent>
            {groups.map((g) => (
              <SelectGroup key={g.label}>
                <SelectLabel className="text-xs uppercase tracking-wide text-muted-foreground">{g.label}</SelectLabel>
                {g.tabs.map((t) => <SelectItem key={t.id} value={t.id}>{phoneLabel(t)}</SelectItem>)}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
      <TabsList className="hidden h-auto flex-wrap sm:flex sm:w-full sm:flex-col sm:items-stretch sm:gap-0 sm:border-b-0" data-testid="register-groups">
        {groups.map((g) => (
          <div key={g.label} role="presentation" className="flex items-center gap-2 border-b py-0.5">
            <span className="w-44 shrink-0 px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground" aria-hidden>{g.label}</span>
            <div role="presentation" className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
              {g.tabs.map((t) => <TabsTrigger key={t.id} value={t.id} className="gap-1 data-[state=active]:border-b-[3px] data-[state=active]:bg-primary/10">{label(t)}{gapBadge(t)}</TabsTrigger>)}
            </div>
          </div>
        ))}
      </TabsList>
      <p data-testid="register-gap-summary" className="mt-1 text-xs text-muted-foreground">
        {total ? <><span className="font-mono font-semibold text-destructive">{total}</span> {total === 1 ? "entry has" : "entries have"} something to complete, across {registersWithGaps} register{registersWithGaps === 1 ? "" : "s"}.<span className="hidden sm:inline"> The red number on each register is its count.</span></> : "Every register entry is complete."}
      </p>
    </>
  );
}
