import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";
import { openChrome } from "../adapters/chrome.ts";
import { servePage } from "../adapters/page-server.ts";
import { exampleCv } from "../core/cv/example.ts";
import type { Cv } from "../core/cv/format.ts";
import { writePage } from "../core/cv/page.ts";
import { adaptAnyway, lettersOf } from "../core/jobs/adapt-cv.ts";
import type { Application, Changes } from "../core/jobs/application.ts";
import { succeed } from "../core/result.ts";
import {
  letterReport,
  pageReport,
  applicationWords as words,
} from "../messages/en.ts";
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

const job = "sections[1].items[0]";
const linesOf = ({ changes }: Application) =>
  (changes.sections ?? [])
    .flatMap((it) => (it.type === "work" ? it.items : []))
    .map(({ highlights = [] }) => highlights.map(lettersOf));

test("any text of the sheet is written here, for this application only", async (t) => {
  const { disk, page, text, sheet, saved, state } = await edit(t);
  const before = disk.files.get(cvPath);
  await page.getByText(words.ofApplication).waitFor();
  assert.equal(await page.locator("#cv").innerText(), "web");
  assert.equal(
    await sheet.locator("[contenteditable]").count(),
    await sheet.locator("[data-field]").count(),
  );
  await text(`${job}.position`).click();
  await page.keyboard.press("End");
  await page.keyboard.type(", mostly tests");
  await until(() => saved().changes.sections !== undefined, "a job");
  await text("basics.firstName").click();
  await page.keyboard.press("End");
  await page.keyboard.type("-Lou");
  await until(() => saved().changes.firstName === "Camille-Lou", "a name");
  await state(words.saved);
  assert.deepEqual(Object.keys(saved().changes), ["firstName", "sections"]);
  assert.equal(disk.files.get(cvPath), before);
});

test("lines and parts are added, moved and removed as in a CV", async (t) => {
  const { page, text, sheet, saved, press } = await edit(t);
  await text(`${job}.highlights[0]`).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await text(`${job}.highlights[1]`).and(sheet.locator(":focus")).waitFor();
  await page.keyboard.type("Invented line");
  await until(() => linesOf(saved())[0]?.[1] === "Invented line", "added");
  await page.keyboard.press("Alt+ArrowUp");
  await until(() => linesOf(saved())[0]?.[0] === "Invented line", "moved");
  await text(`${job}.highlights[0]`)
    .and(sheet.locator(":focus", { hasText: "Invented line" }))
    .waitFor();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await until(() => linesOf(saved()).length === 0, "the same as in the CV");
  await text("sections[1].items[1].position").hover();
  await page.locator("#tools").getByTitle(words.remove).click();
  await until(() => linesOf(saved()).length === 1, "without an experience");

  await text("sections[2].title").click();
  const part = page.locator("#selected .row", {
    hasText: words.parts.projects,
  });
  await part.getByRole("button", { name: words.remove }).click();
  await until(() => saved().changes.order?.length === 7, "without a part");
  await press(`+ ${words.parts.projects}`);
  await sheet.locator(":focus").waitFor();
  await page.keyboard.type("My work");
  await text("sections[7].items[0].name").click();
  await page.keyboard.type("Invented Map");
  const isOwn = ({ title }: { title: string }) => title === "My work";
  await until(
    () => saved().changes.sections?.some(isOwn) === true,
    "a part of its own",
  );
});

test("the panel has what the sheet does not show, except what belongs to the CV", async (t) => {
  const { page, text, saved } = await edit(t);
  const named = (name: string) =>
    page.locator("#panel").getByLabel(name, { exact: true });
  await text("sections[2].items[0].name").click();
  await named("Link").fill("https://map.example.com/");
  await named("Link").press("Tab");
  await until(
    () => saved().changes.sections?.[0]?.type === "projects",
    "a link",
  );
  assert.match(JSON.stringify(saved().changes), /map\.example\.com/u);
  assert.equal(await named("Title of the contacts").count(), 1);
  assert.equal(await named("Language").count(), 0);
});

