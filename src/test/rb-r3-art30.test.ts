import { describe, expect, it } from "vitest";
import { createSeed } from "@/domain/seed";
import { recordGaps } from "@/domain/engine/register-gaps";
import { art9Letter, lifecycleWeaknesses, newProcessingActivity } from "@/domain/engine/registers";

describe("review-b R3: Article 30(2) for processors, Article 9(2) conditions, an HR record", () => {
  it("a processor record asks for the controllers it acts for and what it does for each, not a purpose or lawful basis", () => {
    const a = { ...newProcessingActivity(), role: "processor" as const, controllerContact: "Us, privacy@us.example", security: "Encryption", systemIds: ["s-erp"] };
    expect(recordGaps(a)).toEqual(["controllers we act for", "processing done for each controller"]);
    a.controllersServed = "Customer AB, privacy@customer.example"; a.processingForControllers = "Hosting of their order data";
    expect(recordGaps(a)).toEqual([]);
  });
  it("Article 9 needs a named 9(2) letter; older free text with a letter still counts", () => {
    expect(art9Letter("Art. 9(2)(b): obligations under employment and social security law")).toBe("b");
    expect(art9Letter("Not applicable")).toBeNull();
    const a = { ...newProcessingActivity(), specialCategories: "Health data", art9Condition: "Not applicable" };
    expect(recordGaps(a)).toContain("Article 9 condition");
  });
  it("Halvard has a complete employee record with health data under 9(2)(b), and no new finding", () => {
    const m = createSeed();
    const hr = m.processingActivities!.find((p) => p.id === "pa-employees")!;
    expect(recordGaps(hr)).toEqual([]);
    expect(lifecycleWeaknesses(m).some((w) => w.title.includes("Employee administration"))).toBe(false);
  });
});
