import { useState, type ReactNode } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronRight, Circle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { FRAMEWORKS } from "@/domain/frameworks";
import { guideFor, ownerLabel, type ItemGuide } from "@/domain/item-guides";
import {
  EVIDENCE_KIND_LABELS, EVIDENCE_KIND_ORDER, NOTE_MAX, NOTE_MIN, deliveryState, evidenceLabel, isRecordKind,
  recordOptions, setCriterion, setEvidence, validateEvidence,
} from "@/domain/engine/delivery";
import type { EvidenceKind, EvidenceLink } from "@/domain/types";

/** Small "Evidence 2/3" label for the row header. */
export function EvidenceBadge({ id }: { id: string }) {
  const m = useModel();
  const s = deliveryState(m, id);
  if (s.evidenceTotal === 0) return null;
  const complete = s.evidenceDone === s.evidenceTotal;
  return (
    <Badge variant="outline" className={cn("gap-1 text-[10px] font-normal", complete ? "border-success/40 bg-success/10 text-success" : "text-muted-foreground")}>
      Evidence {s.evidenceDone}/{s.evidenceTotal}
      <span className="text-muted-foreground">· Points {s.criteriaDone}/{s.criteriaTotal}</span>
    </Badge>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return <div><div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</div>{children}</div>;
}

function References({ guide }: { guide: ItemGuide }) {
  const refs = guide.refs.filter((r) => FRAMEWORKS[r.id]);
  if (refs.length === 0) return null;
  return (
    <Block title="Good to know">
      <ul className="space-y-1 text-xs text-muted-foreground">
        {refs.map((r) => { const f = FRAMEWORKS[r.id]!; return (
          <li key={r.id}><a href={f.href} target="_blank" rel="noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">{f.name}</a>{r.note ? `: ${r.note}` : ""}</li>
        ); })}
      </ul>
    </Block>
  );
}

function EvidenceSlot({ id, slot, label, kinds }: { id: string; slot: number; label: string; kinds: EvidenceKind[] }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const current = (m.delivery ?? {})[id]?.evidence?.[String(slot)];
  const problem = current ? validateEvidence(m, current) : null;
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<EvidenceKind>(current?.kind ?? kinds[0] ?? "note");
  const [ref, setRef] = useState(current?.ref ?? "");
  const [tried, setTried] = useState(false);
  const draft: EvidenceLink = { kind, ref };
  const err = validateEvidence(m, draft);
  const options = isRecordKind(kind) ? recordOptions(m, kind) : [];
  const ordered = [...kinds, ...EVIDENCE_KIND_ORDER.filter((k) => !kinds.includes(k))];
  const open = () => { setKind(current?.kind ?? kinds[0] ?? "note"); setRef(current?.ref ?? ""); setTried(false); setEditing(true); };
  const save = () => {
    setTried(true);
    if (err) return;
    edit((x) => setEvidence(x, id, slot, draft));
    setEditing(false);
  };
  const ok = !!current && !problem;
  return (
    <li className="rounded-md border bg-background p-2.5">
      <div className="flex flex-wrap items-start gap-2">
        {ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-label="Evidence linked" /> : current ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-foreground" aria-label="Evidence needs fixing" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/60" aria-label="No evidence yet" />}
        <div className="min-w-[10rem] flex-1">
          <div className="text-sm">{label}</div>
          {current && !editing && (
            <div className={cn("mt-0.5 break-words text-xs", ok ? "text-muted-foreground" : "text-warning-foreground")}>
              <span className="font-medium">{EVIDENCE_KIND_LABELS[current.kind]}:</span>{" "}
              {current.kind === "url" && ok ? <a href={current.ref} target="_blank" rel="noreferrer" className="text-primary underline-offset-2 hover:underline">{current.ref}</a> : evidenceLabel(m, current)}
              {problem && <div className="mt-0.5">{problem}</div>}
            </div>
          )}
        </div>
        {!editing && (
          <div className="ml-6 flex shrink-0 gap-1 sm:ml-0 print:hidden">
            <Button size="sm" variant={current ? "ghost" : "outline"} className="h-7 px-2 text-xs" onClick={open}>{current ? "Change" : "Link evidence"}</Button>
            {current && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => edit((x) => setEvidence(x, id, slot, null))}>Remove</Button>}
          </div>
        )}
      </div>
      {editing && (
        <div className="mt-2 space-y-2 border-t pt-2">
          <Select value={kind} onValueChange={(v) => { setKind(v as EvidenceKind); setRef(""); setTried(false); }}>
            <SelectTrigger className="h-8 text-xs" aria-label="Type of evidence"><SelectValue /></SelectTrigger>
            <SelectContent>{ordered.map((k) => <SelectItem key={k} value={k}>{EVIDENCE_KIND_LABELS[k]}{kinds.includes(k) ? " (suggested)" : ""}</SelectItem>)}</SelectContent>
          </Select>
          {isRecordKind(kind) ? (
            options.length === 0 ? <p className="text-xs text-muted-foreground">There is no {EVIDENCE_KIND_LABELS[kind].toLowerCase()} in the model yet. Add one first, or link a document or write a note instead.</p> : (
              <Select value={ref} onValueChange={setRef}>
                <SelectTrigger className="h-8 text-xs" aria-label="Record to link"><SelectValue placeholder="Choose a record" /></SelectTrigger>
                <SelectContent>{options.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
              </Select>)
          ) : kind === "url" ? (
            <Input className="h-8 text-xs" inputMode="url" placeholder="https://" value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Web address of the document" />
          ) : (
            <div>
              <Textarea className="min-h-16 text-xs" value={ref} maxLength={NOTE_MAX} onChange={(e) => setRef(e.target.value)} placeholder="Say what exists, where it is kept and who approved it." aria-label="Note" />
              <div className="mt-0.5 text-right text-[10px] text-muted-foreground">{ref.trim().length}/{NOTE_MAX} (at least {NOTE_MIN})</div>
            </div>
          )}
          {tried && err && <p className="text-xs text-destructive" role="alert">{err}</p>}
          <div className="flex gap-2"><Button size="sm" className="h-7 text-xs" onClick={save}>Save evidence</Button><Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)}>Cancel</Button></div>
        </div>
      )}
    </li>
  );
}

