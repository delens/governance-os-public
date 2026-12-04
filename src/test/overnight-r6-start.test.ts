import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("Start here after the buyer pass", () => {
  const start = src("src/components/gov/StartHere.tsx");
  const overview = src("src/routes/overview.tsx");
  it("says what the app is once, in the intro", () => {
    expect(start).not.toContain("VALUE_LINE");
  });
  it("has one primary action for the demo and names the empty model plainly", () => {
    expect(overview).toContain('actions={!own && <Button asChild><Link to="/try">Assess your own company</Link></Button>}');
    expect(start).toContain('"Start an empty model"');
    expect(start).not.toContain('"Start my own"');
  });
  it("frames the demo's health as a typical starting point", () => {
    expect(overview).toContain("typical for a mid-sized manufacturer");
  });
});

describe("a shorter menu", () => {
  const shell = src("src/components/gov/AppShell.tsx");
  it("puts Diagnose next to Start here instead of in a one-item group", () => {
    expect(shell).not.toContain("<SidebarGroupLabel>Diagnose</SidebarGroupLabel>");
  });
  it("folds Usage and Help by default, opens a group holding the current page, remembers the choice", () => {
    expect(shell).toContain('<NavGroup label="Use & adoption" items={USAGE} path={path} defaultOpen={false} />');
    expect(shell).toContain('<NavGroup label="Help" items={HELP} path={path} defaultOpen={false} />');
    expect(shell).toContain('<NavGroup label="Plan" items={PLAN} path={path} defaultOpen={false} />');
    expect(shell).toContain("const shown = open || active;");
    expect(shell).toContain("window.localStorage.setItem(key");
  });
});
