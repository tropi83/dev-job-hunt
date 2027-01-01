import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { openChrome } from "../adapters/chrome.ts";
import { servePage } from "../adapters/page-server.ts";
import { exampleCv } from "../core/cv/example.ts";
import type { Cv } from "../core/cv/format.ts";
import { writePage } from "../core/cv/page.ts";
import { adaptAnyway, lettersOf } from "../core/jobs/adapt-cv.ts";
import type { Application, Changes } from "../core/jobs/application.ts";
import { succeed } from "../core/result.ts";
import { applicationWords as words, pageReport } from "../messages/en.ts";
import { openWorkshop } from "../testing/application-editor.ts";
import { exampleApplication } from "../testing/application.ts";
import { loadDefaultTheme } from "../testing/default-theme.ts";
import { assertSamePlaces, until } from "../testing/editor-page.ts";
import { memoryDisk } from "../testing/memory-disk.ts";

const theme = await loadDefaultTheme();
const folder = fileURLToPath(new URL("page", import.meta.url));
const source = "/data/applications/workshop";
const path = `${source}/application.json`;
const cvPath = "/data/cvs/web.json";
const chrome = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
});
after(() => chrome.close());
const engine = await openChrome();
assert.ok(engine);
after(() => engine.close());
/** One engine for all the tests: none of them closes it. */
const openEngine = () =>
  Promise.resolve({ ...engine, close: () => Promise.resolve() });

