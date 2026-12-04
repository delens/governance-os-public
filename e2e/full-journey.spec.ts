/**
 * Full-journey end-to-end check of the live Governance OS.
 *
 *   cd e2e-work && npm i playwright-core tsx typescript @types/node   (or any folder with those installed)
 *   npx tsx /path/to/repo/e2e/full-journey.spec.ts
 *
 * Environment:
 *   E2E_BASE_URL   site to test (default https://governance-os.onrender.com)
 *   E2E_OUT        folder for screenshots, the PDF and the finished model (default ./e2e-out)
 *   E2E_CHROME     path to a Chrome/Chromium binary (default: Playwright's own)
 *   E2E_CLOUD=1    also run the cloud-workspace step (needs SUPABASE_ACCESS_TOKEN; creates and deletes a disposable user)
 *
 * It is a plain script, not a vitest file: vitest only picks up src/**, so CI does not run it.
 * Exit code 0 only when every step passes and no console error, page error, failed request,
 * HTTP 4xx/5xx, error toast or blank page was seen.
 */
import { chromium, type Page } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { buildNordvik, NORDVIK } from "./nordvik-model";
import { Harness, assertHealthy, fillAndSubmit, newContext, smokeClick } from "./harness";
import { SCENARIOS } from "../src/domain/scenarios";
import { simulate } from "../src/domain/engine/simulation";
import { createBlankModel } from "../src/domain/engine/from-answers";
import { runCloudStep } from "./cloud-step";

const BASE = (process.env["E2E_BASE_URL"] ?? "https://governance-os.onrender.com").replace(/\/$/, "");
const OUT = path.resolve(process.env["E2E_OUT"] ?? "./e2e-out");
fs.mkdirSync(OUT, { recursive: true });
const H = new Harness(OUT);

