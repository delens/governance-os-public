import { aiSourceOwnerHint } from "@/domain/engine/ai-owner-hint";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Bot, Check, ListPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, FieldError, FieldHelp } from "@/components/gov/help";
import { AiActPrimer } from "@/components/gov/AiActPrimer";
import { OverflowMenu, PageHeader, RoleSelect, SevBadge, Stat } from "@/components/gov/ui";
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
import { addAiRulesTracking, aiRuleGaps, deployerDutiesFor, aiRulesCoverage, applyAiGap, CONDITIONS_MAX, daysSinceReview, ensureAiTool, importAiSources, linkedCdeIds, newAiRule, permits, NOTES_MAX, ownerMissing, removeAiRuleFrom, REVIEW_DAYS, ruleNeedsDetails, reviewOverdue, sensitivityForClassification, SOURCE_MAX, syncRuleToolsText, TOOL_NAME_MAX, validateAiRule, type AiGap } from "@/domain/engine/ai-rules";
import { roleLabel } from "@/domain/engine/helpers";
import { AI_ACT_RISKS, AI_ACT_ROLES, AI_PERMISSIONS, AI_PURPOSES, SENSITIVITIES, TOOL_DPA, TOOL_TRAINING, type AiPermission, type AiRule, type AiTool, type ToolDpa, type ToolTraining } from "@/domain/types";
import { cn } from "@/lib/utils";
import { usePaged, usePhoneWidth } from "@/lib/paging";
import { ShowMore } from "@/components/gov/paging";
import { useGov, useModel } from "@/store/model";

export const Route = createFileRoute("/ai-rules")({
  validateSearch: (s: Record<string, unknown>): { rule?: string } => (typeof s["rule"] === "string" && s["rule"] ? { rule: s["rule"].slice(0, 80) } : {}),
  head: () => ({ meta: [
    { title: "AI data rules · Governance OS" },
    { name: "description", content: "Decide, source by source, which company data AI tools may use and under what conditions." },
    { property: "og:title", content: "AI data rules · Governance OS" },
    { property: "og:description", content: "Which company data AI tools may use, who owns the decision and what is still open." },
  ] }),
  component: AiRulesPage,
});