/** The editor of an application in a real Chrome, with a disk in memory. */
async function edit(
  t: TestContext,
  {
    changes = {},
    cv = exampleCv,
    files = {},
  }: { changes?: Changes; cv?: Cv; files?: Record<string, string> } = {},
) {
  const disk = memoryDisk({
    [path]: JSON.stringify({ ...exampleApplication, changes }),
    [cvPath]: JSON.stringify(cv),
    ...files,
  });
  const calls = await openWorkshop({
    ...{ disk, theme, openBrowser: openEngine },
    exportAll: () => Promise.resolve(succeed("/data/exports/CV.pdf")),
  });
  const server = await servePage({ folder, calls, first: "application.html" });
  const page = await chrome.newPage({ viewport: { width: 1200, height: 900 } });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(async () => {
    await page.close({ runBeforeUnload: false });
    await server.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(server.address);
  const sheet = page.frameLocator("#frame");
  await sheet.locator("[contenteditable]").first().waitFor();
  return {
    ...{ disk, page, server, sheet },
    saved: () => JSON.parse(String(disk.files.get(path))) as Application,
    text: (field: string) => sheet.locator(`[data-field="${field}"]`),
    state: (text: string) =>
      page
        .locator("#state", { hasText: new RegExp(`^${RegExp.escape(text)}$`) })
        .waitFor({ timeout: 5000 }),
    press: (name: string) =>
      page.locator("#panel").getByRole("button", { name, exact: true }).click(),
  };
}

const ownSummary = exampleCv.basics.summary ?? assert.fail();

test("the title and the profile are written in the application, and never in the CV", async (t) => {
  const { disk, page, text, saved, state } = await edit(t);
  const before = disk.files.get(cvPath);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and tester");
  await until(
    () => saved().changes.label === "Web developer and tester",
    "a title",
  );
  await text("basics.summary.text").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("At ease");
  const { title } = ownSummary;
  const summary = { title, text: [{ bold: "At ease" }] };
  await until(
    () => JSON.stringify(saved().changes.summary) === JSON.stringify(summary),
    "a profile in bold",
  );
  await state(words.saved);
  assert.equal(disk.files.get(cvPath), before);
  await page.reload();
  await text("basics.label").waitFor();
  assert.equal(await text("basics.label").innerText(), saved().changes.label);
});

test("the rest belongs to the CV: a click says it, and a key writes nothing", async (t) => {
  const { disk, page, text, sheet } = await edit(t);
  const before = [...disk.files];
  const writable = sheet.locator("[contenteditable]");
  assert.equal(await writable.count(), 3);
  await text("basics.label").click();
  const position = text("sections[1].items[0].position");
  await position.click();
  await page.keyboard.type("x");
  await page.getByText(words.ofCv).waitFor();
  assert.equal(await position.getAttribute("data-chosen"), "");
  await text("basics.label").click();
  await page.getByText(words.ofCv).waitFor({ state: "hidden" });
  assert.equal(await position.getAttribute("data-chosen"), null);
  assert.deepEqual([...disk.files], before);
});

test("what differs from the CV is said, and one button takes the CV again", async (t) => {
  const changes = { label: "Tester", scale: 0.9 };
  const { page, text, saved, press } = await edit(t, { changes });
  const differs = page.locator("#differences");
  await differs.getByText(words.differs).waitFor();
  await press(`${words.changing.label}: ${words.restore}`);
  await text("basics.label").getByText("Web developer").waitFor();
  assert.deepEqual(saved().changes, { scale: 0.9 });
  await press(`${words.changing.scale}: ${words.restore}`);
  await differs.waitFor({ state: "hidden" });
  await page.click("#undo");
  await until(() => saved().changes.scale === 0.9, "undone");
  await page.click("#redo");
  await until(() => saved().changes.scale === undefined, "redone");
});

test("an emptied title is shown, and the file keeps the last one", async (t) => {
  const { page, text, saved, state } = await edit(t, {
    changes: { label: "Tester" },
  });
  await text("basics.label").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await state(words.notSaved);
  assert.equal(saved().changes.label, "Tester");
  await text("basics.summary.text").click();
  await page.locator("#problem button").click();
  await page.keyboard.type("Developer");
  await state(words.saved);
  assert.equal(saved().changes.label, "Developer");
});

test("a profile is added when the CV has none", async (t) => {
  const { summary, ...basics } = exampleCv.basics;
  assert.ok(summary);
  const cv = { ...exampleCv, basics };
  const { page, sheet, text, saved, press } = await edit(t, { cv });
  await press(`+ ${words.parts.summary}`);
  await sheet.locator(":focus").waitFor();
  await page.keyboard.type("Profile");
  await text("basics.summary.text").click();
  await page.keyboard.type("At ease");
  await until(() => saved().changes.summary !== undefined, "a profile");
  assert.deepEqual(saved().changes.summary, {
    ...{ title: "Profile", text: "At ease" },
  });
});

test("the grey moves nothing: each line is where the PDF has it", async (t) => {
  const long = `One ${"w".repeat(150)} and some more words`;
  const changes = {
    ...{ label: "A very long job title", scale: 0.95 },
    summary: { title: "Profile", text: long },
  };
  const { page, sheet } = await edit(t, { changes });
  assert.ok((await sheet.locator("[data-locked]").count()) > 20);
  const { html } = writePage(adaptAnyway(exampleCv, changes), theme);
  const boxes = await (await engine.open(html)).measure(0.95);
  await assertSamePlaces(page, boxes);
});

test("the size changes for this application only, and one button makes the text fit", async (t) => {
  const text = "A sentence that takes some room on the page. ".repeat(60);
  const changes = { summary: { title: "Profile", text } };
  const { disk, page, saved } = await edit(t, { changes });
  const before = disk.files.get(cvPath);
  const says = (text: string) =>
    page.locator("#length", { hasText: text }).waitFor({ timeout: 8000 });
  await says("does not fit");
  await page.click("#fit");
  await says(pageReport(null));
  const { scale = 1 } = saved().changes;
  assert.ok(scale < 1);
  await page.locator("#size").focus();
  await page.keyboard.press("ArrowLeft");
  await until(() => (saved().changes.scale ?? 1) < scale, "smaller");
  assert.equal(disk.files.get(cvPath), before);
});

test("a file changed elsewhere asks which version to keep", async (t) => {
  const { disk, page, text, saved, state, press } = await edit(t);
  const other = { ...exampleApplication, changes: { label: "From Claude" } };
  disk.files.set(path, JSON.stringify(other));
  await text("basics.label").click();
  await page.keyboard.type("x");
  await state(words.notSaved);
  await page.locator("#problem").getByText("application.json").waitFor();
  assert.deepEqual(saved(), other);
  await press(words.take);
  await text("basics.label").getByText("From Claude").waitFor();
  await state(words.saved);
});

test("what was corrected in the CV is shown when the page gets the focus back", async (t) => {
  const { disk, page, text } = await edit(t);
  const basics = { ...exampleCv.basics, firstName: "Dominique" };
  disk.files.set(cvPath, JSON.stringify({ ...exampleCv, basics }));
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await text("basics.firstName").getByText("Dominique").waitFor();
  disk.files.set(cvPath, "{");
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await page.locator("#problem").getByText("valid JSON").waitFor();
  await text("basics.firstName").getByText("Dominique").waitFor();
});

test("an application is marked as sent after its export, and Undo takes it back", async (t) => {
  const { page, saved, press } = await edit(t);
  const send = page.locator("#send");
  assert.equal(await send.isVisible(), false);
  await press(words.export);
  await page.locator("#exported").getByText("/data/exports/CV.pdf").waitFor();
  await press(words.send);
  await page.getByText(`${words.sentOn} 2027-01-05`).waitFor();
  assert.deepEqual(saved().steps.at(-1), { on: "2027-01-05", state: "sent" });
  assert.equal(await send.isVisible(), false);
  await page.click("#undo");
  await send.waitFor();
  assert.deepEqual(saved().steps, exampleApplication.steps);
});

test("no text of the page is missing", async (t) => {
  const { page } = await edit(t);
  const shown = await page.locator("body").innerText();
  assert.doesNotMatch(shown, /undefined/u);
  assert.match(shown, /Full stack developer\s+Fictional Workshop/u);
  assert.equal(await page.title(), words.title);
});

const keywordsOf = ({ changes }: Application) =>
  changes.skills?.map(({ keywords = [] }) => keywords.map(lettersOf));

test("a skill is ticked and left out, in the file and on the sheet", async (t) => {
  const changes = { skills: [{ name: "Tools", keywords: ["Git", "Node.js"] }] };
  const { page, sheet, saved } = await edit(t, { changes });
  const skills = page.locator("#skills");
  const keywords = sheet.locator(".cv-keyword");
  assert.deepEqual(await keywords.allInnerTexts(), ["Git", "Node.js"]);
  await skills.getByLabel("PostgreSQL", { exact: true }).click();
  await until(() => keywordsOf(saved())?.[0]?.length === 3, "in its group");
  await skills.getByLabel("SQL", { exact: true }).click();
  await until(() => keywordsOf(saved())?.length === 2, "a group comes back");
  await skills.getByLabel("Git", { exact: true }).click();
  await until(() => keywordsOf(saved())?.[0]?.length === 2, "left out");
  assert.deepEqual(saved().changes.skills, [
    { name: "Tools", keywords: ["Node.js", "PostgreSQL"] },
    { name: "Languages", keywords: ["SQL"] },
  ]);
  await sheet.getByText("SQL", { exact: true }).waitFor();
  assert.deepEqual(await keywords.allInnerTexts(), [
    ...["Node.js", "PostgreSQL", "SQL"],
  ]);
  // The box that was clicked keeps the focus where it went.
  const git = skills.getByLabel("Git", { exact: true });
  await git.and(page.locator(":focus")).waitFor();
  assert.equal(await git.isChecked(), false);
});

test("a skill and a group move, and the keyboard stays on them", async (t) => {
  const { page, saved, press } = await edit(t);
  await press(`HTML and CSS: ${words.up}`);
  await until(
    () => keywordsOf(saved())?.[0]?.join() === "TypeScript,HTML and CSS,SQL",
    "moved once",
  );
  await page.keyboard.press("Enter");
  await until(
    () => keywordsOf(saved())?.[0]?.join() === "HTML and CSS,TypeScript,SQL",
    "moved twice",
  );
  await press(`Tools: ${words.up}`);
  await until(() => saved().changes.skills?.[0]?.name === "Tools", "a group");
  await press(`Tools: ${words.leaveGroup}`);
  await until(() => saved().changes.skills?.length === 1, "without it");
  await page
    .getByRole("button", { name: `Languages: ${words.leaveGroup}` })
    .and(page.locator(":disabled"))
    .waitFor();
  await page.click("#undo");
  await until(() => saved().changes.skills?.length === 2, "undone");
});

test("the last skill cannot be left out", async (t) => {
  const changes = { skills: [{ name: "Tools", keywords: ["Git"] }] };
  const { page } = await edit(t, { changes });
  const git = page.locator("#skills").getByLabel("Git", { exact: true });
  assert.deepEqual(
    [await git.isChecked(), await git.isDisabled()],
    [true, true],
  );
});

test("a skill that the CV no longer holds is shown first, and removed by its button", async (t) => {
  const changes = { skills: [{ name: "Tools", keywords: ["Gone", "Git"] }] };
  const { page, sheet, saved, press } = await edit(t, { changes });
  await page.getByText(words.unknownSkills).waitFor();
  await sheet.getByText("Gone").waitFor();
  await press(`Gone: ${words.remove}`);
  await page.getByText(words.unknownSkills).waitFor({ state: "detached" });
  assert.deepEqual(keywordsOf(saved()), [["Git"]]);
});

test("a click on a skill of the sheet goes to this skill in the panel", async (t) => {
  const { page, text } = await edit(t);
  await text("sections[0].items[1].keywords[1]").click();
  const skills = page.locator("#skills");
  const box = skills.getByLabel("PostgreSQL", { exact: true });
  await box.and(page.locator(":focus")).waitFor();
  assert.equal(await page.getByText(words.ofCv).isVisible(), false);
  await text("sections[0].items[1].name").click();
  const group = skills.getByRole("button", {
    name: `Tools: ${words.leaveGroup}`,
  });
  await group.and(page.locator(":focus")).waitFor();
  await text("sections[0].title").click();
  await page.getByText(words.ofCv).waitFor();
});
