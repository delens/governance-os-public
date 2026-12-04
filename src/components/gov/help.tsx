import { Link, useRouterState } from "@tanstack/react-router";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { AlertCircle, BookOpen, Building2, ChevronDown, ChevronUp, Database, FileText, Gauge, Inbox, ListChecks, type LucideIcon, Scale, Search, Server, ShieldCheck, Sparkles, Users, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { glossaryById, PAGE_GUIDE } from "@/domain/guide";
import { DISCLAIMER, refsFor } from "@/domain/frameworks";
import { readSet, VISITED_KEY, writeSet } from "@/hooks/use-visited";
import { useGov, useIsOwn } from "@/store/model";
import { isFreshOwnModel } from "@/domain/engine/fresh";

/** A word with a dotted underline that explains itself on hover or focus. */
export function Term({ id, children }: { id: string; children?: ReactNode }) {
  const g = glossaryById(id);
  if (!g) return <>{children}</>;
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" className="cursor-help border-b border-dotted border-muted-foreground/70 bg-transparent p-0 font-[inherit] text-inherit [letter-spacing:inherit] [text-transform:inherit]">
            {children ?? g.term}
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-left leading-relaxed">
          <span className="block font-medium">{g.term}</span>
          <span className="block">{g.short}</span>
          <Link to="/glossary" className="mt-1 inline-block underline underline-offset-2">Open glossary</Link>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

const TOKEN = /\[\[([a-z-]+)(?:\|([^\]]+))?\]\]/g;

/** Plain text where [[id]] or [[id|label]] turns into a Term. */
export function RichText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    const id = m[1] ?? "";
    const label = m[2] ?? glossaryById(id)?.term ?? id;
    parts.push(<Term key={at} id={id}>{label}</Term>);
    last = at + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts.map((p, i) => <Fragment key={i}>{p}</Fragment>)}</>;
}

/** One or two lines at the top of a page, with optional extra detail behind Learn more. */
export function PageIntro() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const baseGuide = PAGE_GUIDE[path];
  const own = useIsOwn();
  const fresh = useGov((s) => isFreshOwnModel(s.model));
  // Once the person has added things, the intro stops saying the model starts empty.
  const guide = baseGuide && own && !fresh && baseGuide.ownStartedPurpose ? { ...baseGuide, ownPurpose: baseGuide.ownStartedPurpose } : baseGuide;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const seen = readSet(VISITED_KEY);
    if (!seen.includes(path)) writeSet(VISITED_KEY, [...seen, path]);
    setOpen(false);
  }, [path]);

  if (!guide) return null;
  const hasMore = Boolean(guide.todo || guide.get);
  return (
    <section aria-label="About this page" className="mb-5 print:hidden">
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground"><RichText text={own && guide.ownPurpose ? guide.ownPurpose : guide.purpose} /></p>
      {hasMore && (
        <Button variant="link" size="sm" className="mt-1 h-auto min-h-9 gap-1 px-0 text-xs sm:min-h-0" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Show less" : "Learn more"}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </Button>
      )}
      {open && hasMore && (
        <div className="mt-2 max-w-3xl space-y-1.5 text-sm leading-relaxed text-muted-foreground">
          {guide.todo && <p><span className="font-medium text-foreground">What to do. </span><RichText text={guide.todo} /></p>}
          {guide.get && <p><span className="font-medium text-foreground">What you get. </span><RichText text={guide.get} /></p>}
          {refsFor(guide.refs ?? []).length > 0 && (
            <div className="space-y-1.5">
              <p className="font-medium text-foreground">Related references</p>
              <ul className="list-disc space-y-1 pl-5">
                {refsFor(guide.refs ?? []).map((r) => (
                  <li key={r.id}>
                    <a href={r.href} className="font-medium text-foreground underline-offset-2 hover:underline" target="_blank" rel="noreferrer">{r.name}</a>
                    {" — "}{r.blurb}
                  </li>
                ))}
              </ul>
              <p className="text-xs">{DISCLAIMER}</p>
            </div>
          )}
          <Button asChild variant="link" size="sm" className="h-auto gap-1 px-0 text-xs"><Link to="/glossary"><BookOpen className="h-3.5 w-3.5" />Glossary</Link></Button>
        </div>
      )}
    </section>
  );
}

/** Short helper under a form field. */
export function FieldHelp({ children }: { children: ReactNode }) {
  return <p className="text-[11px] leading-relaxed text-muted-foreground">{children}</p>;
}

/** Inline validation message. */
export function FieldError({ id, children }: { id?: string; children?: ReactNode }) {
  if (!children) return null;
  return <p id={id} role="alert" className="text-[11px] leading-relaxed text-destructive">{children}</p>;
}

/** A small picture for an empty list, chosen from the words in its title so each page gets a fitting one. */
const EMPTY_ICONS: [RegExp, LucideIcon][] = [
  [/matches|nothing changed/i, Search],
  [/role/i, Users],
  [/glossary|term/i, BookOpen],
  [/data element|batch|lot or material|master data|code list/i, Database],
  [/system/i, Server],
  [/flow|workflow|lineage/i, Workflow],
  [/control|measure|decision right/i, ShieldCheck],
  [/rule/i, ListChecks],
  [/issue/i, AlertCircle],
  [/document|report|processing|retention/i, FileText],
  [/ai |dataset|model breaks/i, Sparkles],
  [/bod(y|ies)/i, Building2],
  [/ethics/i, Scale],
  [/dashboard/i, Gauge],
];
export function emptyIcon(title: string): LucideIcon {
  return EMPTY_ICONS.find(([re]) => re.test(title))?.[1] ?? Inbox;
}

/** One clear message, a small picture and one primary action for a page or list with nothing in it yet. */
export function EmptyState({ title, body, action, hint, icon }: { title: string; body: string; action?: ReactNode; hint?: string; icon?: LucideIcon }) {
  const Icon = icon ?? emptyIcon(title);
  return (
    <div className="rounded-lg border border-dashed bg-muted/20 px-6 py-8 text-center sm:py-10" data-testid="empty-state">
      <div aria-hidden="true" className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary ring-4 ring-primary/5">
        <Icon className="h-6 w-6" strokeWidth={1.75} />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
      {hint && <p className="mt-3 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
