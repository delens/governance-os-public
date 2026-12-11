import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal } from "lucide-react";
import { OwnerPicker } from "./OwnerPicker";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ModelState, Severity, Weakness } from "@/domain/types";
import { useGov } from "@/store/model";
import { PageIntro } from "./help";
import { PAGE_GUIDE } from "@/domain/guide";
import { MISSIONS } from "@/domain/missions";
import { toast } from "sonner";

export function PageHeader({ title, desc, actions }: { title: string; desc?: string; actions?: ReactNode }) {
  const path = useRouterState({ select: (r) => r.location.pathname });
  // Pages with a plain-language intro box show that instead of the longer technical description.
  const shownDesc = PAGE_GUIDE[path] ? undefined : desc;
  return (
    <>
      <div className="mb-5 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 has-[+section]:mb-3 sm:flex sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h1 className="break-words text-[1.625rem] font-semibold leading-tight tracking-[-0.02em] sm:text-[1.875rem]">{title}</h1>
          {shownDesc && <p className="mt-2 max-w-3xl text-[0.9375rem] leading-relaxed text-muted-foreground">{shownDesc}</p>}
        </div>
        {actions && <div className="flex min-w-0 flex-wrap items-center gap-2 sm:max-w-[55%] sm:shrink-0 sm:justify-end [&>*]:max-w-full [&>*]:whitespace-normal print:hidden">{actions}</div>}
      </div>
      <PageIntro />
    </>
  );
}

const SEV: Record<Severity, string> = {
  critical: "bg-destructive text-destructive-foreground",
  high: "bg-destructive/15 text-destructive border-destructive/30",
  medium: "bg-warning/25 text-warning-foreground border-warning/40",
  low: "bg-muted text-muted-foreground",
};
export const SevBadge = ({ s }: { s: Severity }) => <Badge variant="outline" className={cn("uppercase text-xs", SEV[s])}>{s}</Badge>;
/** A maturity gap: how many levels a situation sits below its mission's target. Neutral on purpose: a gap is work to plan, not a finding. */
export const GapBadge = ({ gap }: { gap: number }) => (
  <Badge variant="outline" title="Maturity levels below the target set for this mission" className={cn("shrink-0 whitespace-nowrap text-xs font-normal", gap >= 2 ? "border-warning/40 bg-warning/15 text-warning-foreground" : "text-muted-foreground")}>
    {gap} {gap === 1 ? "level" : "levels"} to target
  </Badge>
);

import type { Tone } from "@/lib/tone";
const toneText = (tone: Tone) => cn(tone === "good" && "text-success", tone === "warn" && "text-warning-foreground", tone === "bad" && "text-destructive");

/** The label, number and note of a Stat card without the card, for bands of figures (committee pack, steering report). */
export function StatFigure({ label, value, sub, tone, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: Tone; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="text-xs font-semibold uppercase leading-4 tracking-[0.045em] text-muted-foreground">{label}</div>
      <div className={cn("mt-1.5 font-mono text-2xl font-semibold leading-none tabular-nums print:text-xl", toneText(tone))}>{value}</div>
      {sub && <div className="mt-2 text-xs leading-relaxed text-muted-foreground">{sub}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone, media }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: Tone; media?: ReactNode }) {
  const figure = <StatFigure label={label} value={value} sub={sub} tone={tone} />;
  return (
    <Card><CardContent className="p-3 sm:p-5 sm:pt-0">
      {media ? <div className="flex min-w-0 items-center gap-3"><div className="shrink-0">{media}</div><div className="min-w-0 flex-1">{figure}</div></div> : figure}
    </CardContent></Card>
  );
}

export const RagDot = ({ rag }: { rag: "green" | "amber" | "red" }) => (
  <span className={cn("inline-block h-2.5 w-2.5 rounded-full", rag === "green" ? "bg-success" : rag === "amber" ? "bg-warning" : "bg-destructive")} />
);

export function RoleSelect({ m, value, onChange, allowNone, className, label }: { m: ModelState; value?: string | null | undefined; onChange: (v: string | undefined) => void; allowNone?: boolean | undefined; className?: string | undefined; label?: string | undefined }) {
  return <OwnerPicker m={m} value={value} onChange={onChange} allowNone={allowNone} className={className} label={label} />;
}

export type OverflowItem = { label: string; onClick: () => void; destructive?: boolean; disabled?: boolean; hidden?: boolean };

