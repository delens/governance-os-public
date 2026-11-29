import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Bot, Check, ListPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/gov/help";
import { PageHeader, RoleSelect, SevBadge, Stat } from "@/components/gov/ui";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { addAiRulesTracking, aiRuleGaps, aiRulesCoverage, applyAiGap, daysSinceReview, importAiSources, newAiRule, ownerMissing, removeAiRuleFrom, REVIEW_DAYS, reviewOverdue, type AiGap } from "@/domain/engine/ai-rules";
import { roleLabel } from "@/domain/engine/helpers";
import { AI_PERMISSIONS, SENSITIVITIES, type AiPermission, type AiRule } from "@/domain/types";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";

export const Route = createFileRoute("/ai-rules")({
  head: () => ({ meta: [
    { title: "AI data rules · Governance OS" },
    { name: "description", content: "Decide, source by source, which company data AI tools may use and under what conditions." },
    { property: "og:title", content: "AI data rules · Governance OS" },
    { property: "og:description", content: "Which company data AI tools may use, who owns the decision and what is still open." },
  ] }),
  component: AiRulesPage,
});

const PERMISSION_TONE: Record<AiPermission | "none", string> = {
  Allowed: "bg-success text-success-foreground",
  "Allowed if anonymised": "bg-primary text-primary-foreground",
  "Internal AI tools only": "bg-accent-foreground text-accent",
  "Not allowed": "bg-destructive text-destructive-foreground",
  none: "bg-warning text-warning-foreground",
};

