import { Link, useRouterState } from "@tanstack/react-router";
import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import { BookOpen, ChevronDown, ChevronUp, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { glossaryById, PAGE_GUIDE } from "@/domain/guide";
import { HIDDEN_KEY, readSet, VISITED_KEY, writeSet } from "@/hooks/use-visited";

/** A word with a dotted underline that explains itself on hover or focus. */
export function Term({ id, children }: { id: string; children?: ReactNode }) {
  const g = glossaryById(id);
  if (!g) return <>{children}</>;
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" className="cursor-help border-b border-dotted border-muted-foreground/70 bg-transparent p-0 font-[inherit] text-inherit">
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

/** Short box at the top of a page: what it is for, what to do, what you get. */
export function PageIntro() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const guide = PAGE_GUIDE[path];
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setHidden(readSet(HIDDEN_KEY).includes(path));
    const seen = readSet(VISITED_KEY);
    if (!seen.includes(path)) writeSet(VISITED_KEY, [...seen, path]);
  }, [path]);

  const toggle = useCallback((hide: boolean) => {
    const cur = readSet(HIDDEN_KEY).filter((p) => p !== path);
    writeSet(HIDDEN_KEY, hide ? [...cur, path] : cur);
    setHidden(hide);
  }, [path]);

  if (!guide) return null;
  if (hidden) {
    return (
      <div className="mb-4 print:hidden">
        <Button variant="link" size="sm" className="h-auto gap-1 px-0 text-xs" onClick={() => toggle(false)}>
          <Info className="h-3.5 w-3.5" />What is this page?<ChevronDown className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }
  const cols: { label: string; text: string }[] = [
    { label: "What this is for", text: guide.purpose },
    { label: "What to do", text: guide.todo },
    { label: "What you get", text: guide.get },
  ];
  return (
    <section aria-label="About this page" className="mb-5 rounded-lg border border-primary/20 bg-primary/5 p-4 print:hidden">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary"><Info className="h-3.5 w-3.5" />About this page</div>
        <div className="flex items-center gap-1">
          <Button asChild variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs"><Link to="/glossary"><BookOpen className="h-3.5 w-3.5" />Glossary</Link></Button>
          <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => toggle(true)}>Hide<ChevronUp className="h-3.5 w-3.5" /></Button>
        </div>
      </div>
      <div className="grid gap-3 text-sm md:grid-cols-3">
        {cols.map((c) => (
          <div key={c.label}>
            <div className="text-xs font-medium text-muted-foreground">{c.label}</div>
            <p className="mt-0.5 leading-relaxed"><RichText text={c.text} /></p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** One clear message and one primary action for a page or list with nothing in it yet. */
export function EmptyState({ title, body, action, hint }: { title: string; body: string; action?: ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg border border-dashed bg-muted/20 px-6 py-10 text-center">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
      {hint && <p className="mt-3 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
