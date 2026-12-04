import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { pageSlice, PAGE_STEP } from "@/lib/paging";

describe("show 50 more", () => {
  it("slices and counts what is hidden", () => {
    const rows = Array.from({ length: 300 }, (_, i) => i);
    expect(PAGE_STEP).toBe(50);
    expect(pageSlice(rows, 50)).toMatchObject({ hidden: 250 });
    expect(pageSlice(rows, 50).shown).toHaveLength(50);
    expect(pageSlice(rows, 400)).toMatchObject({ hidden: 0 });
    expect(pageSlice([], 50)).toEqual({ shown: [], hidden: 0 });
  });
  it("the long tables and cards use it", () => {
    const cat = readFileSync("src/routes/catalog.tsx", "utf8");
    const des = readFileSync("src/routes/design.tsx", "utf8");
    for (const noun of ['noun="terms"', 'noun="systems"']) expect(cat).toContain(noun);
    for (const noun of ['noun="data elements"', 'noun="roles"', 'noun="processes"']) expect(des).toContain(noun);
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { ShowMore } from "@/components/gov/paging";
import { usePaged } from "@/lib/paging";

function Demo({ n }: { n: number }) {
  const paged = usePaged(Array.from({ length: n }, (_, i) => i));
  return <div><ul>{paged.shown.map((i) => <li key={i}>row</li>)}</ul><ShowMore paged={paged} noun="rows" /></div>;
}

describe("ShowMore in a page", () => {
  it("starts at 50, grows by 50, and can show everything", () => {
    render(<Demo n={130} />);
    expect(screen.getAllByText("row")).toHaveLength(50);
    fireEvent.click(screen.getByText("Show 50 more"));
    expect(screen.getAllByText("row")).toHaveLength(100);
    fireEvent.click(screen.getByText("Show all 130"));
    expect(screen.getAllByText("row")).toHaveLength(130);
    expect(screen.queryByText(/Show/)).toBeNull();
  });
  it("renders nothing extra for a short list", () => {
    render(<Demo n={10} />);
    expect(screen.queryByText(/Show/)).toBeNull();
  });
});