test("the buttons of a line leave with its tab", async (t) => {
  const { page, text } = await edit(t);
  await text(`${job}.highlights[0]`).hover();
  await page.locator("#tools").waitFor();
  await openTab(page, words.letterTab);
  await page.locator("#tools").waitFor({ state: "hidden" });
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

test("each line is where the PDF has it", async (t) => {
  const long = `One ${"w".repeat(150)} and some more words`;
  const changes = {
    ...{ label: "A very long job title", scale: 0.95 },
    summary: { title: "Profile", text: long },
  };
  const { page, sheet } = await edit(t, { changes });
  await sheet.locator("[data-changed]").nth(1).waitFor();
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
  await page.click("#undo");
  await until(() => saved().changes.skills?.length === 2, "undone");
});

test("the last skill can be left out, and brings its part back", async (t) => {
  const changes = { skills: [{ name: "Tools", keywords: ["Git"] }] };
  const { page, sheet, saved } = await edit(t, { changes });
  const git = page.locator("#skills").getByLabel("Git", { exact: true });
  await git.click();
  await until(() => saved().changes.order?.length === 7, "without its part");
  assert.equal(await sheet.locator(".cv-keyword").count(), 0);
  assert.equal(await git.isChecked(), false);
  await git.click();
  await until(() => keywordsOf(saved())?.[0]?.join() === "Git", "it is back");
  assert.equal(saved().changes.order, undefined);
});

const addedTo = ({ changes }: Application) =>
  (changes.added ?? []).map(lettersOf).join();

test("a refused skill is shown first, and its buttons keep it or remove it", async (t) => {
  const changes = {
    skills: [{ name: "Tools", keywords: ["Gone", "Lost", "Git"] }],
  };
  const { page, sheet, saved, press } = await edit(t, { changes });
  await page.getByText(words.unknownSkills).waitFor();
  await sheet.getByText("Gone").waitFor();
  await press(`Gone: ${words.remove}`);
  await until(() => keywordsOf(saved())?.[0]?.join() === "Lost,Git", "removed");
  await press(`Lost: ${words.keepSkill}`);
  await page.getByText(words.unknownSkills).waitFor({ state: "detached" });
  await until(() => addedTo(saved()) === "Lost", "kept");
  await page.locator("#skills").getByText(words.notInCv).waitFor();
});

test("skills are added one after the other with the keyboard, and a group too", async (t) => {
  const { page, sheet, saved, press, disk } = await edit(t);
  const before = disk.files.get(cvPath);
  const skills = page.locator("#skills");
  const field = skills.getByLabel(`Tools: ${words.addSkill}`, { exact: true });
  await field.fill("Invented Tool");
  await field.press("Enter");
  await sheet.getByText("Invented Tool", { exact: true }).waitFor();
  await field.and(page.locator(":focus")).waitFor();
  assert.equal(await field.inputValue(), "");
  await page.keyboard.type("Another Tool");
  await page.keyboard.press("Enter");
  await until(() => saved().changes.added?.length === 2, "two skills");
  await skills.getByText(words.notInCv).nth(1).waitFor();
  await press(`Another Tool: ${words.remove}`);
  await until(() => addedTo(saved()) === "Invented Tool", "one");

  await skills.getByLabel(words.groupName, { exact: true }).fill("Methods");
  await skills.getByLabel(words.firstSkill, { exact: true }).fill("Pairing");
  await press(words.addGroup);
  await until(() => saved().changes.skills?.length === 3, "a group");
  assert.deepEqual(saved().changes.skills?.at(-1), {
    ...{ name: "Methods", keywords: ["Pairing"] },
  });
  assert.equal(disk.files.get(cvPath), before);
});

test("what is typed in the panel stays there when the list changes", async (t) => {
  const { page, saved } = await edit(t);
  const skills = page.locator("#skills");
  const field = skills.getByLabel(`Tools: ${words.addSkill}`, { exact: true });
  await field.fill("Inven");
  await skills.getByLabel("Git", { exact: true }).click();
  await until(() => saved().changes.skills !== undefined, "left out");
  await skills.locator("input:not(:checked)").first().waitFor();
  assert.equal(await field.inputValue(), "Inven");
});

test("a skill that is written on the sheet is one that the person adds", async (t) => {
  const { page, text, saved } = await edit(t);
  await text("sections[0].items[1].keywords[1]").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and more");
  await until(() => addedTo(saved()) === "PostgreSQL and more", "added");
  const skills = page.locator("#skills");
  await skills.getByText(words.notInCv).waitFor();
  const own = skills.getByLabel("PostgreSQL", { exact: true });
  assert.equal(await own.isChecked(), false);
});

const letterPath = `${source}/letter.txt`;
const offerPath = `${source}/offer.md`;

const openTab = (page: Page, name: string) =>
  page.locator("#tabs").getByRole("button", { name, exact: true }).click();

test("the letter is saved as it is written, with its own history", async (t) => {
  const { disk, page, text, saved, state, press } = await edit(t);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await openTab(page, words.letterTab);
  await state(words.saved);
  assert.equal(disk.files.has(letterPath), false);
  await page.locator("#text").click();
  await page.keyboard.type("Dear team,");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Hello");
  await until(
    () => disk.files.get(letterPath) === "Dear team,\nHello",
    "a letter",
  );
  await page.locator("#count").getByText(letterReport(3, 300)).waitFor();
  await state(words.saved);
  await page.keyboard.press("Control+z");
  await until(() => disk.files.get(letterPath) !== "Dear team,\nHello", "back");
  await page.click("#redo");
  await until(
    () => disk.files.get(letterPath) === "Dear team,\nHello",
    "again",
  );
  assert.equal(saved().changes.label, "Web developer!");
  // An export does not wait for the next pause.
  await state(words.saved);
  await page.locator("#text").press("Control+End");
  await page.keyboard.type(" you");
  await press(words.export);
  await page.locator("#exported").getByText("/data/exports/CV.pdf").waitFor();
  assert.equal(disk.files.get(letterPath), "Dear team,\nHello you");
  await page.reload();
  await openTab(page, words.letterTab);
  assert.equal(
    await page.locator("#text").inputValue(),
    "Dear team,\nHello you",
  );
});

test("one button copies the letter, or selects it when the browser refuses", async (t) => {
  const files = { [letterPath]: "Dear team" };
  const { page } = await edit(t, { files });
  await openTab(page, words.letterTab);
  // The clipboard of the developer is left alone.
  await page.evaluate(`navigator.clipboard.writeText = (text) => {
    window.copied = text;
    return Promise.resolve();
  }`);
  await page.click("#copy");
  await page.getByText(words.copied, { exact: true }).waitFor();
  assert.equal(await page.evaluate("window.copied"), "Dear team");
  await page.evaluate(
    "navigator.clipboard.writeText = () => Promise.reject(new Error())",
  );
  await page.click("#copy");
  await page.getByText(words.notCopied).waitFor();
  assert.equal(await page.evaluate("getSelection().toString()"), "Dear team");
  await page.locator("#text").fill("");
  await page.locator("#copy:disabled").waitFor();
});

test("the offer is shown as text, whatever it holds", async (t) => {
  const offer = `# The job\n\n<img src="x" onerror="document.title = 'run'">`;
  const { page } = await edit(t, { files: { [offerPath]: offer } });
  await openTab(page, words.offerTab);
  assert.equal(await page.locator("#description").innerText(), offer);
  assert.equal(await page.locator("#offer img").count(), 0);
  const link = page.getByRole("link", { name: words.openOffer });
  assert.deepEqual(
    [await link.getAttribute("href"), await link.getAttribute("rel")],
    ["https://jobs.example.com/42", "noopener noreferrer"],
  );
  assert.equal(await page.title(), words.title);
  for (const id of ["#undo", "#redo", "#bold"]) {
    assert.ok(await page.locator(id).isDisabled());
  }
});

test("an application without an offer nor an address says it", async (t) => {
  const { url, ...offer } = exampleApplication.offer;
  assert.ok(url);
  const files = {
    [path]: JSON.stringify({ ...exampleApplication, offer }),
  };
  const { page } = await edit(t, { files });
  await openTab(page, words.offerTab);
  await page.getByText(words.noOffer).waitFor();
  assert.equal(await page.getByRole("link").count(), 0);
});

test("a letter changed elsewhere asks which one to keep, and the CV is saved meanwhile", async (t) => {
  const files = { [letterPath]: "Mine" };
  const { disk, page, text, saved, state, press } = await edit(t, { files });
  disk.files.set(letterPath, "From Claude");
  await openTab(page, words.letterTab);
  await page.locator("#text").press("Control+End");
  await page.keyboard.type(" too");
  await state(words.notSaved);
  await page.locator("#problem").getByText("letter.txt").waitFor();
  await openTab(page, words.cvTab);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await until(() => saved().changes.label === "Web developer!", "the title");
  assert.equal(disk.files.get(letterPath), "From Claude");
  await press(words.take);
  await state(words.saved);
  await openTab(page, words.letterTab);
  assert.equal(await page.locator("#text").inputValue(), "From Claude");
  await page.click("#undo");
  await until(() => disk.files.get(letterPath) === "Mine too", "undone");
});

test("a text of the CV is changed in the CV, and the way back shows it", async (t) => {
  const { disk, page, text, saved, state, press } = await edit(t);
  const field = "sections[1].items[0].position";
  await text(field).click();
  await press(words.openCv);
  await page.getByText(words.shared).waitFor();
  assert.equal(await page.locator("#export").isVisible(), false);
  await text(field)
    .and(page.frameLocator("#frame").locator(":focus"))
    .waitFor();
  await page.keyboard.type(" again");
  await press(words.back);
  await text(field)
    .getByText(/ again$/u)
    .waitFor();
  await state(words.saved);
  assert.match(String(disk.files.get(cvPath)), / again"/u);
  assert.deepEqual(saved().changes, {});
});

test("a CV that waits for a text lets go back, and its last right version is shown", async (t) => {
  const { page, text, state, press } = await edit(t);
  await press(words.openCv);
  await text("basics.firstName").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await state(words.notSaved);
  await press(words.back);
  await page.locator("#tabs").waitFor();
  const { firstName } = exampleCv.basics;
  await text("basics.firstName").getByText(firstName).waitFor();
  await press(words.export);
  await page.locator('#exported[data-state="wrong"]').waitFor();
});

test("a CV that cannot be read is not opened", async (t) => {
  const { disk, page, press } = await edit(t);
  disk.files.set(cvPath, "{");
  await press(words.openCv);
  await page.locator("#problem").getByText("valid JSON").waitFor();
  assert.equal(new URL(page.url()).pathname, "/application.html");
});

test("one button puts an added skill in the CV, where every application finds it", async (t) => {
  const changes: Changes = {
    skills: [{ name: "Tools", keywords: ["Git", "Invented Tool"] }],
    added: ["Invented Tool"],
  };
  const { disk, page, press, saved } = await edit(t, { changes });
  const skills = page.locator("#skills");
  await skills.getByText(words.notInCv).waitFor();
  await press(`Invented Tool: ${words.shareSkill}`);
  const box = skills.getByLabel("Invented Tool", { exact: true });
  await box.waitFor();
  assert.ok(await box.isChecked());
  assert.equal(await skills.getByText(words.notInCv).count(), 0);
  assert.match(String(disk.files.get(cvPath)), /"Invented Tool"/u);
  assert.deepEqual(saved().changes, changes);
});

test("without skills in the CV, none can be put there", async (t) => {
  const sections = exampleCv.sections.filter(({ type }) => type !== "skills");
  const changes: Changes = {
    sections: [{ type: "skills", title: "Skills", items: [{ name: "Git" }] }],
    added: ["Git"],
  };
  const cv = { ...exampleCv, sections };
  const { page } = await edit(t, { changes, cv });
  await page.locator("#skills").getByText(words.notInCv).waitFor();
  assert.equal(await page.getByText(words.shareSkill).count(), 0);
});

test("the CV opens at the text that was chosen, wherever it is here", async (t) => {
  const [, work] = exampleCv.sections;
  assert.ok(work?.type === "work");
  const changes: Changes = {
    sections: [{ ...work, items: work.items.toReversed() }],
  };
  const { page, text, press } = await edit(t, { changes });
  await text(`${job}.position`).click();
  await press(words.openCv);
  await page.getByText(words.shared).waitFor();
  await text("sections[1].items[1].position")
    .and(page.frameLocator("#frame").locator(":focus"))
    .waitFor();
});

const jobs = exampleCv.sections.find((it) => it.type === "work");
assert.ok(jobs);
const [firstJob, ...otherJobs] = jobs.items;
assert.ok(firstJob);
/** A title, a line that is written in another way, and a new line. */
const adapted: Changes = {
  label: "Tester",
  sections: [
    {
      ...jobs,
      items: [
        {
          ...firstJob,
          highlights: [
            "Cut the build from 12 to 3 minutes",
            ...(firstJob.highlights ?? []).slice(1),
            "Invented line",
          ],
        },
        ...otherJobs,
      ],
    },
  ],
};
const reworded = `${job}.highlights[0]`;

test("what differs is highlighted, and the mouse shows the text of the CV", async (t) => {
  const { page, sheet, text } = await edit(t, { changes: adapted });
  await sheet.locator("[data-changed]").nth(2).waitFor();
  assert.equal(await sheet.locator("[data-changed]").count(), 3);
  const bubble = page.locator("#bubble");
  assert.equal(await bubble.isVisible(), false);
  await text(reworded).hover();
  await bubble.getByText(words.inYourCv).waitFor();
  assert.equal(await bubble.locator("strong").innerText(), "12 to 3 minutes");
  assert.match(await bubble.innerText(), /on every branch/u);
  await text(`${job}.highlights[2]`).hover();
  await bubble.getByText(words.notInCv).waitFor();
  await text("basics.firstName").hover();
  await bubble.waitFor({ state: "hidden" });
});

test("the text of the CV leaves when somebody writes, and with the tab", async (t) => {
  const { page, sheet, text } = await edit(t, { changes: adapted });
  const bubble = page.locator("#bubble");
  await text("basics.label").click();
  await bubble.waitFor();
  await page.keyboard.type("x");
  await bubble.waitFor({ state: "hidden" });
  await text("basics.firstName").click();
  await page.keyboard.press("End");
  await page.keyboard.type("-Lou");
  await sheet.locator("[data-changed]", { hasText: "-Lou" }).waitFor();
  await text(reworded).hover();
  await bubble.waitFor();
  await openTab(page, words.letterTab);
  await bubble.waitFor({ state: "hidden" });
});

test("the panel shows the text of the CV too, and one button takes it", async (t) => {
  const { page, text, saved, press } = await edit(t, { changes: adapted });
  const here = page.locator("#here");
  await text("basics.firstName").click();
  assert.equal(await here.isVisible(), false);
  await text(reworded).click();
  await here.getByText(/on every branch/u).waitFor();
  await press(words.restore);
  await here.waitFor({ state: "hidden" });
  await until(
    () => linesOf(saved())[0]?.[0]?.includes("every branch") === true,
    "the line of the CV",
  );
  assert.equal(saved().changes.label, "Tester");
  await text(`${job}.highlights[2]`).click();
  await here.getByText(words.notInCv).waitFor();
  assert.equal(await here.getByRole("button").count(), 0);
});

test("one button goes from a change to the next, and starts again", async (t) => {
  const { page, sheet, press } = await edit(t, { changes: adapted });
  const isOn = (field: string) =>
    sheet
      .locator(`[data-field="${field}"]`)
      .and(sheet.locator(":focus"))
      .waitFor();
  await openTab(page, words.offerTab);
  for (const field of [
    ...["basics.label", reworded, `${job}.highlights[2]`, "basics.label"],
  ]) {
    await press(words.nextChange);
    await isOn(field);
  }
});

test("the highlight can be hidden, and nothing else changes", async (t) => {
  const { page, text, press, disk } = await edit(t, { changes: adapted });
  const before = [...disk.files];
  // The theme may give a colour to this text: the highlight is over it, and does not replace it.
  const colour = () =>
    page.evaluate(`{
      const sheet = document.querySelector("#frame").contentDocument;
      const label = sheet.querySelector('[data-field="basics.label"]');
      getComputedStyle(label).backgroundImage;
    }`);
  const none = "none";
  await page.locator("#next").waitFor();
  assert.notEqual(await colour(), none);
  const box = page.locator("#panel").getByLabel(words.showMarks);
  await box.click();
  assert.equal(await colour(), none);
  await text(reworded).hover();
  assert.equal(await page.locator("#bubble").isVisible(), false);
  await press(words.nextChange);
  await box.click();
  assert.notEqual(await colour(), none);
  assert.deepEqual([...disk.files], before);
});

test("what was left out is listed, and goes back where it was", async (t) => {
  const [, second = assert.fail()] = firstJob.highlights ?? [];
  const highlights = [firstJob.highlights?.[0] ?? assert.fail()];
  const changes: Changes = {
    order: exampleCv.sections
      .map(({ type }) => type)
      .filter((type) => type !== "projects"),
    sections: [{ ...jobs, items: [{ ...firstJob, highlights }, ...otherJobs] }],
  };
  const { page, text, saved, press } = await edit(t, { changes });
  const left = page.locator("#left");
  await left.getByText(words.leftOut).waitFor();
  await press(`${lettersOf(second)}: ${words.putBack}`);
  await text(`${job}.highlights[1]`).waitFor();
  await until(() => saved().changes.sections === undefined, "the line");
  await press(`Projects: ${words.putBack}`);
  await left.waitFor({ state: "hidden" });
  await until(() => Object.keys(saved().changes).length === 0, "the part");
  assert.equal(await page.locator("#differences").isVisible(), false);
});

test("a part where only the order changed says so", async (t) => {
  const changes: Changes = {
    sections: [{ ...jobs, items: jobs.items.toReversed() }],
  };
  const { page, sheet } = await edit(t, { changes });
  await page.locator("#restore").getByText(words.onlyMoved).waitFor();
  assert.equal(await sheet.locator("[data-changed]").count(), 0);
});
