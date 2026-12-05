import { forwardRef, useCallback, useEffect, useRef, type HTMLAttributes } from "react";
import { Table } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { labelCells } from "@/lib/label-cells";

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
