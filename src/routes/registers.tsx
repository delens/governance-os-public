import { createFileRoute } from "@tanstack/react-router";
import { Plus, X } from "lucide-react";
import type { ReactNode } from "react";
import { CommitInput, OverflowMenu, PageHeader, RoleSelect } from "@/components/gov/ui";
import { EmptyState } from "@/components/gov/help";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { tabSearch } from "@/lib/gov-utils";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { DOMAINS, LAWFUL_BASES } from "@/domain/types";
import type { CodeList, Domain, LawfulBasis, MasterEntity, ModelState, ProcessingActivity } from "@/domain/types";
import {
  codeListOverdue, codeLists, duplicatesOverTolerance, masterEntities, newCodeList, newMasterEntity, newProcessingActivity, personalDataSystemsWithoutRecord, processingActivities,
} from "@/domain/engine/registers";

export const Route = createFileRoute("/registers")({
  validateSearch: tabSearch,
  head: () => ({ meta: [
    { title: "Master & reference data · Governance OS" },
    { name: "description", content: "Master data entities, reference code lists and GDPR Article 30 processing records, each with an owner and the systems that carry it." },
    { property: "og:title", content: "Master & reference data · Governance OS" },
    { property: "og:description", content: "Master data entities, reference code lists and GDPR Article 30 processing records, each with an owner and the systems that carry it." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Registers,
});

const TABS = ["master", "reference", "processing"] as const;
const NONE = "__none";

function Registers() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const m = useModel();
  const current = TABS.includes(tab as (typeof TABS)[number]) ? tab! : "master";
  return (
    <div className="space-y-4">
      <PageHeader title="Master & reference data" desc="Registers for master data entities, reference code lists and records of processing." />
      <Tabs value={current} onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}>
        <TabsList>
          <TabsTrigger value="master">Master data ({masterEntities(m).length})</TabsTrigger>
          <TabsTrigger value="reference">Code lists ({codeLists(m).length})</TabsTrigger>
          <TabsTrigger value="processing">Processing records ({processingActivities(m).length})</TabsTrigger>
        </TabsList>
        <TabsContent value="master"><MasterTab /></TabsContent>
        <TabsContent value="reference"><ReferenceTab /></TabsContent>
        <TabsContent value="processing"><ProcessingTab /></TabsContent>
      </Tabs>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <div className={cn("space-y-1 text-xs", className)}><div className="font-medium text-muted-foreground">{label}</div>{children}</div>;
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
          <Badge key={id} variant="outline" className="gap-1 pr-1 text-[11px] font-normal">{name(id)}
            <button type="button" className="rounded p-0.5 hover:bg-muted" aria-label={`Remove ${name(id)} from ${label}`} onClick={() => onChange(ids.filter((x) => x !== id))}><X className="h-3 w-3" /></button>
          </Badge>
        ))}
        {!ids.length && <span className="text-[11px] text-muted-foreground">None yet</span>}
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

function useUpdater<K extends "masterEntities" | "codeLists" | "processingActivities">(key: K) {
  const edit = useGov((s) => s.edit);
  type T = NonNullable<ModelState[K]>[number];
  return {
    upd: (id: string, fn: (x: T) => void) => edit((m) => { const list = (m[key] ?? []) as T[]; const t = list.find((x) => x.id === id); if (t) fn(t); }),
    add: (x: T) => edit((m) => { m[key] = [...((m[key] ?? []) as T[]), x] as ModelState[K]; }),
    remove: (id: string) => edit((m) => { m[key] = ((m[key] ?? []) as T[]).filter((x) => x.id !== id) as ModelState[K]; }),
  };
}

function MasterTab() {
  const m = useModel();
  const { upd, add, remove } = useUpdater("masterEntities");
  const list = masterEntities(m);
  const cdes = m.cdes.map((c) => ({ id: c.id, name: c.name }));
  const systems = m.systems.map((s) => ({ id: s.id, name: s.name }));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">One golden version of each shared business object: where it is mastered, who owns it, how duplicates are found and which value wins. ISO 8000-110 covers how master data is exchanged with its meaning intact.</p>
        <Button size="sm" onClick={() => add(newMasterEntity())}><Plus className="h-4 w-4" />Add master entity</Button>
      </div>
      {list.length === 0 && <EmptyState title="No master data entities yet" body="Start with the objects every system shares: customer, supplier, material or product, plant and legal entity." action={<Button onClick={() => add(newMasterEntity())}><Plus className="h-4 w-4" />Add master entity</Button>} />}
      {list.map((e: MasterEntity) => {
        const over = duplicatesOverTolerance(e);
        return (
          <Card key={e.id}>
            <CardHeader className="flex flex-row items-center gap-2 space-y-0 pb-2">
              <CommitInput label={`Name of master entity ${e.id}`} className="h-8 max-w-xs text-sm font-medium" value={e.name} onCommit={(v) => upd(e.id, (t) => { t.name = v || t.name; })} />
              <Select value={e.domain} onValueChange={(v) => upd(e.id, (t) => { t.domain = v as Domain; })}>
                <SelectTrigger className="h-8 w-36 text-xs" aria-label={`Domain of ${e.name}`}><SelectValue /></SelectTrigger>
                <SelectContent>{DOMAINS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
              </Select>
              <Badge variant={over ? "destructive" : "secondary"} className="ml-auto whitespace-nowrap text-[11px]">{e.duplicatePct}% duplicates · tolerance {e.duplicateTolerancePct}%</Badge>
              <OverflowMenu label={`Actions for ${e.name}`} items={[{ label: "Delete master entity", destructive: true, onClick: () => remove(e.id) }]} />
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              <Field label="Critical data it carries"><IdChips label={e.name} ids={e.cdeIds} options={cdes} addLabel="Link CDE" onChange={(ids) => upd(e.id, (t) => { t.cdeIds = ids; })} /></Field>
              <Field label="Systems that use it"><IdChips label={`${e.name} consumers`} ids={e.consumerSystemIds} options={systems} addLabel="Add system" onChange={(ids) => upd(e.id, (t) => { t.consumerSystemIds = ids; })} /></Field>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function ReferenceTab() {
  const m = useModel();
  const { upd, add, remove } = useUpdater("codeLists");
  const list = codeLists(m);
  const cdes = m.cdes.map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">Lists of allowed values used across systems. Follow an external standard where one exists (ISO 4217 currencies, ISO 3166 countries, UN/ECE Recommendation 20 units of measure) and give every list an owner, a change process and a review date.</p>
        <Button size="sm" onClick={() => add(newCodeList())}><Plus className="h-4 w-4" />Add code list</Button>
      </div>
      {list.length === 0 && <EmptyState title="No code lists yet" body="Start with currencies, countries, units of measure and your own reason codes." action={<Button onClick={() => add(newCodeList())}><Plus className="h-4 w-4" />Add code list</Button>} />}
      {list.map((c: CodeList) => {
        const late = codeListOverdue(c);
        return (
          <Card key={c.id}>
            <CardHeader className="flex flex-row items-center gap-2 space-y-0 pb-2">
              <CommitInput label={`Name of code list ${c.id}`} className="h-8 max-w-xs text-sm font-medium" value={c.name} onCommit={(v) => upd(c.id, (t) => { t.name = v || t.name; })} />
              <Badge variant={late ? "destructive" : "secondary"} className="ml-auto whitespace-nowrap text-[11px]">{late ? "Review overdue" : `Review due ${c.reviewDue.slice(0, 10)}`}</Badge>
              <OverflowMenu label={`Actions for ${c.name}`} items={[{ label: "Delete code list", destructive: true, onClick: () => remove(c.id) }]} />
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

const DPIA: { id: ProcessingActivity["dpia"]; label: string }[] = [
  { id: "not-assessed", label: "Not assessed" }, { id: "not-needed", label: "Not needed" }, { id: "needed", label: "Needed, not done" }, { id: "done", label: "Done" },
];

function ProcessingTab() {
  const m = useModel();
  const { upd, add, remove } = useUpdater("processingActivities");
  const list = processingActivities(m);
  const systems = m.systems.map((s) => ({ id: s.id, name: s.name }));
  const uncovered = personalDataSystemsWithoutRecord(m);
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
      {list.length === 0 && <EmptyState title="No processing records yet" body="Start with customer accounts, order fulfilment and employee administration, then link the systems that carry each one." action={<Button onClick={() => add(newProcessingActivity())}><Plus className="h-4 w-4" />Add processing record</Button>} />}
      {list.map((a: ProcessingActivity) => (
        <Card key={a.id}>
          <CardHeader className="flex flex-row items-center gap-2 space-y-0 pb-2">
            <CommitInput label={`Name of processing record ${a.id}`} className="h-8 max-w-sm text-sm font-medium" value={a.name} onCommit={(v) => upd(a.id, (t) => { t.name = v || t.name; })} />
            <CardTitle className="sr-only">{a.name}</CardTitle>
            <OverflowMenu label={`Actions for ${a.name}`} items={[{ label: "Delete processing record", destructive: true, onClick: () => remove(a.id) }]} />
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Purpose" className="sm:col-span-2"><CommitInput label={`Purpose of ${a.name}`} className={cn(!a.purpose.trim() && "border-warning")} value={a.purpose} onCommit={(v) => upd(a.id, (t) => { t.purpose = v; })} /></Field>
            <Field label="Lawful basis">
              <Select value={a.lawfulBasis} onValueChange={(v) => upd(a.id, (t) => { t.lawfulBasis = v as LawfulBasis; })}>
                <SelectTrigger className={cn("h-8 text-xs", a.lawfulBasis === "not-set" && "border-warning")} aria-label={`Lawful basis of ${a.name}`}><SelectValue /></SelectTrigger>
                <SelectContent>{LAWFUL_BASES.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Owner"><RoleSelect m={m} value={a.ownerRoleId} allowNone label={`Owner of ${a.name}`} onChange={(v) => upd(a.id, (t) => { t.ownerRoleId = v ?? null; })} /></Field>
            <Field label="People concerned"><CommitInput label={`Data subjects of ${a.name}`} placeholder="e.g. customers' contact persons" value={a.dataSubjects} onCommit={(v) => upd(a.id, (t) => { t.dataSubjects = v; })} /></Field>
            <Field label="Personal data"><CommitInput label={`Data categories of ${a.name}`} placeholder="e.g. name, work email, phone" value={a.dataCategories} onCommit={(v) => upd(a.id, (t) => { t.dataCategories = v; })} /></Field>
            <Field label="Recipients"><CommitInput label={`Recipients of ${a.name}`} placeholder="e.g. carriers, payroll provider" value={a.recipients} onCommit={(v) => upd(a.id, (t) => { t.recipients = v; })} /></Field>
            <Field label="Transfers outside the EEA"><CommitInput label={`Transfers of ${a.name}`} placeholder="None, or country and safeguard" value={a.transfers} onCommit={(v) => upd(a.id, (t) => { t.transfers = v; })} /></Field>
            <Field label="Kept for"><CommitInput label={`Retention of ${a.name}`} className={cn(!a.retention.trim() && "border-warning")} placeholder="e.g. contract + 6 years" value={a.retention} onCommit={(v) => upd(a.id, (t) => { t.retention = v; })} /></Field>
            <Field label="Security measures"><CommitInput label={`Security measures of ${a.name}`} className={cn(!a.security.trim() && "border-warning")} placeholder="e.g. role-based access, encryption at rest" value={a.security} onCommit={(v) => upd(a.id, (t) => { t.security = v; })} /></Field>
            <Field label="DPIA">
              <Select value={a.dpia} onValueChange={(v) => upd(a.id, (t) => { t.dpia = v as ProcessingActivity["dpia"]; })}>
                <SelectTrigger className={cn("h-8 text-xs", a.dpia === "needed" && "border-destructive")} aria-label={`DPIA status of ${a.name}`}><SelectValue /></SelectTrigger>
                <SelectContent>{DPIA.map((d) => <SelectItem key={d.id} value={d.id}>{d.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Systems that carry it"><IdChips label={a.name} ids={a.systemIds} options={systems} addLabel="Add system" onChange={(ids) => upd(a.id, (t) => { t.systemIds = ids; })} /></Field>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