/** What it is, how to do it, what must exist, when it is done, who owns it. Interactive for checklist items and outputs. */
export function GuideBody({ id, interactive = false }: { id: string; interactive?: boolean }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const g = guideFor(id);
  if (!g) return null;
  const ticked = new Set((m.delivery ?? {})[id]?.criteria ?? []);
  const state = deliveryState(m, id);
  return (
    <div className="space-y-3 text-sm" data-testid={`guide-${id}`}>
      <p className="leading-relaxed">{g.definition}</p>
      <Block title="How to do it">
        <ol className="list-decimal space-y-1 pl-5 text-sm leading-relaxed">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      </Block>
      <Block title={interactive ? `What must exist (evidence ${state.evidenceDone}/${state.evidenceTotal})` : "What must exist"}>
        {interactive ? (
          <ul className="space-y-1.5">{g.deliverables.map((d, i) => <EvidenceSlot key={d.label} id={id} slot={i} label={d.label} kinds={d.kinds} />)}</ul>
        ) : (
          <ul className="list-disc space-y-0.5 pl-5">{g.deliverables.map((d) => <li key={d.label}>{d.label}</li>)}</ul>
        )}
      </Block>
      <Block title={interactive ? `Done when (${state.criteriaDone}/${state.criteriaTotal} ticked)` : "Done when"}>
        {interactive ? (
          <ul className="space-y-1.5">{g.done.map((c, i) => (
            <li key={c}><label className="flex cursor-pointer items-start gap-2 text-sm leading-snug">
              <Checkbox className="mt-0.5" checked={ticked.has(i)} onCheckedChange={(v) => edit((x) => setCriterion(x, id, i, v === true))} aria-label={c} />
              <span>{c}</span>
            </label></li>
          ))}</ul>
        ) : (
          <ul className="list-disc space-y-0.5 pl-5">{g.done.map((c) => <li key={c}>{c}</li>)}</ul>
        )}
      </Block>
      <div className="text-xs text-muted-foreground"><span className="font-semibold uppercase tracking-wide">Typical owner:</span> {ownerLabel(m, g.owner)}</div>
      <References guide={g} />
    </div>
  );
}

/** A heading row that opens the guide in place. Used for the read-only lists (methods, measures, policy, accountabilities, chips). */
export function GuideDisclosure({ id, children, className, defaultOpen = false }: { id: string; children: ReactNode; className?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const g = guideFor(id);
  if (!g) return <div className={className}>{children}</div>;
  return (
    <div className={className}>
      <button type="button" className="flex w-full items-start gap-1.5 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
        <span className="block min-w-0 flex-1">{children}</span>
      </button>
      {open && <div className="mt-2 border-t pt-2 pl-5"><GuideBody id={id} /></div>}
    </div>
  );
}

/** The small "How to ..." button that opens or closes a guide. */
export function GuideToggle({ id, open, onToggle, label = "How to deliver this" }: { id: string; open: boolean; onToggle: () => void; label?: string }) {
  if (!guideFor(id)) return null;
  return (
    <button type="button" className="inline-flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden" aria-expanded={open} onClick={onToggle}>
      {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{open ? "Hide guide" : label}
    </button>
  );
}

/** A "How to ..." toggle with its guide underneath, for rows that manage their own layout (measures). */
export function GuideMore({ id, label = "How to measure this" }: { id: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <GuideToggle id={id} open={open} onToggle={() => setOpen(!open)} label={label} />
      {open && <div className="mt-2 border-t pt-3"><GuideBody id={id} /></div>}
    </div>
  );
}