/** Quiet ⋯ menu for secondary and destructive actions, so pages keep one clear primary button. */
export function OverflowMenu({ items, label = "More actions" }: { items: OverflowItem[]; label?: string }) {
  const shown = items.filter((i) => !i.hidden);
  if (!shown.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={label}><MoreHorizontal className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {shown.map((i) => (
          <DropdownMenuItem key={i.label} disabled={i.disabled ?? false} className={i.destructive ? "text-destructive focus:text-destructive" : undefined} onClick={i.onClick}>
            {i.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function WeaknessRow({ w, showFix = true, owner, compact = false }: { w: Weakness; showFix?: boolean; owner?: { param: string; name: string } | undefined; compact?: boolean }) {
  const applyFix = useGov((s) => s.applyFix);
  const ownerLink = owner && <Link to="/missions" search={{ owner: owner.param }} hash="owner-focus" className="inline-flex items-center font-medium underline-offset-2 hover:underline" data-testid="finding-owner">Owner: {owner.name} →</Link>;
  return (
    <div className={cn("flex flex-wrap items-start gap-x-3 gap-y-1.5 border-b last:border-0", compact ? "py-2.5 sm:py-1.5" : "py-3 sm:py-2.5")} data-testid={compact ? "finding-compact" : undefined}>
      <SevBadge s={w.severity} />
      <div className="order-3 w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
        <div className="text-sm font-medium">{w.title}</div>
        {compact ? (
          <>
            <div className="text-xs"><span className="text-muted-foreground">Fix:</span> {w.fix}{owner && <span className="print:hidden"> · {ownerLink}</span>}</div>
            <details className="text-xs print:hidden" data-testid="finding-why">
              <summary className="w-fit cursor-pointer list-none text-muted-foreground underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden">Why it matters</summary>
              <div className="mt-0.5 text-muted-foreground">{w.evidence}</div>
              <div className="italic text-muted-foreground">Impact: {w.impact}</div>
            </details>
            {/* A closed <details> does not print, so paper gets its own copy. */}
            <div className="hidden text-xs text-muted-foreground print:block">{w.evidence} Impact: {w.impact}</div>
          </>
        ) : (
          <>
            <div className="text-xs text-muted-foreground">{w.evidence}</div>
            <div className="text-xs italic text-muted-foreground">Impact: {w.impact}</div>
            <div className="text-xs">Fix: {w.fix}</div>
            {owner && <div className="mt-0.5 text-xs print:hidden">{ownerLink}</div>}
          </>
        )}
      </div>
      {showFix && (
        <div className="order-2 ml-auto flex gap-1.5 sm:order-none sm:ml-0 print:hidden">
          <Button asChild size="sm" variant="ghost" className="h-9 text-xs sm:h-7">
            <Link to={w.link.to} search={w.link.tab ? { tab: w.link.tab } : {}} aria-label={`Open the page to fix: ${w.title}`}>Open</Link>
          </Button>
          {w.autoFix && <Button size="sm" variant="outline" className="h-9 text-xs sm:h-7" onClick={() => { applyFix(w.autoFix!); toast.success("Fix applied"); }}>Apply fix</Button>}
        </div>
      )}
    </div>
  );
}

/** Text/number input that commits on blur or Enter, so typing doesn't create a model version per keystroke. */
export function CommitInput({ value, onCommit, type = "text", className, placeholder, min, max, step, label }: { value: string | number; onCommit: (v: string) => void; type?: "text" | "number" | "date" | "datetime-local"; className?: string | undefined; placeholder?: string | undefined; min?: number | undefined; max?: number | undefined; step?: number | string | undefined; label?: string | undefined }) {
  return (
    <Input key={String(value)} type={type} defaultValue={value} placeholder={placeholder} min={min} max={max} step={step} aria-label={label} className={cn("h-8 text-xs", className)}
      onBlur={(e) => { if (e.target.value !== String(value)) onCommit(e.target.value); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
  );
}

/** Pick the mission a measure or control reports to. "Auto" follows the live metric or the linked process. */
export function MissionSelect({ value, autoLabel, onChange, className, label }: { value?: string | undefined; autoLabel?: string | undefined; onChange: (v: string | undefined) => void; className?: string | undefined; label: string }) {
  return (
    <Select value={value ?? "__auto"} onValueChange={(v) => onChange(v === "__auto" ? undefined : v)}>
      <SelectTrigger className={cn("h-8 w-36 text-xs", className)} aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="__auto">{autoLabel ? `Auto: ${autoLabel}` : "Not linked"}</SelectItem>
        {MISSIONS.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
