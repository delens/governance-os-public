import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { PageHeader } from "@/components/gov/ui";
import { EmptyState } from "@/components/gov/help";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GLOSSARY } from "@/domain/guide";

export const Route = createFileRoute("/glossary")({
  head: () => ({ meta: [
    { title: "Glossary · Governance OS" },
    { name: "description", content: "Plain-English meanings for the terms used in Governance OS." },
    { property: "og:title", content: "Glossary · Governance OS" },
    { property: "og:description", content: "Plain-English meanings for the terms used in Governance OS." },
  ] }),
  component: GlossaryPage,
});

function GlossaryPage() {
  const [q, setQ] = useState("");
  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term));
    return needle ? list.filter((g) => `${g.term} ${g.short} ${g.more}`.toLowerCase().includes(needle)) : list;
  }, [q]);
  const searching = q.trim() !== "";
  const letters = useMemo(() => [...new Set([...GLOSSARY].map((g) => g.term[0]!.toUpperCase()))].sort(), []);
  const [hash, setHash] = useState("");
  useEffect(() => { setHash(window.location.hash.slice(1)); }, []);
  return (
    <div className="space-y-5">
      <PageHeader title="Glossary" desc="Plain-English meanings for the terms used in this app." />
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search terms, for example RACI" className="pl-8" aria-label="Search the glossary" />
      </div>
      {items.length === 0 ? (
        <EmptyState title="No term matches" body="Try a shorter word, or clear the search to see every term." action={<Button variant="outline" onClick={() => setQ("")}>Clear the search</Button>} />
      ) : (
        <>
          {!searching && (
            <nav aria-label="Jump to a letter" data-testid="glossary-letters" className="sticky top-12 z-[5] flex gap-1 overflow-x-auto border-b bg-background/95 py-2 text-xs backdrop-blur sm:flex-wrap">
              {letters.map((l) => <a key={l} href={`#letter-${l}`} className="inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded border bg-background px-2 font-medium hover:bg-muted">{l}</a>)}
            </nav>
          )}
          <dl className="grid gap-x-6 md:grid-cols-2">
            {items.map((g, i) => {
              const letter = g.term[0]!.toUpperCase();
              const first = i === 0 || items[i - 1]!.term[0]!.toUpperCase() !== letter;
              return (
                <div key={g.id} id={g.id} data-testid="glossary-entry" className="scroll-mt-32 border-b py-2.5">
                  {first && !searching && <span id={`letter-${letter}`} className="block scroll-mt-32" />}
                  <dt className="text-sm font-semibold">{g.term}</dt>
                  <dd className="mt-0.5 text-sm">{g.short}</dd>
                  {g.more && (
                    <dd className="mt-0.5">
                      <details open={searching || hash === g.id} className="text-xs text-muted-foreground">
                        <summary className="cursor-pointer select-none text-primary">More</summary>
                        <p className="mt-1">{g.more}</p>
                      </details>
                    </dd>
                  )}
                </div>
              );
            })}
          </dl>
        </>
      )}
    </div>
  );
}
