import { useEffect, useState } from "react";
import { FilterBox } from "@/components/gov/FilterBox";
import { matchesQuery } from "@/domain/engine/search";
import { useUrlQuery } from "@/lib/url-query";
import { Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { EmptyState } from "@/components/gov/help";
import { CommitInput, OverflowMenu, RagDot, RoleSelect } from "@/components/gov/ui";
import { CostField } from "@/components/gov/CostField";
import { applyCost } from "@/domain/engine/cost";
import type { DQBands, DQDimension, DQRule } from "@/domain/types";
import { DQ_DIMENSIONS } from "@/domain/types";
import {
  BAND_LABEL, RULE_SPLIT_TEXT, bandLabel, deleteDqRule, newBusinessRule, newTechnicalRule, bandStatus, bandSummary, bandsInOrder, businessRules, cdesWithoutRule, linkBands, rollup, ruleBands,
  ruleCoveragePct, ruleSplitFindings, technicalRules, toleranceFindings, type BandStatus,
} from "@/domain/engine/dq";
import { Field, ReadFirstCard, RecordSheet } from "@/components/gov/ReadFirst";
import { ShowMore } from "@/components/gov/paging";
import { usePaged, usePhoneWidth } from "@/lib/paging";
import { ViewToggle } from "@/components/gov/ViewToggle";
import { useViewMode } from "@/lib/view-mode";
import { formatMoney } from "@/domain/engine/cost";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const RULE_STEP = 20;
const clampPct = (v: string) => Math.min(100, Math.max(0, Number(v) || 0));
const worst = (xs: BandStatus[]): BandStatus => (xs.includes("red") ? "red" : xs.includes("amber") ? "amber" : "green");

/** Small pill with the band colour and label. */
export function BandPill({ passRate, bands }: { passRate: number; bands: DQBands }) {
  const s = bandStatus(passRate, bands);
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-xs font-medium",
      s === "green" ? "border-success/40 bg-success/10 text-success" : s === "amber" ? "border-warning/50 bg-warning/15 text-warning-foreground" : "border-destructive/40 bg-destructive/10 text-destructive")}>
      <RagDot rag={s} />{bandLabel(passRate, bands)}
    </span>
  );
}

function BandInputs({ bands, onChange, label }: { bands: DQBands; onChange: (k: keyof DQBands, v: number) => void; label: string }) {
  const bad = !bandsInOrder(bands);
  return (
    <div className="flex items-center gap-1">
      {(["target", "acceptable", "minimum"] as const).map((k) => (
        <CommitInput key={k} type="number" step="0.1" min={0} max={100} className={cn("w-[4.25rem] px-1.5", bad && "border-warning")} label={`${k[0]!.toUpperCase()}${k.slice(1)} % for ${label}`} value={bands[k]} onCommit={(v) => onChange(k, clampPct(v))} />
      ))}
    </div>
  );
}