/** Screenshot of the whole page. The viewport is grown to the page height so the fixed sidebar spans the picture. */
const shot = async (page: Page, name: string, full = true) => {
  await page.waitForTimeout(500);
  const vp = page.viewportSize() ?? { width: 1366, height: 900 };
  if (full) {
    const h = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
    await page.setViewportSize({ width: vp.width, height: Math.min(Math.max(h, vp.height), 7000) });
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  if (full) await page.setViewportSize(vp);
};
const go = async (page: Page, p: string) => { await page.goto(BASE + p); await assertHealthy(page, p); };
const text = async (page: Page) => {
  const main = page.locator("#main-content");
  return ((await main.count()) ? await main.innerText() : await page.locator("body").innerText()).replace(/\s+/g, " ");
};
const expectText = async (page: Page, re: RegExp, what: string) => { const t = await text(page); if (!re.test(t)) throw new Error(`${what}: expected ${re} on ${page.url()}`); };

const browser = await chromium.launch({ ...(process.env["E2E_CHROME"] ? { executablePath: process.env["E2E_CHROME"] } : {}), args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
await newContext(ctx);
const page = await ctx.newPage();
H.watch(page, "desktop");

let shareUrl = "";
let baseFile = "";
const modelFile = path.join(OUT, "nordvik-components-model.json");

// ---------------------------------------------------------------- 1. landing and the Halvard demo
await H.step("1 Landing page and Halvard demo", async () => {
  await go(page, "/");
  await expectText(page, /demo/i, "landing");
  await shot(page, "01-landing", false);
  await go(page, "/overview");
  await expectText(page, /Start here/, "demo overview");
  await shot(page, "02-demo-overview");
  for (const p of ["/design", "/design?tab=raci", "/catalog", "/dq-issues", "/ai-rules", "/missions", "/simulate", "/report", "/implement", "/validate"]) {
    await go(page, p);
    await smokeClick(page, `demo ${p}`, { max: 8 });
  }
});

// ---------------------------------------------------------------- 2. optional assessment, results page, share link
await H.step("2 /try assessment, results, share link", async () => {
  await go(page, "/try");
  await expectText(page, /0 of 3 answered/, "try");
  const names = [null, /^2\s+Two versions/, /^3\s+A new way/];
  const levels = [2, 3, 1];
  for (let i = 0; i < 3; i++) {
    if (names[i]) await page.getByRole("button", { name: names[i]! }).click();
    await page.getByRole("radio").nth(levels[i]!).check({ force: true });
    if (i === 0) {
      await page.getByRole("combobox").first().click();
      await page.getByRole("option").first().click();
      await page.locator("textarea").first().fill("Today a plant manager changes it by email; nothing is written down.");
    }
  }
  await expectText(page, /Ready when you are/, "try ready");
  await page.getByRole("button", { name: /See my report/ }).click();
  await page.waitForURL(/\/results\//, { timeout: 30000 });
  await assertHealthy(page, "results");
  await expectText(page, /Your diagnostic/, "results");
  shareUrl = page.url();
  await shot(page, "03-results");
  // the share link opens for someone else (a fresh browser context without the local answers)
  const other = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await newContext(other);
  const op = await other.newPage();
  H.watch(op, "share-link");
  await op.goto(shareUrl);
  await assertHealthy(op, "share link");
  if (!/Your diagnostic/.test(await op.locator("body").innerText())) throw new Error("share link did not show the diagnostic");
  await other.close();
  await page.getByRole("button", { name: "Copy link" }).click();
});

// ---------------------------------------------------------------- 3. own model from the answers
await H.step("3 Start my own model from the answers", async () => {
  await page.getByRole("button", { name: /Start my model from these answers/ }).click();
  await page.waitForURL(/\/overview/);
  await assertHealthy(page, "own overview");
  await expectText(page, /own model/i, "own overview");
  await page.getByRole("button", { name: /Show the checklist/ }).click();
  await expectText(page, /3 of 3 situations answered/, "own overview checklist");
  await shot(page, "04-own-start-here-empty");
  // name the company
  await page.getByRole("button", { name: "Edit names" }).click();
  await page.getByLabel("Company name").fill(NORDVIK.orgName);
  await page.getByLabel("Team that runs data governance").fill(NORDVIK.officeName);
  await page.keyboard.press("Tab");
  await expectText(page, /Nordvik Components/, "names saved");
});

await H.step("4 Own model: edit in the UI (people, organisation model, RACI, catalogue)", async () => {
  await go(page, "/design?tab=model");
  await page.getByRole("radio", { name: /Hybrid/ }).click();
  if ((await page.getByRole("radio", { name: /Hybrid/ }).getAttribute("aria-checked")) !== "true") throw new Error("organisation model choice did not stick");
  await page.getByRole("radio", { name: /Federated/ }).click();
  await go(page, "/design?tab=roles");
  const holders = page.getByPlaceholder("VACANT");
  await holders.nth(0).fill("Ingrid Solberg"); await holders.nth(0).blur();
  await holders.nth(1).fill("Mats Lindqvist"); await holders.nth(1).blur();
  await expectText(page, /Ingrid Solberg/, "role holder saved");
  await go(page, "/design?tab=raci");
  await smokeClick(page, "raci", { max: 6 });
  await go(page, "/catalog");
  await page.getByRole("button", { name: /New term/ }).first().click();
  await assertHealthy(page, "new term dialog");
  await page.keyboard.press("Escape");
});

await H.step("4b Own model: mission item with ticked points, evidence and a reviewer", async () => {
  await go(page, "/missions");
  await page.getByRole("button", { name: /Decide & be accountable/ }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByRole("button", { name: "How to deliver this" }).first().click();
  for (let k = 0; k < 3; k++) await dlg.getByRole("checkbox").nth(k).check();
  for (let k = 0; k < 2; k++) {
    await dlg.getByRole("button", { name: "Link evidence" }).first().click();
    await dlg.getByPlaceholder("https://").fill(`https://nordvik.example/governance/charter-${k + 1}`);
    await dlg.getByRole("button", { name: "Save evidence" }).click();
  }
  await expectText(dlg.page(), /Evidence 2\/2/, "evidence saved");
  await dlg.getByRole("combobox").filter({ hasText: /Not started|In progress/ }).first().click();
  await page.getByRole("option", { name: "Done" }).click();
  await page.waitForTimeout(500);
  await assertHealthy(page, "after marking done");
  await shot(page, "21-mission-item-ui", false);
  const body = (await dlg.innerText()).replace(/\s+/g, " ");
  if (!/review/i.test(body)) throw new Error("a Done item with full evidence did not go to review");
  const panel = dlg.locator('[data-testid^="review-"]').first();
  await panel.getByRole("combobox", { name: /Reviewer for/ }).click();
  await page.getByRole("option").first().click();
  await panel.getByRole("button", { name: "Approve" }).click();
  await page.waitForTimeout(500);
  await assertHealthy(page, "after approving");
  if (!/Approved by/.test((await dlg.innerText()).replace(/\s+/g, " "))) throw new Error("approval not shown on the item");
  await shot(page, "22-mission-item-approved", false);
  await page.keyboard.press("Escape");
});

await H.step("4c Own model: create records through the forms (term, system, AI source, decision, workflow, review)", async () => {
  const create = async (route: string, button: RegExp, what: string) => {
    await go(page, route);
    await page.getByRole("button", { name: button }).first().click();
    await page.waitForTimeout(700);
    // some of these open a form, others add an editable row straight away
    try { if (await page.getByRole("dialog").count()) await fillAndSubmit(page, what); }
    catch (e) { throw new Error(`creating ${what}: ${(e as Error).message.split("\n")[0]}`); }
    await assertHealthy(page, `after creating ${what}`);
  };
  await create("/catalog", /New term/, "term");
  await create("/catalog?tab=systems", /Add a system|Add system/, "system");
  await create("/ai-rules", /Add a source|Add the first source/, "AI source");
  await create("/design?tab=rights", /Add decision/, "decision right");
  await create("/protect", /New review|Log the first review/, "ethics review");
  await go(page, "/configure");
  await page.getByRole("button", { name: /Create a workflow/ }).click();
  await assertHealthy(page, "after creating a workflow");
});

// ---------------------------------------------------------------- 5. export, fill everything, open from file
await H.step("5 Export JSON, fill every section (Nordvik), open from file", async () => {
  await go(page, "/export");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download JSON" }).click()]);
  baseFile = path.join(OUT, "own-model-before-fill.json");
  await dl.saveAs(baseFile);
  const model = buildNordvik(JSON.parse(fs.readFileSync(baseFile, "utf8")));
  fs.writeFileSync(modelFile, JSON.stringify(model, null, 2));
  await page.locator('input[type="file"]:not([data-testid="compare-file"])').setInputFiles(modelFile);
  await page.waitForTimeout(1500);
  await assertHealthy(page, "after open from file");
  await go(page, "/overview");
  await expectText(page, /Nordvik Components/, "model opened");
  await shot(page, "05-start-here-filled");
});

await H.step("6 Every page of the filled model opens and its buttons work", async () => {
  const pages = ["/overview", "/assess", "/missions", "/design?tab=model", "/design?tab=roles", "/design?tab=raci", "/design?tab=rights", "/configure", "/catalog", "/catalog?tab=lineage", "/catalog?tab=systems", "/dq-issues", "/protect", "/ai-rules", "/change", "/roadmap", "/validate", "/implement"];
  for (const p of pages) {
    await go(page, p);
    await smokeClick(page, p, { max: 12 });
  }
  for (const [p, n] of [["/design?tab=model", "10-design-model"], ["/design?tab=roles", "11-design-roles"], ["/design?tab=raci", "12-raci"], ["/catalog", "13-catalogue-glossary"], ["/catalog?tab=systems", "14-catalogue-systems"], ["/dq-issues", "15-data-quality"], ["/ai-rules", "16-ai-rules"], ["/protect", "17-responsible-use"], ["/change", "18-adoption"]] as const) {
    await go(page, p); await shot(page, n);
  }
});

// ---------------------------------------------------------------- 7. missions, evidence and approval
await H.step("7 Missions: items with criteria, evidence and reviewer approval", async () => {
  await go(page, "/missions");
  await expectText(page, /OUTPUTS APPROVED|Outputs approved/i, "missions");
  await shot(page, "20-missions");
});

// ---------------------------------------------------------------- 8. simulate
await H.step("8 Stress-test: all five scenarios, the best decisions, and their results", async () => {
  await go(page, "/simulate");
  await page.getByRole("button", { name: "Run all scenarios" }).click();
  await page.waitForTimeout(2000);
  await assertHealthy(page, "after run all");
  if (/Not run/.test(await text(page))) throw new Error("a scenario still says Not run after Run all scenarios");
  // now play each scenario by hand and pick the best option at every decision
  const m0 = buildNordvik(createBlankModel());
  for (const sc of SCENARIOS) {
    let best: { ch: Record<string, string>; score: number } | null = null;
    const rec = (i: number, ch: Record<string, string>) => {
      if (i === sc.decisionPoints.length) { const r = simulate(m0, sc, ch); if (!best || r.score > best.score) best = { ch: { ...ch }, score: r.score }; return; }
      for (const o of sc.decisionPoints[i]!.options) rec(i + 1, { ...ch, [sc.decisionPoints[i]!.id]: o.id });
    };
    rec(0, {});
    await page.getByRole("heading", { name: new RegExp(sc.title.slice(0, 30)) }).first().click().catch(async () => page.getByText(sc.title.slice(0, 30)).first().click());
    const before = Number(/Run history \((\d+)\)/.exec(await text(page))?.[1] ?? 0);
    await page.getByRole("button", { name: /Run scenario|Restart/ }).first().click();
    for (const dp of sc.decisionPoints) {
      const label = dp.options.find((o) => o.id === best!.ch[dp.id])!.label;
      await page.getByText("Decision:", { exact: false }).first().waitFor({ timeout: 40000 });
      await page.getByRole("button", { name: new RegExp(label.slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().click();
    }
    await page.getByText(`Run history (${before + 1})`).waitFor({ timeout: 40000 });
    await assertHealthy(page, `scenario ${sc.code} result`);
    if (sc.code === "A") await shot(page, "30-simulate-result-a");
  }
  const t = await text(page);
  if (!/Run history \(10\)/.test(t)) throw new Error(`expected 10 runs in the history, saw: ${/Run history \(\d+\)/.exec(t)?.[0]}`);
  await shot(page, "31-simulate-history");
});

// ---------------------------------------------------------------- 9. diagnose, start here, report, pdf
await H.step("9 Diagnose, Start here, Review and Report", async () => {
  await go(page, "/assess"); await shot(page, "40-diagnose");
  await go(page, "/overview"); await shot(page, "41-start-here-final");
  await go(page, "/validate"); await shot(page, "42-review");
  await go(page, "/report");
  await expectText(page, /Steering committee report/i, "report");
  await shot(page, "43-report");
  await page.emulateMedia({ media: "print" });
  await page.pdf({ path: path.join(OUT, "steering-committee-report.pdf"), format: "A4", printBackground: true });
  await page.emulateMedia({ media: "screen" });
  await go(page, "/implement"); await shot(page, "44-blueprint");
});

// ---------------------------------------------------------------- 10. export and open round trip
await H.step("10 Export, save to file, open from file (round trip)", async () => {
  await go(page, "/export");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download JSON" }).click()]);
  const finalFile = path.join(OUT, "nordvik-components-model-final.json");
  await dl.saveAs(finalFile);
  const a = JSON.parse(fs.readFileSync(finalFile, "utf8"));
  if (a.orgName !== NORDVIK.orgName) throw new Error("exported file lost the company name");
  if ((a.runs ?? []).length < 10) throw new Error(`exported file has ${(a.runs ?? []).length} simulation runs, expected 10`);
  // clear the local model by opening the first file, then reopen the final one
  await page.locator('input[type="file"]:not([data-testid="compare-file"])').setInputFiles(modelFile);
  await page.waitForTimeout(1000);
  await page.locator('input[type="file"]:not([data-testid="compare-file"])').setInputFiles(finalFile);
  await page.waitForTimeout(1200);
  await go(page, "/simulate");
  await expectText(page, /Nordvik|Run all scenarios/, "after reopening");
  fs.copyFileSync(finalFile, modelFile);
});

// ---------------------------------------------------------------- 11. about and sign-in
await H.step("11 About and the sign-in page", async () => {
  await go(page, "/about"); await shot(page, "50-about", false);
  await go(page, "/signin"); await shot(page, "51-signin", false);
  await page.getByLabel(/email/i).first().fill("delivered@resend.dev");
  await page.getByRole("button", { name: /Email me a sign-in link/ }).click();
  await page.waitForTimeout(3000);
  await assertHealthy(page, "after requesting a code");
  const t = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  if (!/code|check your email|sent/i.test(t)) throw new Error("no confirmation after asking for a sign-in code");
  await shot(page, "52-signin-code", false);
});

// ---------------------------------------------------------------- 12. cloud workspace
if (process.env["E2E_CLOUD"] === "1") await H.step("12 Cloud workspace save (disposable user)", async () => runCloudStep({ browser, base: BASE, H, outDir: OUT, modelFile }));

// ---------------------------------------------------------------- 13. phone
await H.step("13 Phone layout spot-check", async () => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await newContext(phone);
  const mp = await phone.newPage();
  H.watch(mp, "phone");
  await mp.goto(BASE + "/"); await assertHealthy(mp, "phone landing");
  await mp.locator('input[type="file"]:not([data-testid="compare-file"])').count();
  for (const p of ["/overview", "/missions", "/design?tab=raci", "/report", "/simulate"]) {
    await mp.goto(BASE + p); await assertHealthy(mp, `phone ${p}`);
    const over = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 4) throw new Error(`phone ${p}: page is ${over}px wider than the screen`);
  }
  await mp.screenshot({ path: path.join(OUT, "60-phone-overview.png"), fullPage: false });
  await phone.close();
});

await browser.close();
const { passed, failed } = H.summary();
fs.writeFileSync(path.join(OUT, "e2e-results.json"), JSON.stringify({ base: BASE, at: new Date().toISOString(), passed, failed, results: H.results, problems: H.problems }, null, 2));
console.log(`\n${passed} passed, ${failed} failed, ${H.problems.length} problem(s) recorded`);
process.exit(failed ? 1 : 0);
