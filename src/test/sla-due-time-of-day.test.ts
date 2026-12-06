import { afterEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/domain/seed";
import { findWeaknesses } from "@/domain/engine/validation";
import { DEMO_SHIPPED } from "@/domain/engine/demo-size";

afterEach(() => vi.useRealTimers());

// The demo's dates are built from today at 09:00 UTC. Issues due "today" used to count as
// breached from 09:00 UTC on, so the demo read 50 findings in the afternoon instead of 47.
// The fake clock stays on the real calendar day: parts of the demo are dated when the module loads,
// so pinning a fixed date made this test fail on every later day (seen on 5 December).
const DAY = new Date().toISOString().slice(0, 10);
describe("demo findings do not depend on the time of day", () => {
  it.each(["00:30", "08:59", "09:30", "12:00", "18:00", "23:30"])("49 findings at %s UTC", (hm) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${DAY}T${hm}:00Z`));
    const ws = findWeaknesses(createSeed());
    expect(ws.length).toBe(DEMO_SHIPPED.findings);
    expect(ws.filter((w) => w.title.endsWith("breached SLA")).map((w) => w.title)).toEqual(["DQ issue DQ-1041 breached SLA"]);
  });
});
