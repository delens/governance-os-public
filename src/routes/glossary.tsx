import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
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
        <dl className="grid gap-3 md:grid-cols-2">
          {items.map((g) => (
            <div key={g.id} id={g.id} className="rounded-lg border bg-card p-4">
              <dt className="text-sm font-semibold">{g.term}</dt>
              <dd className="mt-1 text-sm">{g.short}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">{g.more}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