const SEV_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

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
  const phone = usePhoneWidth();
  // The worst gaps first; the list shows a page at a time.
  const sortedGaps = useMemo(() => [...gaps].sort((a, b) => (SEV_ORDER[a.severity] ?? 3) - (SEV_ORDER[b.severity] ?? 3)), [gaps]);
  const gapsPaged = usePaged(sortedGaps, "", 5);
  const hasKpi = m.kpis.some((k) => k.metric === "ai_rules_covered");
  const hasControl = m.controls.some((c) => c.id === "c-ai-rules");
  const tracked = hasKpi && hasControl;
  const openNew = () => setDraft({ rule: newAiRule(), isNew: true });
  const { rule: ruleP } = Route.useSearch();
  const navigate = Route.useNavigate();
  // /ai-rules?rule=ID (from Quick search) opens that rule's editor once; closing it clears the address.
  useEffect(() => { if (ruleP) { const r = rules.find((x) => x.id === ruleP); if (r) setDraft({ rule: structuredClone(r), isNew: false }); } }, [ruleP]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeDraft = () => { setDraft(null); if (ruleP) void navigate({ search: {}, replace: true }); };
  const openEdit = (id: string) => { const r = rules.find((x) => x.id === id); if (r) setDraft({ rule: structuredClone(r), isNew: false }); };
  const setPermission = (id: string, p: AiPermission | null) => {
    let needsDetails = false;
    edit((x) => {
      const r = x.aiRules.find((y) => y.id === id);
      if (!r) return;
      r.permission = p;
      needsDetails = ruleNeedsDetails(x, r);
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
        actions={<><Button onClick={openNew}><Plus className="h-4 w-4" />Add a source</Button><OverflowMenu label="More on this page" items={[{ label: "Import a list of sources", onClick: () => setImportOpen(true) }]} /></>} />

      <AiActPrimer />

      {rules.length === 0 ? (
        <EmptyState title="No AI data rules yet" body="Start with the places where people already want to use AI, such as shared mailboxes, customer records or contracts. For each one, say who owns it and what AI tools may do with it."
          action={<div className="flex flex-wrap justify-center gap-2"><Button onClick={openNew}><Plus className="h-4 w-4" />Add the first source</Button><Button variant="outline" onClick={() => setImportOpen(true)}><ListPlus className="h-4 w-4" />Import a list</Button></div>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Sources" value={rules.length} sub={`${rules.filter((r) => r.sensitivity === "Personal data").length} hold personal data`} />
            <Stat label="Rules in good shape" value={`${coverage}%`} sub="Owner, decision and a review in the last 12 months" tone={coverage >= 90 ? "good" : coverage >= 60 ? "warn" : "bad"} />
            <Stat label="Open gaps" value={gaps.length} sub={`${gaps.filter((g) => g.severity === "high").length} high`} tone={gaps.length ? "bad" : "good"} />
            <Stat label="Not allowed" value={rules.filter((r) => r.permission === "Not allowed").length} sub="Closed to AI for now" />
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>What AI may use</CardTitle>
              <p className="text-xs text-muted-foreground">{phone ? "One line per source. Pick the decision; open the name for owner, tools and conditions." : "One row per source. Click a dot to change the decision. Yellow means nobody has decided yet."}</p>
            </CardHeader>
            <CardContent className="min-w-0">
              {phone ? (
                <ul className="divide-y rounded-md border" data-testid="ai-rules-phone-list" aria-label="AI data rules">
                  {rules.map((r) => (
                    <li key={r.id} className="space-y-1.5 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" className="text-left text-sm font-medium underline underline-offset-2" onClick={() => openEdit(r.id)}>{r.source}</button>
                        <Badge variant={r.sensitivity === "Personal data" ? "destructive" : "outline"} className="shrink-0 text-xs">{r.sensitivity}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">Owner: {ownerMissing(m, r) === null ? roleLabel(m, r.ownerRoleId!) : <span className="text-destructive">{ownerMissing(m, r) === "vacant" ? roleLabel(m, r.ownerRoleId!) : "none"}</span>}</div>
                      <Select value={r.permission ?? "none"} onValueChange={(v) => setPermission(r.id, v === "none" ? null : (v as AiPermission))}>
                        <SelectTrigger className={cn("h-9 text-xs", r.permission === null && "border-warning")} aria-label={`Decision for ${r.source}`}><SelectValue /></SelectTrigger>
                        <SelectContent>{AI_PERMISSIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}<SelectItem value="none">No decision yet</SelectItem></SelectContent>
                      </Select>
                    </li>
                  ))}
                </ul>
              ) : (
              <Table className="min-w-[960px]" aria-label="AI data rules matrix">
                <TableHeader><TableRow>
                  <TableHead className="sticky left-0 z-10 min-w-52 max-w-60 bg-card print:static">Source</TableHead><TableHead>Sensitivity</TableHead>
                  {AI_PERMISSIONS.map((p) => <TableHead key={p} className="w-24 text-center text-xs leading-tight">{p}</TableHead>)}
                  <TableHead className="w-24 text-center text-xs leading-tight">No decision</TableHead>
                  <TableHead className="w-20" />
                </TableRow></TableHeader>
                <TableBody>
                  {rules.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="sticky left-0 z-10 min-w-52 max-w-60 bg-card print:static">
                        <button type="button" className="text-left text-sm font-medium underline-offset-2 hover:underline" onClick={() => openEdit(r.id)}>{r.source}</button>
                        <div className="text-xs text-muted-foreground">Owner: {ownerMissing(m, r) === null ? roleLabel(m, r.ownerRoleId!) : <span className="text-destructive">{ownerMissing(m, r) === "vacant" ? roleLabel(m, r.ownerRoleId!) : "none"}</span>}</div>
                        <div className="text-xs text-muted-foreground">Data elements: {linkedCdeIds(m, r).length ? linkedCdeIds(m, r).map((id) => m.cdes.find((c) => c.id === id)!.name).join(", ") : <span className={cn(permits(r) && (r.sensitivity === "Personal data" || r.sensitivity === "Confidential") && "text-destructive")}>none linked</span>}</div>
                        <div className="text-xs text-muted-foreground">Risk: {AI_ACT_RISKS.find((x) => x.id === r.aiActRisk)?.label ?? "Not assessed"}</div>
                      </TableCell>
                      <TableCell><Badge variant={r.sensitivity === "Personal data" ? "destructive" : "outline"} className="text-xs">{r.sensitivity}</Badge></TableCell>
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
              )}
              <p className="mt-3 text-xs text-muted-foreground">These rules record your decisions. Governance OS does not block or monitor any AI tool.</p>
            </CardContent>
          </Card>

          <div>
            <Card>
              <CardHeader className="pb-2"><CardTitle>Gaps to close ({gaps.length})</CardTitle>{gaps.length > 0 && <p className="text-xs text-muted-foreground">Worst first: {gaps.filter((g) => g.severity === "high").length} high, {gaps.filter((g) => g.severity !== "high").length} other.</p>}</CardHeader>
              <CardContent className="space-y-2">
                {gaps.length === 0 && <p className="text-sm text-muted-foreground">No gaps. Every source has an owner, a decision and a recent review.</p>}
                {gapsPaged.shown.map((g) => (
                  <div key={g.id} data-testid="ai-gap" className="flex flex-wrap items-center gap-2 rounded-md border p-2.5 text-sm">
                    <SevBadge s={g.severity} />
                    <div className="min-w-[12rem] flex-1">
                      <div className="font-medium">{g.source}: <span className="font-normal">{g.title}</span></div>
                      <div className="text-xs text-muted-foreground">{g.fix}</div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => fix(g)}>{g.fixLabel}</Button>
                  </div>
                ))}
                <ShowMore paged={gapsPaged} noun="gaps" />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-3 text-sm text-muted-foreground" data-testid="ai-track-it">
                <p><span className="font-medium text-foreground">Track it:</span> a measure for how many sources are in good shape, plus a quarterly control to review them.</p>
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
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <ToolsManager />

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
      {draft && <RuleDialog key={draft.rule.id} draft={draft} onClose={closeDraft} />}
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

function ToolsManager() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const tools = m.aiTools ?? [];
  const toCheck = tools.filter((t) => t.dpa !== "signed" || t.training !== "no").length;
  const used = new Set((m.aiRules ?? []).flatMap((r) => r.toolIds ?? []));
  const add = () => {
    const n = name.trim();
    if (!n) return;
    edit((x) => { ensureAiTool(x, n); });
    setName("");
  };
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Approved AI tools ({tools.length}){toCheck > 0 && <span className="ml-2 text-xs font-normal text-muted-foreground">{toCheck} with terms to check</span>}</CardTitle>
          {tools.length > 0 && <Button type="button" size="sm" variant="outline" data-testid="ai-tools-edit" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>{editing ? "Done" : <><Pencil className="h-3.5 w-3.5" />Edit tools and vendor terms</>}</Button>}
        </div>
        <p className="text-xs text-muted-foreground">A managed list. Rules can only name tools from this list — not free text. Record the vendor terms: personal or confidential data should only go to tools with a signed data processing agreement and no training on your inputs.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {tools.length > 0 && !editing && (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4" data-testid="ai-tools-read">
            {tools.map((t) => {
              const risky = t.dpa !== "signed" || t.training !== "no";
              return (
                <li key={t.id} className={cn("rounded-md border p-2.5 text-xs", risky && "border-warning")}>
                  <div className="text-sm font-medium">{t.name}{risky && <span className="ml-1.5 text-xs font-normal text-muted-foreground">· terms to check</span>}</div>
                  <div className="mt-0.5 text-muted-foreground">Agreement: {TOOL_DPA.find((o) => o.id === (t.dpa ?? "unknown"))?.label ?? "Not known"} · Trains on inputs: {TOOL_TRAINING.find((o) => o.id === (t.training ?? "unknown"))?.label ?? "Not checked"}{t.retention ? ` · Keeps prompts: ${t.retention}` : ""}</div>
                </li>
              );
            })}
          </ul>
        )}
        {tools.length === 0 ? <p className="text-sm text-muted-foreground">No tools yet. Add the tools your company has actually approved.</p> : !editing ? null : (
          <ul className="divide-y rounded-md border">
            {tools.map((t) => {
              const setTool = (patch: Partial<AiTool>) => edit((x) => { const y = (x.aiTools ?? []).find((z) => z.id === t.id); if (y) Object.assign(y, patch); });
              const risky = t.dpa !== "signed" || t.training !== "no";
              return (
                <li key={t.id} className="grid gap-2 p-2 text-xs sm:grid-cols-[minmax(10rem,1fr)_11rem_12rem_minmax(8rem,1fr)_auto] sm:items-center" data-testid={`ai-tool-${t.id}`}>
                  <div className="font-medium">{t.name}{risky && <span className="ml-1.5 text-xs font-normal text-warning-foreground">· terms to check</span>}</div>
                  <label className="grid gap-0.5"><span className="text-xs text-muted-foreground">Data processing agreement</span>
                    <Select value={t.dpa ?? "unknown"} onValueChange={(v) => setTool({ dpa: v as ToolDpa })}>
                      <SelectTrigger className="h-8 text-xs" aria-label={`Data processing agreement for ${t.name}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{TOOL_DPA.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </label>
                  <label className="grid gap-0.5"><span className="text-xs text-muted-foreground">Vendor trains on our inputs</span>
                    <Select value={t.training ?? "unknown"} onValueChange={(v) => setTool({ training: v as ToolTraining })}>
                      <SelectTrigger className="h-8 text-xs" aria-label={`Vendor trains on inputs to ${t.name}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{TOOL_TRAINING.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </label>
                  <label className="grid gap-0.5"><span className="text-xs text-muted-foreground">Vendor keeps prompts for</span>
                    <Input className="h-8 text-xs" maxLength={60} aria-label={`How long the vendor of ${t.name} keeps prompts`} placeholder="e.g. 30 days" defaultValue={t.retention ?? ""} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (t.retention ?? "")) setTool({ retention: v }); }} />
                  </label>
                  <Button type="button" size="icon" variant="ghost" className="h-8 w-8 justify-self-end" aria-label={`Remove ${t.name}`} disabled={used.has(t.id)}
                    onClick={() => edit((x) => { x.aiTools = (x.aiTools ?? []).filter((y) => y.id !== t.id); })}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {(editing || tools.length === 0) && <><div className="flex max-w-md gap-2">
          <Input aria-label="New approved tool" maxLength={TOOL_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tool name" className="h-9" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
          <Button type="button" variant="outline" onClick={add} disabled={!name.trim()}>Add tool</Button>
        </div>
        <FieldHelp>A tool still used by a rule cannot be removed until you unlink it.</FieldHelp></>}
      </CardContent>
    </Card>
  );
}

function RuleDialog({ draft, onClose }: { draft: { rule: AiRule; isNew: boolean }; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [r, setR] = useState<AiRule>({ ...newAiRule(), ...draft.rule, toolIds: draft.rule.toolIds ?? [], cdeIds: draft.rule.cdeIds ?? [], notes: draft.rule.notes ?? "" });
  const [showErrors, setShowErrors] = useState(false);
  // Elements already linked come first when the dialog opens; the order then stays put while the person ticks.
  const [cdeOrder] = useState(() => { const linked = new Set(draft.rule.cdeIds ?? []); return [...m.cdes].sort((a, b) => Number(linked.has(b.id)) - Number(linked.has(a.id))); });
  const set = (patch: Partial<AiRule>) => setR((x) => ({ ...x, ...patch }));
  const d = daysSinceReview(r);
  const errors = validateAiRule(m, r);
  const err = (key: keyof typeof errors) => showErrors ? errors[key] : undefined;
  const save = () => {
    const next: AiRule = { ...r, source: r.source.trim(), conditions: r.conditions.trim(), notes: (r.notes ?? "").trim(), toolIds: r.toolIds ?? [], cdeIds: (r.cdeIds ?? []).filter((id) => m.cdes.some((c) => c.id === id)) };
    const check = validateAiRule(m, next);
    if (Object.keys(check).length) { setShowErrors(true); setR(next); return; }
    edit((x) => {
      x.aiRules ??= [];
      syncRuleToolsText(x, next);
      const i = x.aiRules.findIndex((y) => y.id === next.id);
      if (i >= 0) x.aiRules[i] = next; else x.aiRules.push(next);
    });
    onClose();
  };
  const toggleTool = (id: string, on: boolean) => {
    const cur = new Set(r.toolIds ?? []);
    if (on) cur.add(id); else cur.delete(id);
    set({ toolIds: [...cur] });
  };
  const toggleCde = (id: string, on: boolean) => {
    const cur = new Set(r.cdeIds ?? []);
    if (on) cur.add(id); else cur.delete(id);
    set({ cdeIds: [...cur] });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{draft.isNew ? "Add a source" : "Edit the rule"}</DialogTitle>
          <DialogDescription>An AI source is a store of company data that people might feed into an AI tool. Pick from the lists; only notes and conditions are free text.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="ar-source">Source</Label>
            <Input id="ar-source" value={r.source} maxLength={SOURCE_MAX} onChange={(e) => set({ source: e.target.value })} placeholder="Shared mailboxes" aria-invalid={Boolean(err("source"))} aria-describedby="ar-source-help ar-source-err" />
            <FieldHelp>A short name for the mailbox, system or document set.</FieldHelp>
            <FieldError id="ar-source-err">{err("source")}</FieldError>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Linked system (optional)</Label>
              <Select value={r.systemId ?? "__none"} onValueChange={(v) => {
                const sys = m.systems.find((s) => s.id === v);
                set({
                  systemId: v === "__none" ? null : v,
                  ...(sys && (!r.source.trim() || r.source === "New source") ? { source: sys.name } : {}),
                  ...(sys && draft.isNew && r.sensitivity === "Internal" ? { sensitivity: sensitivityForClassification(sys.classification) } : {}),
                });
              }}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">— none —</SelectItem>{m.systems.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
              <FieldHelp>Link to a system in the catalogue when this source lives there. A new rule takes its sensitivity from the system (Personal data is never guessed).</FieldHelp>
              <FieldError>{err("systemId")}</FieldError>
            </div>
            <div className="space-y-1">
              <Label>Owner</Label>
              <RoleSelect m={m} value={r.ownerRoleId} allowNone onChange={(v) => set({ ownerRoleId: v ?? null })} className="h-9" />
              <FieldHelp>The role that decides how AI may use this data. High-risk use needs a named person in the role.</FieldHelp>
              <OwnerHintLine m={m} source={r.source} systemId={r.systemId ?? null} ownerRoleId={r.ownerRoleId} onUse={(id) => set({ ownerRoleId: id })} />
              <FieldError>{err("ownerRoleId")}</FieldError>
            </div>
            <div className="space-y-1">
              <Label>Sensitivity</Label>
              <Select value={r.sensitivity} onValueChange={(v) => set({ sensitivity: v as AiRule["sensitivity"] })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>{SENSITIVITIES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
              <FieldHelp>Confidential means the company's own IP and commercial data: drawings, bills of materials, formulas, supplier prices, margins, contracts. Personal data is about people and is also in scope of the GDPR. See Learn more on this page.</FieldHelp>
            </div>
            <div className="space-y-1">
              <Label>What AI may do</Label>
              <Select value={r.permission ?? "__none"} onValueChange={(v) => set({ permission: v === "__none" ? null : (v as AiPermission) })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">No decision yet</SelectItem>{AI_PERMISSIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
              <FieldHelp>Personal data cannot be simply Allowed — choose anonymised or internal tools, and write the conditions.</FieldHelp>
              <FieldError>{err("permission")}</FieldError>
            </div>
            <div className="space-y-1">
              <Label>Purpose</Label>
              <Select value={r.purpose ?? "__none"} onValueChange={(v) => set({ purpose: v === "__none" ? null : v as NonNullable<AiRule["purpose"]> })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">No purpose yet</SelectItem>{AI_PURPOSES.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
              <FieldHelp>Why people would feed this data into an AI tool.</FieldHelp>
              <FieldError>{err("purpose")}</FieldError>
            </div>
            <div className="space-y-1">
              <Label>EU AI Act risk band</Label>
              <Select value={r.aiActRisk ?? "__none"} onValueChange={(v) => set({ aiActRisk: v === "__none" ? null : v as NonNullable<AiRule["aiActRisk"]> })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">Not assessed</SelectItem>{AI_ACT_RISKS.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
              <FieldHelp>{AI_ACT_RISKS.find((x) => x.id === r.aiActRisk)?.hint ?? "Pick the band that best matches this use. When unsure, read the primer on this page."}</FieldHelp>
              <FieldError>{err("aiActRisk")}</FieldError>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Our role</Label>
              <Select value={r.actRole ?? "__none"} onValueChange={(v) => set({ actRole: v === "__none" ? null : v as NonNullable<AiRule["actRole"]> })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">Not set</SelectItem>{AI_ACT_ROLES.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
              <FieldHelp>{AI_ACT_ROLES.find((x) => x.id === r.actRole)?.hint ?? "Most companies using a purchased or internal tool are deployers."}</FieldHelp>
              <FieldError>{err("actRole")}</FieldError>
            </div>
          </div>
          {r.aiActRisk === "high-risk" && (r.actRole === "deployer" || r.actRole === "both") && (
            <fieldset className="space-y-1.5 rounded-md border border-warning/40 bg-warning/5 p-3" data-testid="deployer-duties">
              <legend className="px-1 text-sm font-medium">Deployer duties for a high-risk use</legend>
              <p className="text-xs text-muted-foreground">Tick what is already in place. The open ones show as a finding until they are done. Annex III uses apply from 2 December 2027.</p>
              <label className="flex items-start gap-2 rounded border bg-background p-2 text-xs" data-testid="fria-applies">
                <input type="checkbox" className="mt-0.5 h-3.5 w-3.5 accent-primary" checked={r.friaApplies === true} onChange={(e) => set({ friaApplies: e.target.checked })} />
                <span>A fundamental rights impact assessment applies to us: we are a public body or a private company providing public services, or this use is credit scoring or life and health insurance pricing <span className="text-muted-foreground">(Art. 27(1); Annex III 5(b), 5(c)). Otherwise it is not required.</span></span>
              </label>
              {deployerDutiesFor(r).map((d) => {
                const on = (r.duties ?? []).includes(d.id);
                return (
                  <label key={d.id} className="flex items-start gap-2 text-xs">
                    <input type="checkbox" className="mt-0.5 h-3.5 w-3.5 accent-primary" checked={on} onChange={(e) => set({ duties: e.target.checked ? [...(r.duties ?? []), d.id] : (r.duties ?? []).filter((x) => x !== d.id) })} />
                    <span>{d.label} <span className="text-muted-foreground">({d.ref})</span></span>
                  </label>
                );
              })}
            </fieldset>
          )}
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">Approved AI tools</legend>
            <FieldHelp>Choose from the managed list on this page. Add a tool there first if it is missing.</FieldHelp>
            {(m.aiTools ?? []).length === 0 ? <p className="text-xs text-muted-foreground">No approved tools on the list yet.</p> : (
              <ul className="grid gap-1 sm:grid-cols-2">
                {(m.aiTools ?? []).map((t) => (
                  <li key={t.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" className="rounded border" checked={(r.toolIds ?? []).includes(t.id)} onChange={(e) => toggleTool(t.id, e.target.checked)} />
                      {t.name}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <FieldError>{err("toolIds")}</FieldError>
          </fieldset>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">Critical data elements covered{(r.cdeIds ?? []).length > 0 && <span className="ml-2 text-xs font-normal text-muted-foreground">{(r.cdeIds ?? []).length} linked</span>}</legend>
            <FieldHelp>Tick the catalogue data elements this rule covers. Each one then shows this rule in the Catalogue, so its owner knows how AI tools may use it.</FieldHelp>
            {m.cdes.length === 0 ? <p className="text-xs text-muted-foreground">No critical data elements in the Catalogue yet.</p> : (
              <ul className="grid max-h-48 gap-1 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
                {cdeOrder.map((c) => (
                  <li key={c.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" className="rounded border" checked={(r.cdeIds ?? []).includes(c.id)} onChange={(e) => toggleCde(c.id, e.target.checked)} />
                      {c.name}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
          <div className="space-y-1">
            <Label htmlFor="ar-cond">Conditions</Label>
            <Textarea id="ar-cond" rows={3} maxLength={CONDITIONS_MAX} value={r.conditions} onChange={(e) => set({ conditions: e.target.value })} placeholder="For example: remove names first; a person checks every output." />
            <FieldHelp>Required when personal data is used or data must be anonymised first. Up to {CONDITIONS_MAX} characters.</FieldHelp>
            <FieldError>{err("conditions")}</FieldError>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ar-notes">Notes (optional)</Label>
            <Textarea id="ar-notes" rows={2} maxLength={NOTES_MAX} value={r.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} placeholder="Anything a colleague would need that does not fit the fields above." />
            <FieldHelp>Free text only for extra context. Up to {NOTES_MAX} characters.</FieldHelp>
            <FieldError>{err("notes")}</FieldError>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="flex items-center gap-2 text-sm"><Switch checked={r.logged} onCheckedChange={(v) => set({ logged: v })} aria-label="Prompts and outputs are logged" />Prompts and outputs are logged</label>
              <FieldHelp>High-risk use must have logging on. Confidential and personal data should usually have it too.</FieldHelp>
              <FieldError>{err("logged")}</FieldError>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ar-rev">Last reviewed</Label>
              <div className="flex items-center gap-2">
                <Input id="ar-rev" type="date" max={new Date().toISOString().slice(0, 10)} value={r.reviewed ?? ""} onChange={(e) => set({ reviewed: e.target.value || null })} className="h-9" />
                <Button type="button" size="sm" variant="outline" onClick={() => set({ reviewed: new Date().toISOString().slice(0, 10) })}>Today</Button>
              </div>
              <p className={cn("text-xs", reviewOverdue(r) ? "text-destructive" : "text-muted-foreground")}>{d === null ? "Never reviewed." : d < 0 ? "That date is in the future." : reviewOverdue(r) ? `${d} days ago. Reviews are due every ${REVIEW_DAYS} days.` : `${d} days ago.`}</p>
              <FieldError>{err("reviewed")}</FieldError>
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <span className="flex items-center gap-1 text-xs text-muted-foreground"><Bot className="h-3.5 w-3.5" />Decisions are recorded here. They are not enforced in any tool.</span>
          <div className="flex gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save}>{draft.isNew ? "Add source" : "Save"}</Button></div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OwnerHintLine({ m, source, systemId, ownerRoleId, onUse }: { m: import("@/domain/types").ModelState; source: string; systemId: string | null; ownerRoleId: string | null; onUse: (id: string) => void }) {
  const hint = aiSourceOwnerHint(m, source, systemId, ownerRoleId);
  if (!hint) return null;
  return (
    <p className="text-xs text-warning-foreground" data-testid="owner-hint">
      {hint.message}{" "}
      {hint.suggest && (
        <button type="button" className="font-medium underline underline-offset-2" onClick={() => onUse(hint.suggest!.id)}>Use {hint.suggest.name}</button>
      )}
    </p>
  );
}