function AiRulesPage() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const rules = m.aiRules ?? [];
  const gaps = useMemo(() => aiRuleGaps(m), [m]);
  const [draft, setDraft] = useState<{ rule: AiRule; isNew: boolean } | null>(null);
  const [removing, setRemoving] = useState<AiRule | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const coverage = aiRulesCoverage(m);
  const hasKpi = m.kpis.some((k) => k.metric === "ai_rules_covered");
  const hasControl = m.controls.some((c) => c.id === "c-ai-rules");
  const tracked = hasKpi && hasControl;
  const openNew = () => setDraft({ rule: newAiRule(), isNew: true });
  const openEdit = (id: string) => { const r = rules.find((x) => x.id === id); if (r) setDraft({ rule: structuredClone(r), isNew: false }); };
  const setPermission = (id: string, p: AiPermission | null) => {
    let needsDetails = false;
    edit((x) => {
      const r = x.aiRules.find((y) => y.id === id);
      if (!r) return;
      r.permission = p;
      needsDetails = p !== null && p !== "Not allowed" && (!r.tools.trim() || (p === "Allowed if anonymised" && !r.conditions.trim()));
    });
    if (needsDetails) toast.info("Decision updated", { description: "Add approved AI tools or conditions to complete the rule.", action: { label: "Edit details", onClick: () => openEdit(id) } });
  };
  const runImport = () => {
    let added = 0;
    edit((x) => { added = importAiSources(x, importText); });
    setImportOpen(false);
    setImportText("");
    toast.success(added ? `${added} source${added === 1 ? "" : "s"} added` : "No new sources", { description: added ? undefined : "Every name was empty or already on the list." });
  };
  const fix = (g: AiGap) => {
    if (g.action.kind === "edit") { openEdit(g.ruleId); return; }
    edit((x) => { applyAiGap(x, g); });
    toast.success("Fixed", { description: `${g.source}: ${g.fixLabel.toLowerCase()}.` });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="AI data rules" desc="For each source of company data, decide what AI tools may do with it."
        actions={<><Button asChild variant="outline"><Link to="/protect">Responsible use</Link></Button><Button variant="outline" onClick={() => setImportOpen(true)}><ListPlus className="h-4 w-4" />Import list</Button><Button onClick={openNew}><Plus className="h-4 w-4" />Add a source</Button></>} />

      {rules.length === 0 ? (
        <EmptyState title="No AI data rules yet" body="Start with the places where people already want to use AI, such as shared mailboxes, customer records or contracts. For each one, say who owns it and what AI tools may do with it."
          action={<Button onClick={openNew}><Plus className="h-4 w-4" />Add the first source</Button>} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Sources" value={rules.length} sub={`${rules.filter((r) => r.sensitivity === "Personal data").length} hold personal data`} />
            <Stat label="Rules in good shape" value={`${coverage}%`} sub="Owner, decision and a review in the last 12 months" tone={coverage >= 90 ? "good" : coverage >= 60 ? "warn" : "bad"} />
            <Stat label="Open gaps" value={gaps.length} sub={`${gaps.filter((g) => g.severity === "high").length} high`} tone={gaps.length ? "bad" : "good"} />
            <Stat label="Not allowed" value={rules.filter((r) => r.permission === "Not allowed").length} sub="Closed to AI for now" />
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">What AI may use</CardTitle>
              <p className="text-xs text-muted-foreground">One row per source. Click a dot to change the decision. Yellow means nobody has decided yet.</p>
            </CardHeader>
            <CardContent className="min-w-0">
              <Table className="min-w-[960px]" aria-label="AI data rules matrix">
                <TableHeader><TableRow>
                  <TableHead className="sticky left-0 z-10 min-w-52 max-w-60 bg-card print:static">Source</TableHead><TableHead>Sensitivity</TableHead>
                  {AI_PERMISSIONS.map((p) => <TableHead key={p} className="w-24 text-center text-[11px] leading-tight">{p}</TableHead>)}
                  <TableHead className="w-24 text-center text-[11px] leading-tight">No decision</TableHead>
                  <TableHead className="w-20" />
                </TableRow></TableHeader>
                <TableBody>
                  {rules.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="sticky left-0 z-10 min-w-52 max-w-60 bg-card print:static">
                        <button type="button" className="text-left text-sm font-medium underline-offset-2 hover:underline" onClick={() => openEdit(r.id)}>{r.source}</button>
                        <div className="text-[11px] text-muted-foreground">Owner: {ownerMissing(m, r) === null ? roleLabel(m, r.ownerRoleId!) : <span className="text-destructive">{ownerMissing(m, r) === "vacant" ? roleLabel(m, r.ownerRoleId!) : "none"}</span>}</div>
                      </TableCell>
                      <TableCell><Badge variant={r.sensitivity === "Personal data" ? "destructive" : "outline"} className="text-[10px]">{r.sensitivity}</Badge></TableCell>
                      {[...AI_PERMISSIONS, null].map((p) => {
                        const on = r.permission === p;
                        const label = p ?? "No decision";
                        return (
                          <TableCell key={label} className="text-center">
                            <button type="button" aria-label={`${r.source}: ${on ? "currently " : "set to "}${label}`} aria-pressed={on} title={on ? `Currently: ${label}` : `Set to: ${label}`} onClick={() => !on && setPermission(r.id, p)}
                              className={cn("mx-auto flex h-6 w-6 items-center justify-center rounded-full border transition", on ? PERMISSION_TONE[p ?? "none"] : "border-dashed text-transparent hover:border-foreground/40 hover:bg-muted")}>
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </TableCell>
                        );
                      })}
                      <TableCell>
                        <div className="flex justify-end gap-0.5">
                          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Edit ${r.source}`} onClick={() => openEdit(r.id)}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Delete ${r.source}`} onClick={() => setRemoving(r)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="mt-3 text-xs text-muted-foreground">These rules record your decisions. Governance OS does not block or monitor any AI tool.</p>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="pb-2"><CardTitle className="text-sm">Gaps to close ({gaps.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {gaps.length === 0 && <p className="text-sm text-muted-foreground">No gaps. Every source has an owner, a decision and a recent review.</p>}
                {gaps.map((g) => (
                  <div key={g.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2.5 text-sm">
                    <SevBadge s={g.severity} />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{g.source}: <span className="font-normal">{g.title}</span></div>
                      <div className="text-xs text-muted-foreground">{g.fix}</div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => fix(g)}>{g.fixLabel}</Button>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Track it</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p>Add a measure for how many sources are in good shape, plus a quarterly control to review them.</p>
                {tracked
                  ? <Button asChild size="sm" variant="outline"><Link to="/configure" search={{ tab: "kpis" }}>See the measure</Link></Button>
                  : <Button size="sm" variant="outline" onClick={() => {
                    let added = { kpi: false, control: false };
                    edit((x) => { added = addAiRulesTracking(x); });
                    const desc = added.kpi && added.control ? "A measure and a quarterly review control."
                      : added.control ? "A quarterly review control."
                      : added.kpi ? "A measure. Add a role to also get a review control."
                      : "Add a role first so a review control can be assigned.";
                    toast.success(added.kpi || added.control ? "Added to Controls & KPIs" : "Nothing added", { description: desc });
                  }}>{hasKpi ? "Add the review control" : "Add the measure"}</Button>}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <Dialog open={importOpen} onOpenChange={(o) => { setImportOpen(o); if (!o) setImportText(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import a list of sources</DialogTitle>
            <DialogDescription>One source name per line. You can also paste a CSV whose first column is the source name.</DialogDescription>
          </DialogHeader>
          <Textarea id="ar-import" rows={8} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={"Shared mailboxes\nCRM customer records\nSupplier contracts"} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setImportOpen(false); setImportText(""); }}>Cancel</Button>
            <Button onClick={runImport} disabled={!importText.trim()}>Import</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {draft && <RuleDialog key={draft.rule.id} draft={draft} onClose={() => setDraft(null)} />}
      <AlertDialog open={removing !== null} onOpenChange={(v) => { if (!v) setRemoving(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete the rule for “{removing?.source}”?</AlertDialogTitle>
            <AlertDialogDescription>The source and its decision are removed from this list. The data itself is not touched.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (removing) edit((x) => removeAiRuleFrom(x, removing.id)); setRemoving(null); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RuleDialog({ draft, onClose }: { draft: { rule: AiRule; isNew: boolean }; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [r, setR] = useState<AiRule>(draft.rule);
  const set = (patch: Partial<AiRule>) => setR((x) => ({ ...x, ...patch }));
  const d = daysSinceReview(r);
  const save = () => {
    const clean: AiRule = { ...r, source: r.source.trim(), tools: r.tools.trim(), conditions: r.conditions.trim() };
    edit((x) => {
      x.aiRules ??= [];
      const i = x.aiRules.findIndex((y) => y.id === clean.id);
      if (i >= 0) x.aiRules[i] = clean; else x.aiRules.push(clean);
    });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{draft.isNew ? "Add a source" : "Edit the rule"}</DialogTitle>
          <DialogDescription>A source is a place where company data sits, such as a mailbox, a system or a set of documents.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label htmlFor="ar-source">Source</Label><Input id="ar-source" value={r.source} onChange={(e) => set({ source: e.target.value })} placeholder="Shared mailboxes" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Linked system (optional)</Label>
              <Select value={r.systemId ?? "__none"} onValueChange={(v) => { const sys = m.systems.find((s) => s.id === v); set({ systemId: v === "__none" ? null : v, ...(sys && (!r.source.trim() || r.source === "New source") ? { source: sys.name } : {}) }); }}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">— none —</SelectItem>{m.systems.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Owner</Label><RoleSelect m={m} value={r.ownerRoleId} allowNone onChange={(v) => set({ ownerRoleId: v ?? null })} className="h-9" /></div>
            <div className="space-y-1"><Label>Sensitivity</Label>
              <Select value={r.sensitivity} onValueChange={(v) => set({ sensitivity: v as AiRule["sensitivity"] })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>{SENSITIVITIES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>What AI may do</Label>
              <Select value={r.permission ?? "__none"} onValueChange={(v) => set({ permission: v === "__none" ? null : (v as AiPermission) })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">No decision yet</SelectItem>{AI_PERMISSIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1"><Label htmlFor="ar-tools">Approved AI tools</Label><Input id="ar-tools" value={r.tools} onChange={(e) => set({ tools: e.target.value })} placeholder="Name each tool, separated by commas" /></div>
          <div className="space-y-1"><Label htmlFor="ar-cond">Conditions</Label><Textarea id="ar-cond" rows={3} value={r.conditions} onChange={(e) => set({ conditions: e.target.value })} placeholder="For example: remove names first, a person checks every output" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm"><Switch checked={r.logged} onCheckedChange={(v) => set({ logged: v })} aria-label="Prompts and outputs are logged" />Prompts and outputs are logged</label>
            <div className="space-y-1"><Label htmlFor="ar-rev">Last reviewed</Label>
              <div className="flex items-center gap-2">
                <Input id="ar-rev" type="date" value={r.reviewed ?? ""} onChange={(e) => set({ reviewed: e.target.value || null })} className="h-9" />
                <Button type="button" size="sm" variant="outline" onClick={() => set({ reviewed: new Date().toISOString().slice(0, 10) })}>Today</Button>
              </div>
              <p className={cn("text-[11px]", reviewOverdue(r) ? "text-destructive" : "text-muted-foreground")}>{d === null ? "Never reviewed." : reviewOverdue(r) ? `${d} days ago. Reviews are due every ${REVIEW_DAYS} days.` : `${d} days ago.`}</p>
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <span className="flex items-center gap-1 text-xs text-muted-foreground"><Bot className="h-3.5 w-3.5" />Decisions are recorded here. They are not enforced in any tool.</span>
          <div className="flex gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={!r.source.trim()}>{draft.isNew ? "Add source" : "Save"}</Button></div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
