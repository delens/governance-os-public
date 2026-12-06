/**
 * Print one element of the page with the browser's own print dialog, no pop-up window: everything beside it and
 * beside the elements that hold it is marked data-print-skip (hidden by the print CSS), then restored.
 */
export function printOnly(el: Element | null): void {
  if (!el) { window.print(); return; }
  const hidden: Element[] = [];
  for (let node: Element | null = el; node && node !== document.documentElement; node = node.parentElement) {
    for (const sib of Array.from(node.parentElement?.children ?? [])) if (sib !== node && !hidden.includes(sib)) { sib.setAttribute("data-print-skip", ""); hidden.push(sib); }
  }
  document.body.classList.add("print-only");
  let restored = false;
  const done = () => {
    if (restored) return;
    restored = true;
    document.body.classList.remove("print-only");
    hidden.forEach((h) => h.removeAttribute("data-print-skip"));
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
  window.setTimeout(done, 1500);
}
