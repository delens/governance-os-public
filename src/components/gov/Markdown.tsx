import { Fragment, type ReactNode } from "react";

/** Minimal markdown renderer for blueprint sections: ### headings, lists, tables, **bold**, _italic_. */
function inline(s: string): ReactNode {
  const parts = s.split(/(\*\*[^*]+\*\*|_[^_]+_)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong>
    : p.length > 2 && p.startsWith("_") && p.endsWith("_") ? <em key={i}>{p.slice(1, -1)}</em>
    : <Fragment key={i}>{p}</Fragment>,
  );
}

export function Markdown({ md }: { md: string }) {
  const lines = md.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i]!;
    if (!l.trim()) { i++; continue; }
    if (l.startsWith("### ")) { out.push(<h3 key={i} className="mt-4 mb-1.5 text-sm font-semibold">{inline(l.slice(4))}</h3>); i++; continue; }
    if (l.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.startsWith("|")) {
        const cells = lines[i]!.slice(1, -1).split("|").map((c) => c.trim());
        if (!cells.every((c) => /^-+$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      out.push(
        <div key={`t${i}`} className="my-2 overflow-x-auto rounded border print:overflow-visible print:break-inside-avoid print:border-foreground/40">
          <table className="w-full border-collapse text-xs print:text-[9.5pt]">
            <thead className="bg-muted/60 print:bg-muted print:[print-color-adjust:exact]"><tr>{head?.map((h, j) => <th key={j} className="px-2 py-1.5 text-left font-medium print:border print:border-foreground/40">{h}</th>)}</tr></thead>
            <tbody>{body.map((r, k) => <tr key={k} className="border-t print:break-inside-avoid">{r.map((c, j) => <td key={j} className="px-2 py-1.5 align-top print:border print:border-foreground/40">{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^(- |\d+\. )/.test(l)) {
      const ordered = /^\d+\. /.test(l);
      const items: string[] = [];
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i]!)) { items.push(lines[i]!.replace(/^(- |\d+\. )/, "")); i++; }
      const cls = "my-2 space-y-1 pl-5 text-sm " + (ordered ? "list-decimal" : "list-disc");
      out.push(ordered ? <ol key={`l${i}`} className={cls}>{items.map((it, k) => <li key={k}>{inline(it)}</li>)}</ol> : <ul key={`l${i}`} className={cls}>{items.map((it, k) => <li key={k}>{inline(it)}</li>)}</ul>);
      continue;
    }
    out.push(<p key={i} className="my-2 text-sm leading-relaxed">{inline(l)}</p>);
    i++;
  }
  return <div>{out}</div>;
}