export function DqRulesTab({ q: qUrl }: { q?: string | undefined }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [view, setView] = useState<"business" | "technical">("business");
  const [dim, setDim] = useState<"all" | DQDimension>("all");
  const [q, setQ] = useUrlQuery(qUrl);
  const [layout, setLayout] = useViewMode("dq-rules");
  const [editId, setEditId] = useState<string | null>(null);
  const phone = usePhoneWidth();
  const upd = (id: string, fn: (r: DQRule) => void) => edit((x) => { const t = x.dqRules.find((r) => r.id === id); if (t) fn(t); });
  const biz = businessRules(m);
  const tech = technicalRules(m);
  /** The business rule editor: the same fields in the card view and the table view. */
  const bizFields = (r: DQRule) => {
    const ru = rollup(m, r);
    const st = r.links.length ? worst(r.links.map((l) => bandStatus(ru.passRate, linkBands(r, l)))) : bandStatus(ru.passRate, ruleBands(r));
    const rb = ruleBands(r);
    return (
      <>
                      <Field label="Name" className="sm:col-span-2"><CommitInput label={`Name of rule ${r.id}`} value={r.name} onCommit={(v) => upd(r.id, (t) => { t.name = v || t.name; })} /></Field>
                      <Field label="What it checks, in business words" className="sm:col-span-2"><CommitInput label={`What ${r.name} checks`} value={r.check} onCommit={(v) => upd(r.id, (t) => { t.check = v; })} /></Field>
                      <Field label="Dimension">
                        <Select value={r.dimension} onValueChange={(v) => upd(r.id, (t) => { t.dimension = v as DQDimension; })}>
                          <SelectTrigger className="h-8 text-xs" aria-label={`Dimension of ${r.name}`}><SelectValue /></SelectTrigger>
                          <SelectContent>{DQ_DIMENSIONS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                        </Select>
                      </Field>
                      <Field label="Business owner"><RoleSelect m={m} value={r.ownerRoleId ?? null} allowNone label={`Business owner of ${r.name}`} onChange={(v) => upd(r.id, (t) => { t.ownerRoleId = v ?? null; })} /></Field>
                      <Field label="Target · acceptable · minimum %" className="sm:col-span-2"><BandInputs label={r.name} bands={rb} onChange={(k, v) => setBand(r, k, v)} /></Field>
                      <Field label="Result" className="sm:col-span-2">
                        {ru.rolledUp ? (
                          <div className="text-xs"><span className="font-mono font-semibold">{ru.passRate}%</span> <span className="text-muted-foreground">from {ru.from.length} technical rule{ru.from.length === 1 ? "" : "s"}; weakest: {ru.weakest?.name}</span></div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <CommitInput type="number" step="0.1" label={`Measured pass % of ${r.name}`} className={cn("w-20", st === "red" && "border-destructive text-destructive")} min={0} max={100} value={r.passRate} onCommit={(v) => upd(r.id, (t) => { t.passRate = clampPct(v); })} />
                            <span className="text-xs text-warning-foreground">Typed in, not measured: no technical rule runs it yet.</span>
                          </div>
                        )}
                      </Field>
                      <Field label="Linked critical data and their levels %" className="sm:col-span-2">
                        <div className="space-y-1.5">
                          {r.links.map((l) => {
                            const b = linkBands(r, l);
                            return (
                              <div key={l.cdeId} className="space-y-0.5 rounded border p-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="min-w-0 flex-1 truncate text-xs font-medium">{cdeName(l.cdeId)}</span>
                                  <BandPill passRate={ru.passRate} bands={b} />
                                  <OverflowMenu label="Unlink data" items={[
                                    { label: "Use the rule's target and acceptable", onClick: () => upd(r.id, (t) => { const x = t.links.find((y) => y.cdeId === l.cdeId); if (x) { delete x.target; delete x.acceptable; } }), hidden: l.target === undefined && l.acceptable === undefined },
                                    { label: "Unlink this data", onClick: () => upd(r.id, (t) => { t.links = t.links.filter((y) => y.cdeId !== l.cdeId); }), destructive: true },
                                  ]} />
                                </div>
                                <BandInputs label={`${r.name} on ${cdeName(l.cdeId)}`} bands={b} onChange={(k, v) => upd(r.id, (t) => {
                                  const x = t.links.find((y) => y.cdeId === l.cdeId);
                                  if (!x) return;
                                  if (k === "minimum") x.tolerance = v; else x[k] = v;
                                })} />
                              </div>
                            );
                          })}
                          <Select value="" onValueChange={(v) => upd(r.id, (t) => { if (!t.links.some((y) => y.cdeId === v)) t.links.push({ cdeId: v, tolerance: t.threshold }); })}>
                            <SelectTrigger className="h-8 w-full text-xs text-muted-foreground" aria-label={`Link ${r.name} to a CDE`}><SelectValue placeholder="+ Link CDE" /></SelectTrigger>
                            <SelectContent>{m.cdes.filter((c) => !r.links.some((l) => l.cdeId === c.id)).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                      </Field>
                      <Field label="Cost of bad data" className="sm:col-span-2"><CostField label={r.name} value={r} onChange={(p) => upd(r.id, (t) => applyCost(t, p))} /></Field>
                      <div className="font-mono text-xs text-muted-foreground sm:col-span-2">{r.id}</div>
      </>
    );
  };
  const bizMenu = (r: DQRule) => <OverflowMenu label={`Actions for ${r.name}`} items={[
    { label: "Add a technical rule for this", onClick: () => { edit((x) => { x.dqRules.push(newTechnicalRule(x, r.id)); }); setView("technical"); } },
    { label: "Delete rule", onClick: () => edit((x) => deleteDqRule(x, r.id)), destructive: true },
  ]} />;
  const ruleText = (r: DQRule) => [r.name, r.dimension, r.check];
  const shownBiz = biz.filter((r) => (dim === "all" || r.dimension === dim) && matchesQuery(q, ...ruleText(r)));
  const shownTech = tech.filter((r) => (dim === "all" || r.dimension === dim) && matchesQuery(q, ...ruleText(r)));
  // Arriving from Quick search with a name that is only a technical rule: show that list.
  useEffect(() => {
    if (!qUrl) return;
    const inBiz = biz.some((r) => matchesQuery(qUrl, ...ruleText(r)));
    const inTech = tech.some((r) => matchesQuery(qUrl, ...ruleText(r)));
    if (!inBiz && inTech) setView("technical");
  }, [qUrl]); // eslint-disable-line react-hooks/exhaustive-deps
  const tolIssues = toleranceFindings(m);
  const split = ruleSplitFindings(m);
  const noRule = cdesWithoutRule(m);
  const sum = bandSummary(m);
  const cdeName = (id: string) => m.cdes.find((c) => c.id === id)?.name ?? id;
  const sysName = (id?: string) => m.systems.find((s) => s.id === id)?.name ?? "No system";
  const roleName = (id?: string | null) => (id ? m.roles.find((x) => x.id === id)?.name ?? id : "None");
  const bizPaged = usePaged(shownBiz, `${q}|${dim}`, RULE_STEP);
  const techPaged = usePaged(shownTech, `${q}|${dim}`, RULE_STEP);
  const setBand = (r: DQRule, k: keyof DQBands, v: number) => upd(r.id, (t) => {
    if (k === "minimum") {
      // The CDE minimums that followed the rule's minimum move with it.
      for (const l of t.links) if (l.tolerance === t.threshold) l.tolerance = v;
      t.threshold = v;
    } else t[k] = v;
  });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle>Results against bands</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              {(["green", "amber", "red"] as const).map((k) => (
                <div key={k} className={cn("rounded border p-2", k === "green" ? "border-success/40" : k === "amber" ? "border-warning/50" : "border-destructive/40")}>
                  <div className="font-mono text-lg font-semibold">{sum[k]}</div>
                  <div className="text-xs text-muted-foreground">{BAND_LABEL[k]}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{sum.total} rule-to-CDE links; {sum.onTarget} on target.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle>CDE coverage</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-baseline justify-between"><span className="text-muted-foreground">CDEs with ≥ 1 business rule</span><span className="font-mono text-lg font-semibold">{ruleCoveragePct(m)}%</span></div>
            {noRule.length > 0 && <div><div className="mb-1 font-medium">Without a rule ({noRule.length})</div><div className="flex flex-wrap gap-1">{noRule.map((c) => <Badge key={c.id} variant="outline" className="text-xs font-normal">{c.name}</Badge>)}</div></div>}
            <div className="flex items-baseline justify-between"><span className="text-muted-foreground" title="The others carry a pass rate typed in by hand">Business rules measured by a technical rule</span><span className="font-mono">{biz.filter((r) => rollup(m, r).rolledUp).length} / {biz.length}</span></div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle>Rule set checks</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            {tolIssues.length === 0 && split.length === 0 ? <p className="text-muted-foreground">Owners, links and levels are consistent.</p> : null}
            {split.slice(0, 8).map((f) => (
              <div key={f.key} className="rounded border border-warning/40 bg-warning/10 p-2"><span className="font-medium">{f.rule.name}</span>: {RULE_SPLIT_TEXT[f.problem]}{f.cdeId ? ` (${cdeName(f.cdeId)})` : ""}</div>
            ))}
            {split.length > 8 && <p className="text-muted-foreground">and {split.length - 8} more in Review.</p>}
            {tolIssues.map((f, i) => (
              <div key={i} className="rounded border border-warning/40 bg-warning/10 p-2">
                {f.kind === "loosened" ? <><span className="font-medium">{f.cde.name}</span>: “{f.rule.name}” minimum {f.tolerance}% vs {f.rule.threshold}% for the rule</>
                  : f.kind === "inverted" ? <><span className="font-medium">{f.cde.name}</span>: “{f.rule.name}” levels out of order (minimum {f.bands.minimum}%, acceptable {f.bands.acceptable}%, target {f.bands.target}%)</>
                  : <><span className="font-medium">{f.cde.name}</span>: {f.dimension} minimums differ ({f.tolerances.join("% / ")}%)</>}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center gap-2 pb-2">
          <CardTitle className="mr-auto text-sm">Rule library — {biz.length} business, {tech.length} technical</CardTitle>
          <div role="group" aria-label="Rule type" className="inline-flex rounded-md border p-0.5 text-xs">
            {(["business", "technical"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("rounded px-2.5 py-1", view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                {v === "business" ? `Business rules (${biz.length})` : `Technical rules (${tech.length})`}
              </button>
            ))}
          </div>
          <Select value={dim} onValueChange={(v) => setDim(v as typeof dim)}>
            <SelectTrigger className="h-8 w-40 text-xs" aria-label="Filter by dimension"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All dimensions</SelectItem>{DQ_DIMENSIONS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
          </Select>
          {(biz.length + tech.length > 6 || q) && <FilterBox value={q} onChange={setQ} label="Search rules" placeholder="Search rules" />}
          {view === "business" && <ViewToggle mode={layout} onChange={setLayout} testId="rules-view" />}
          {view === "business"
            ? <Button size="sm" onClick={() => edit((x) => { x.dqRules.push(newBusinessRule(x)); })}><Plus className="h-4 w-4" />Add business rule</Button>
            : <Button size="sm" disabled={!biz.length} onClick={() => edit((x) => { x.dqRules.push(newTechnicalRule(x)); })}><Plus className="h-4 w-4" />Add technical rule</Button>}
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {q.trim() !== "" && (view === "business" ? shownBiz : shownTech).length === 0 && (
            <p className="mb-3 text-sm text-muted-foreground" data-testid="rules-no-match">No {view} rule matches “{q.trim()}”. <button type="button" className="underline" onClick={() => setQ("")}>Clear the search</button></p>
          )}
          <p className="mb-3 text-xs text-muted-foreground">
            {view === "business"
              ? "Business rules say what good data means, in words the business owner signs. Each has a target, an acceptable level and a minimum: green at or above acceptable, amber below it, red below the minimum. A CDE can carry its own levels."
              : "Technical rules are the checks that run: a field, a system, an expression and a technical owner. Each implements one business rule; the business result is the weakest of its technical results."}
          </p>
          {view === "business" ? (
            biz.length === 0 ? (
              <EmptyState title="No quality rules yet" body="A business rule says what good data means, such as 'every customer has a country'. Link it to critical data elements and agree a target, an acceptable level and a minimum."
                action={<Button onClick={() => edit((x) => { x.dqRules.push(newBusinessRule(x)); })}><Plus className="h-4 w-4" />Add a business rule</Button>} />
            ) : layout === "table" && !phone ? (
              <div className="space-y-2">
                <Table className="inline-edit-table text-xs" data-testid="rules-table">
                  <TableHeader><TableRow>
                    <TableHead className="w-6"><span className="sr-only">Status</span></TableHead><TableHead>Business rule</TableHead><TableHead>Dimension</TableHead>
                    <TableHead>Target · acceptable · minimum %</TableHead><TableHead>Pass %</TableHead><TableHead>Technical rules</TableHead><TableHead>Cost / month ({formatMoney(m, 0).replace(/[\d\s.,]/g, "") || "EUR"})</TableHead><TableHead>Critical data</TableHead><TableHead><span className="sr-only">Actions</span></TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {bizPaged.shown.map((r) => {
                      const ru = rollup(m, r);
                      const st = r.links.length ? worst(r.links.map((l) => bandStatus(ru.passRate, linkBands(r, l)))) : bandStatus(ru.passRate, ruleBands(r));
                      const nTech = tech.filter((t) => t.implementsRuleId === r.id).length;
                      return (
                        <TableRow key={r.id} data-testid="rules-table-row" className="align-top">
                          <TableCell title={BAND_LABEL[st]}><RagDot rag={st} /></TableCell>
                          <TableCell className="min-w-48"><div className="font-medium">{r.name}</div>{r.check.trim() && <div className="text-muted-foreground">{r.check}</div>}</TableCell>
                          <TableCell>
                            <Select value={r.dimension} onValueChange={(v) => upd(r.id, (t) => { t.dimension = v as DQDimension; })}>
                              <SelectTrigger className="h-8 w-32 text-xs" aria-label={`Dimension of ${r.name} (table)`}><SelectValue /></SelectTrigger>
                              <SelectContent>{DQ_DIMENSIONS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell><BandInputs label={r.name} bands={ruleBands(r)} onChange={(k, v) => setBand(r, k, v)} /></TableCell>
                          <TableCell className={cn("font-mono", st === "red" && "text-destructive")}>
                            {ru.rolledUp ? `${ru.passRate}%` : <CommitInput type="number" step="0.1" min={0} max={100} className="w-20" label={`Measured pass % of ${r.name}`} value={r.passRate} onCommit={(v) => upd(r.id, (t) => { t.passRate = clampPct(v); })} />}
                          </TableCell>
                          <TableCell className={cn(nTech === 0 && "text-warning-foreground")}>{nTech === 0 ? "None" : nTech}</TableCell>
                          <TableCell><CommitInput type="number" min={0} step="100" className="w-24" label={`Cost per month of ${r.name}`} value={r.costPerMonth ?? ""} placeholder="None" onCommit={(v) => upd(r.id, (t) => applyCost(t, { amount: v }))} /></TableCell>
                          <TableCell className="min-w-40">{r.links.length ? r.links.map((l) => cdeName(l.cdeId)).join(", ") : <span className="text-warning-foreground">None</span>}</TableCell>
                          <TableCell><div className="flex items-center gap-1">
                            <Button size="sm" variant="outline" aria-label={`Edit ${r.name}`} onClick={() => setEditId(r.id)}><Pencil className="h-3.5 w-3.5" />Edit</Button>
                            {bizMenu(r)}
                          </div></TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <ShowMore paged={bizPaged} noun="business rules" />
                {(() => {
                  const r = editId ? biz.find((x) => x.id === editId) : undefined;
                  return r ? <RecordSheet open onOpenChange={(v) => { if (!v) setEditId(null); }} title={r.name} description="Business rule. Each field saves when you leave it.">{bizFields(r)}</RecordSheet> : null;
                })()}
              </div>
            ) : (
              <div className="space-y-2">
                {bizPaged.shown.map((r) => {
                  const ru = rollup(m, r);
                  const statuses = r.links.map((l) => bandStatus(ru.passRate, linkBands(r, l)));
                  const st = r.links.length ? worst(statuses) : bandStatus(ru.passRate, ruleBands(r));
                  const rb = ruleBands(r);
                  return (
                    <ReadFirstCard key={r.id} testId="business-rule-row" title={r.name}
                      lead={<span title={BAND_LABEL[st]}><RagDot rag={st} /></span>}
                      badge={<Badge variant={st === "red" ? "destructive" : "secondary"} className="whitespace-nowrap text-xs">{ru.passRate}% · {BAND_LABEL[st]}</Badge>}
                      sub={r.check.trim() ? <p className="text-xs text-muted-foreground">{r.check}</p> : undefined}
                      menu={bizMenu(r)}
                      facts={[
                        ["Dimension", r.dimension],
                        ["Business owner", roleName(r.ownerRoleId), !r.ownerRoleId],
                        ["Target · acceptable · minimum", `${rb.target} · ${rb.acceptable} · ${rb.minimum}%`],
                        ["Result", ru.rolledUp ? `Measured by ${ru.from.length} technical rule${ru.from.length === 1 ? "" : "s"}` : <span data-testid="pass-manual">Typed in, not measured</span>, !ru.rolledUp],
                        ["Linked data", r.links.length ? <span className="flex flex-wrap gap-x-2 gap-y-0.5">{r.links.map((l) => <span key={l.cdeId} className="inline-flex items-center gap-1"><RagDot rag={bandStatus(ru.passRate, linkBands(r, l))} />{cdeName(l.cdeId)}</span>)}</span> : "None", !r.links.length],
                      ]}
                      gaps={[!r.ownerRoleId && "business owner", !r.links.length && "linked data", !r.check.trim() && "what it checks", !ru.rolledUp && "a technical rule that measures it"]}
                      description="Business rule. Each field saves when you leave it.">
                      {bizFields(r)}
                    </ReadFirstCard>
                  );
                })}
                <ShowMore paged={bizPaged} noun="business rules" />
              </div>
            )
          ) : tech.length === 0 ? (
            <EmptyState title="No technical rules yet" body="A technical rule is the check that runs in a system, for example 'sales_order.currency_code IN the currency list'. Add one for each place a business rule is enforced; its result rolls up into the business rule."
              action={biz.length ? <Button onClick={() => edit((x) => { x.dqRules.push(newTechnicalRule(x)); })}><Plus className="h-4 w-4" />Add a technical rule</Button> : undefined} />
          ) : (
            <div className="space-y-2">
              {techPaged.shown.map((r) => {
                const parent = m.dqRules.find((x) => x.id === r.implementsRuleId && x.kind !== "technical");
                const b = parent ? ruleBands(parent) : ruleBands(r);
                const st = bandStatus(r.passRate, b);
                return (
                  <ReadFirstCard key={r.id} testId="technical-rule-row" title={r.name}
                    lead={<span title={BAND_LABEL[st]}><RagDot rag={st} /></span>}
                    badge={<Badge variant={st === "red" ? "destructive" : "secondary"} className="whitespace-nowrap text-xs">{r.passRate}% · {BAND_LABEL[st]}</Badge>}
                    menu={<OverflowMenu label={`Actions for ${r.name}`} items={[{ label: "Delete technical rule", onClick: () => edit((x) => deleteDqRule(x, r.id)), destructive: true }]} />}
                    facts={[
                      ["Implements", parent?.name ?? "No business rule", !parent],
                      ["System", sysName(r.systemId), !r.systemId],
                      ["Technical owner", roleName(r.technicalOwnerRoleId), !r.technicalOwnerRoleId],
                      ["Field", r.field?.trim() ? <span className="font-mono text-xs">{r.field}</span> : "Not set", !r.field?.trim()],
                      ["Expression", r.expression?.trim() ? <span className="font-mono text-xs">{r.expression}</span> : "Not written", !r.expression?.trim()],
                    ]}
                    gaps={[!parent && "business rule it implements", !r.systemId && "system", !r.technicalOwnerRoleId && "technical owner", !r.expression?.trim() && "expression"]}
                    description="Technical rule: the check that runs. Each field saves when you leave it.">
                    <Field label="Name" className="sm:col-span-2"><CommitInput label={`Name of technical rule ${r.id}`} value={r.name} onCommit={(v) => upd(r.id, (t) => { t.name = v || t.name; })} /></Field>
                    <Field label="Implements the business rule" className="sm:col-span-2">
                      <Select value={parent?.id ?? ""} onValueChange={(v) => upd(r.id, (t) => {
                        const p = m.dqRules.find((x) => x.id === v);
                        t.implementsRuleId = v;
                        if (p) { t.dimension = p.dimension; t.threshold = p.threshold; t.target = p.target; t.acceptable = p.acceptable; }
                      })}>
                        <SelectTrigger className={cn("h-8 w-full text-xs", !parent && "border-warning")} aria-label={`Business rule implemented by ${r.name}`}><SelectValue placeholder="Pick a business rule" /></SelectTrigger>
                        <SelectContent>{biz.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent>
                      </Select>
                      {parent && <div className="mt-1 text-xs text-muted-foreground">{parent.dimension} · levels {parent.target} / {parent.acceptable} / {parent.threshold}%</div>}
                    </Field>
                    <Field label="System where it runs">
                      <Select value={r.systemId ?? ""} onValueChange={(v) => upd(r.id, (t) => { t.systemId = v; })}>
                        <SelectTrigger className={cn("h-8 w-full text-xs", !r.systemId && "border-warning")} aria-label={`System where ${r.name} runs`}><SelectValue placeholder="Pick a system">{sysName(r.systemId)}</SelectValue></SelectTrigger>
                        <SelectContent>{m.systems.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    <Field label="Technical owner"><RoleSelect m={m} value={r.technicalOwnerRoleId ?? null} allowNone label={`Technical owner of ${r.name}`} onChange={(v) => upd(r.id, (t) => { t.technicalOwnerRoleId = v ?? null; })} /></Field>
                    <Field label="Field checked" className="sm:col-span-2"><CommitInput label={`Field checked by ${r.name}`} className="font-mono text-xs" placeholder="table.field" value={r.field ?? ""} onCommit={(v) => upd(r.id, (t) => { t.field = v; })} /></Field>
                    <Field label="Expression" className="sm:col-span-2"><CommitInput label={`Expression of ${r.name}`} className={cn("font-mono text-xs", !r.expression?.trim() && "border-warning")} placeholder="e.g. field IS NOT NULL" value={r.expression ?? ""} onCommit={(v) => upd(r.id, (t) => { t.expression = v; })} /></Field>
                    <Field label="Pass %"><CommitInput type="number" step="0.1" label={`Pass % of ${r.name}`} className={cn("w-20", st === "red" && "border-destructive text-destructive")} min={0} max={100} value={r.passRate} onCommit={(v) => upd(r.id, (t) => { t.passRate = clampPct(v); })} /></Field>
                    <div className="font-mono text-xs text-muted-foreground sm:col-span-2">{r.id}</div>
                  </ReadFirstCard>
                );
              })}
              <ShowMore paged={techPaged} noun="technical rules" />
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Bands default to a 99% target, 97.5% acceptable and 95% minimum; change them per rule or per CDE. Following ISO 8000-8, each measure states its scale and how it is calculated, and the levels are agreed with the business owner.
            ISO 8000-8 also separates syntactic, semantic and pragmatic quality: technical rules mostly test syntax and values at field level, business rules state the meaning and whether the data is fit for its use.
            Each rule belongs to one of eight dimensions used in everyday practice (completeness, uniqueness, validity, accuracy, consistency, integrity, timeliness, reasonableness); ISO/IEC 25012 names 15 characteristics, including accuracy, completeness, consistency and currentness. See Learn more on this page.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

