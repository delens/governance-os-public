import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { CommitInput, OverflowMenu, RoleSelect } from "@/components/gov/ui";
import { EmptyState, FieldHelp } from "@/components/gov/help";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import type { PolicyException } from "@/domain/types";
import { EXCEPTION_CHECK_TEXT, exceptionChecks, newPolicyException, policyExceptions } from "@/domain/engine/registers";
import { exceptionGaps } from "@/domain/engine/register-gaps";
import { REGISTER_CSV, csvFileName } from "@/domain/engine/sheet-export";
import { useFilteredList } from "@/lib/filtered-list";
import { useOwnerStatus, ownerFacetOptions } from "@/lib/list-facets";
import { FacetSelect, ListMore, ListTools } from "@/components/gov/ListControls";
import { Field, ReadFirstCard } from "@/components/gov/ReadFirst";

const STATUS: { id: PolicyException["status"]; label: string }[] = [
  { id: "requested", label: "Requested" }, { id: "approved", label: "Approved" }, { id: "rejected", label: "Rejected" }, { id: "closed", label: "Closed" },
];
const RISK: { id: PolicyException["residualRisk"]; label: string }[] = [
  { id: "low", label: "Low" }, { id: "medium", label: "Medium" }, { id: "high", label: "High" },
];

/** Policy exceptions: who asked, why, until when, the risk left and who approved; with the checks a reviewer would run. */
export function ExceptionsRegister({ q, owner }: { q?: string | undefined; owner?: string | undefined }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const list = policyExceptions(m);
  const upd = (id: string, fn: (x: PolicyException) => void) => edit((x) => { const t = (x.policyExceptions ?? []).find((e) => e.id === id); if (t) fn(t); });
  const add = () => edit((x) => { x.policyExceptions = [...(x.policyExceptions ?? []), newPolicyException(x)]; });
  const remove = (id: string) => edit((x) => { x.policyExceptions = (x.policyExceptions ?? []).filter((e) => e.id !== id); });
  const roleName = (id: string | null) => (id ? m.roles.find((r) => r.id === id)?.name ?? id : "None");
  const proc = (id: string | null) => (id ? m.processes.find((p) => p.id === id) : undefined);
  const facets = useOwnerStatus(list, (x) => x.approverRoleId, (x) => x.status, owner);
  const f = useFilteredList(facets.visible, (x) => [x.title, x.policy, x.reason, roleName(x.requesterRoleId), roleName(x.approverRoleId), x.status], q);
  const flagged = list.map((e) => ({ e, checks: exceptionChecks(e) })).filter((x) => x.checks.length > 0);
  const expired = flagged.filter((x) => x.checks.includes("expired")).length;
  const waiting = flagged.filter((x) => x.checks.includes("awaiting-approval")).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">Every agreed deviation from a data policy, with who asked, why, the risk that remains, who approved it and when it ends. An exception that is past its end date, or still waiting for a decision, is listed under the checks.</p>
        <Button size="sm" onClick={add}><Plus className="h-4 w-4" />Add exception</Button>
      </div>
      {list.length > 0 && (
        <div className={cn("rounded-md border p-3 text-xs", flagged.length ? "border-warning/50 bg-warning/10" : "border-success/40 bg-success/5")} data-testid="exception-checks">
          {flagged.length === 0 ? <p>Every open exception is approved, named and inside its dates.</p> : (
            <>
              <p className="font-medium">{expired} past the end date · {waiting} waiting for a decision · {flagged.length} to look at in total</p>
              <ul className="mt-1 space-y-0.5">
                {flagged.slice(0, 6).map(({ e, checks }) => <li key={e.id}><span className="font-medium">{e.title}</span>: {EXCEPTION_CHECK_TEXT[checks[0]!]}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
      <ListTools f={f} noun="exceptions" total={list.length} fileName={csvFileName(m, "policy-exceptions")} csv={REGISTER_CSV.exceptions.build(m)} testId="export-exceptions">
        <FacetSelect label="Approver" testId="filter-owner" value={facets.owner} onChange={facets.setOwner} options={ownerFacetOptions(list.map((x) => x.approverRoleId), m.roles)} />
        <FacetSelect label="Status" testId="filter-status" value={facets.status} onChange={facets.setStatus} options={[{ id: "all", label: "All statuses" }, ...STATUS.map((x) => ({ id: x.id, label: x.label }))]} />
      </ListTools>
      {list.length === 0 && <EmptyState title="No policy exceptions yet" body="When someone needs to work outside a data policy for a while, record it here: the reason, the end date, the risk that is left and who approved it." action={<Button onClick={add}><Plus className="h-4 w-4" />Add exception</Button>} />}
      {f.paged.shown.map((e: PolicyException) => {
        const checks = exceptionChecks(e);
        const late = checks.includes("expired");
        const p = proc(e.processId);
        return (
          <ReadFirstCard key={e.id} testId="exception-row" title={e.title}
            badge={<><Badge variant={late ? "destructive" : e.status === "approved" ? "secondary" : "outline"} className="whitespace-nowrap text-xs">{late ? "Past its end date" : STATUS.find((s) => s.id === e.status)!.label}</Badge>{e.residualRisk === "high" && e.status !== "closed" && e.status !== "rejected" && <Badge variant="outline" className="whitespace-nowrap border-destructive/40 text-xs text-destructive">High residual risk</Badge>}</>}
            sub={checks.length ? <p className="text-xs text-warning-foreground" data-testid="exception-check">{checks.map((c) => EXCEPTION_CHECK_TEXT[c]).join(" ")}</p> : undefined}
            menu={<OverflowMenu label={`Actions for ${e.title}`} items={[{ label: "Delete exception", destructive: true, onClick: () => remove(e.id) }]} />}
            facts={[
              ["Policy", e.policy.trim() || "Not named", !e.policy.trim()],
              ["Requested by", roleName(e.requesterRoleId), !e.requesterRoleId],
              ["Approved by", roleName(e.approverRoleId), e.status === "approved" && !e.approverRoleId],
              ["Ends", e.expiresOn || "No end date", !e.expiresOn || late],
              ["Residual risk", RISK.find((r) => r.id === e.residualRisk)!.label],
              ["Process", p ? <Link to="/design" search={{ tab: "raci" } as never} className="underline-offset-2 hover:underline">{p.name}</Link> : "Not linked", !p],
            ]}
            gaps={exceptionGaps(e)} description="Policy exception. Each field saves when you leave it.">
            <Field label="What is allowed" className="sm:col-span-2"><CommitInput label={`Exception ${e.id}`} value={e.title} onCommit={(v) => upd(e.id, (t) => { t.title = v || t.title; })} /></Field>
            <Field label="Policy or standard" className="sm:col-span-2"><CommitInput label={`Policy for ${e.title}`} placeholder="e.g. Data classification and handling standard" value={e.policy} onCommit={(v) => upd(e.id, (t) => { t.policy = v; })} /></Field>
            <Field label="Reason" className="sm:col-span-2"><CommitInput label={`Reason for ${e.title}`} value={e.reason} onCommit={(v) => upd(e.id, (t) => { t.reason = v; })} /></Field>
            <Field label="Requested by"><RoleSelect m={m} value={e.requesterRoleId} allowNone label={`Requester of ${e.title}`} onChange={(v) => upd(e.id, (t) => { t.requesterRoleId = v ?? null; })} /></Field>
            <Field label="Approver"><RoleSelect m={m} value={e.approverRoleId} allowNone label={`Approver of ${e.title}`} onChange={(v) => upd(e.id, (t) => { t.approverRoleId = v ?? null; })} /></Field>
            <Field label="Requested on"><CommitInput type="date" label={`Requested on for ${e.title}`} value={e.requestedOn} onCommit={(v) => upd(e.id, (t) => { t.requestedOn = v; })} /></Field>
            <Field label="Ends on">
              <CommitInput type="date" label={`End date of ${e.title}`} className={cn(late && "border-destructive")} value={e.expiresOn} onCommit={(v) => upd(e.id, (t) => { t.expiresOn = v; })} />
              <FieldHelp>An exception ends; one that runs for more than a year usually means the policy should change.</FieldHelp>
            </Field>
            <Field label="Residual risk">
              <Select value={e.residualRisk} onValueChange={(v) => upd(e.id, (t) => { t.residualRisk = v as PolicyException["residualRisk"]; })}>
                <SelectTrigger className="h-8 text-xs" aria-label={`Residual risk of ${e.title}`}><SelectValue /></SelectTrigger>
                <SelectContent>{RISK.map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Status">
              <Select value={e.status} onValueChange={(v) => upd(e.id, (t) => { t.status = v as PolicyException["status"]; })}>
                <SelectTrigger className="h-8 text-xs" aria-label={`Status of ${e.title}`}><SelectValue /></SelectTrigger>
                <SelectContent>{STATUS.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Process it goes through" className="sm:col-span-2">
              <Select value={e.processId ?? "__none"} onValueChange={(v) => upd(e.id, (t) => { t.processId = v === "__none" ? null : v; })}>
                <SelectTrigger className="h-8 text-xs" aria-label={`Process for ${e.title}`}><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">Not linked</SelectItem>{m.processes.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </ReadFirstCard>
        );
      })}
      <ListMore f={f} noun="exceptions" />
    </div>
  );
}
