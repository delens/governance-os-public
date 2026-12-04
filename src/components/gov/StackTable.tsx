import { forwardRef, useCallback, useEffect, useRef, type HTMLAttributes } from "react";
import { Table } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** Copies each column heading onto its cells (data-label) so the phone card view can name every value. */
export function labelCells(t: HTMLTableElement): void {
  const heads = [...t.querySelectorAll("thead tr:first-child th")].map((th) => th.textContent?.trim() ?? "");
  for (const tr of t.querySelectorAll("tbody tr")) {
    const cells = [...tr.children];
    const last = cells.at(-1);
    const hasMenu = cells.length > 1 && !!last && !heads[cells.length - 1] && !!last.querySelector("button");
    cells.forEach((td, i) => {
      if (td.tagName !== "TD" || td.hasAttribute("data-sc") || (td as HTMLTableCellElement).colSpan > 1) return;
      const h = heads[i];
      // The first named column is the card's title (full width) when the row has a corner menu.
      if (i === 0 && h && hasMenu && td.querySelectorAll("input, textarea, [role='combobox']").length <= 1) { td.setAttribute("data-label", h); td.setAttribute("data-title", ""); return; }
      // A cell with several fields gets the whole card width so its inputs stay readable.
      if (td.querySelectorAll("input, textarea, [role='combobox']").length > 1) td.setAttribute("data-wide", "");
      else td.removeAttribute("data-wide");
      // A last column without a heading that holds a button is the row's menu: it sits in the card's corner.
      if (!h && i === cells.length - 1 && i > 0 && td.querySelector("button")) { td.setAttribute("data-sc", "action"); return; }
      if (h && td.getAttribute("data-label") !== h) td.setAttribute("data-label", h);
    });
  }
}

/**
 * A wide table that turns into one card per row on a phone. Headings are copied onto the cells
 * after each render, so callers write a normal table. Keep the minimum width for wider screens only (sm:min-w-…).
 */
export const StackTable = forwardRef<HTMLTableElement, HTMLAttributes<HTMLTableElement>>(({ className, ...props }, outer) => {
  const inner = useRef<HTMLTableElement | null>(null);
  const setRef = useCallback((el: HTMLTableElement | null) => {
    inner.current = el;
    if (typeof outer === "function") outer(el); else if (outer) outer.current = el;
  }, [outer]);
  useEffect(() => {
    const t = inner.current;
    if (!t) return;
    labelCells(t);
    if (typeof MutationObserver === "undefined") return;
    const mo = new MutationObserver(() => labelCells(t));
    mo.observe(t, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, []);
  return <Table ref={setRef} className={cn("stack-table", className)} {...props} />;
});
StackTable.displayName = "StackTable";
