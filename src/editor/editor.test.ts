import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";
import { openChrome } from "../adapters/chrome.ts";
import { servePage } from "../adapters/page-server.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import { editorCalls } from "../core/cv/edit/calls.ts";
import { openMeasurer } from "../core/cv/edit/measurer.ts";
import { openSession } from "../core/cv/edit/session.ts";
import { exampleCv } from "../core/cv/example.ts";
import type { Cv, Section } from "../core/cv/format.ts";
import { writePage } from "../core/cv/page.ts";
import { succeed } from "../core/result.ts";
import {
  editorWords as words,
  editProblem,
  exportReport,
  pageReport,
} from "../messages/en.ts";
import { loadDefaultTheme } from "../testing/default-theme.ts";
import { memoryDisk } from "../testing/memory-disk.ts";

const theme = await loadDefaultTheme();
const folder = fileURLToPath(new URL("page", import.meta.url));
const path = "/data/cvs/web.json";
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

/** The editor in a real Chrome, with a disk in memory. */
async function edit(t: TestContext, cv: Cv = exampleCv) {
  const disk = memoryDisk({ [path]: JSON.stringify(cv) });
  const store = { disk, paths: dataPaths("/data", "linux") };
  const session = await openSession("web", store);
  assert.ok(session.ok);
  const calls = editorCalls({
    ...{ session: session.value, theme, words, describe: editProblem },
    measurer: (await openMeasurer(theme, openEngine)) ?? assert.fail(),
    exportCv: () => Promise.resolve(succeed("/data/exports/CV.pdf")),
    describePage: pageReport,
    describeExport: exportReport,
  });
  const server = await servePage({ folder, calls });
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
    saved: () => JSON.parse(String(disk.files.get(path))) as Cv,
    text: (field: string) => sheet.locator(`[data-field="${field}"]`),
    state: (text: string) =>
      page
        .locator("#state", { hasText: new RegExp(`^${RegExp.escape(text)}$`) })
        .waitFor({ timeout: 5000 }),
  };
}

/** Waits until this holds, and no more than some seconds. */
async function until(isTrue: () => boolean, what: string) {
  for (let count = 0; !isTrue(); count++) {
    assert.ok(count < 100, what);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Selects the first word of the text that has the focus. */
async function selectFirstWord(page: Page) {
  await page.keyboard.press("Home");
  await page.keyboard.press("Control+Shift+ArrowRight");
}

const line = "sections[1].items[0].highlights[1]";
const linesOf = (cv: Cv) =>
  cv.sections.flatMap((it) =>
    it.type === "work" ? (it.items[0]?.highlights ?? []) : [],
  );

test("what is typed is in the file, and the secret is not in the address bar", async (t) => {
  const { page, text, saved, state } = await edit(t);
  assert.equal(new URL(page.url()).hash, "");
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and tester ");
  await until(
    () => saved().basics.label === "Web developer and tester",
    "typed",
  );
  await state(words.saved);
  await page.reload();
  await text("basics.label").waitFor();
  assert.equal(await text("basics.label").innerText(), saved().basics.label);
});

test("bold is put and taken off, by the button and by the keyboard", async (t) => {
  const { page, text, saved } = await edit(t);
  await text(line).click();
  await selectFirstWord(page);
  await page.click("#bold");
  const bold = [
    { bold: "Wrote" },
    " the end-to-end tests of the customer area",
  ];
  const isBold = () =>
    JSON.stringify(linesOf(saved())[1]) === JSON.stringify(bold);
  await until(isBold, "bold by the button");
  await selectFirstWord(page);
  await page.keyboard.press("Control+b");
  await until(() => !isBold(), "no longer bold");
  assert.deepEqual(saved(), exampleCv);

  await text("basics.label").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("Tester");
  await until(() => saved().basics.label === "Tester", "a label has no bold");
});

test("Enter adds a line, Shift+Enter breaks it, and Backspace removes an empty one", async (t) => {
  const { page, text, saved } = await edit(t);
  await text(line).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("One");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await until(() => linesOf(saved()).length === 3, "a third line");
  await until(
    () =>
      JSON.stringify(linesOf(saved())[2]) ===
      JSON.stringify(["One", { break: true }, "two"]),
    "a break",
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await until(() => linesOf(saved()).length === 2, "an empty line is not kept");
  await page.keyboard.press("Backspace");
  await text("sections[1].items[0].highlights[2]").waitFor({
    state: "detached",
  });
  assert.deepEqual(saved(), exampleCv);
  await page.keyboard.type("x");
  await until(() => linesOf(saved())[1] !== linesOf(exampleCv)[1], "the caret");
});

test("only the words are pasted, and Enter elsewhere leaves the text", async (t) => {
  const { page, text, saved } = await edit(t);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.evaluate(`{
    const { contentDocument } = document.querySelector("#frame");
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", " and\\n\\ttester");
    clipboardData.setData("text/html", "<h1>and tester</h1>");
    contentDocument.activeElement.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
    );
  }`);
  await page.keyboard.press("Enter");
  await until(
    () => saved().basics.label === "Web developer and tester",
    "pasted",
  );
  const focused =
    'document.querySelector("#frame").contentDocument.activeElement.tagName';
  assert.equal(await page.evaluate(focused), "BODY");
});

test("Ctrl+Z takes back the typing in a text, and the last action elsewhere", async (t) => {
  const { page, text, saved } = await edit(t);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type("s");
  await until(() => saved().basics.label === "Web developers", "typed");
  await page.keyboard.press("Control+z");
  await until(() => saved().basics.label === "Web developer", "typing undone");
  await page.keyboard.type("!");
  await until(() => saved().basics.label === "Web developer!", "typed again");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await until(() => saved().basics.label === "Web developer", "action undone");
  await page.click("#redo");
  await until(() => saved().basics.label === "Web developer!", "redone");
  await text("basics.label").getByText("Web developer!").waitFor();
});

test("a required text that is empty is shown, and the file keeps the last one", async (t) => {
  const { page, text, saved, state } = await edit(t);
  await text("basics.label").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await state(words.notSaved);
  assert.equal(saved().basics.label, "Web developer");
  assert.equal(await text("basics.label").getAttribute("data-wrong"), "");
  await text("basics.firstName").click();
  await page.locator("#problem button").click();
  await page.keyboard.type("Tester");
  await state(words.saved);
  assert.equal(saved().basics.label, "Tester");
});

test("a file changed elsewhere asks which version to keep", async (t) => {
  const { disk, page, text, saved, state } = await edit(t);
  const other = { ...exampleCv, scale: 0.9 };
  const changeElsewhere = async () => {
    disk.files.set(path, JSON.stringify(other));
    await text("basics.label").click();
    await page.keyboard.type("x");
    await state(words.notSaved);
    assert.deepEqual(saved(), other);
  };
  await changeElsewhere();
  await page.getByText(words.take).click();
  await state(words.saved);
  await text("basics.label")
    .getByText("Web developer", { exact: true })
    .waitFor();
  await page.click("#undo");
  await until(() => saved().scale === 1, "undone");
  await changeElsewhere();
  await page.getByText(words.keep).click();
  await until(() => saved().scale === 1, "kept");
});

test("the click that brings the window back is not lost", async (t) => {
  const { disk, page, text, saved, state } = await edit(t);
  disk.files.set(path, JSON.stringify({ ...exampleCv, scale: 0.9 }));
  await text("basics.label").click();
  await state(words.notSaved);
  await page.getByText(words.keep).hover();
  await page.mouse.down();
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await state(words.notSaved);
  await page.mouse.up();
  await state(words.saved);
  assert.equal(saved().scale, 1);
});

test("each line is where the PDF has it", async (t) => {
  const label = "A very long job title";
  const long = "w".repeat(150);
  const cv: Cv = {
    ...exampleCv,
    basics: {
      ...{ ...exampleCv.basics, label },
      summary: { title: "Profile", text: `One ${long} and some more words` },
    },
  };
  const { page } = await edit(t, cv);
  const boxes = await (await engine.open(writePage(cv, theme).html)).measure(1);
  const seen = await page.evaluate<[number, number, number][]>(`(() => {
    const { contentDocument: page } = document.querySelector("#frame");
    const texts = page.createTreeWalker(page.querySelector(".cv"), 4);
    const boxes = [];
    while (texts.nextNode()) {
      if (texts.currentNode.data.trim() === "") continue;
      const range = page.createRange();
      range.selectNodeContents(texts.currentNode);
      for (const { left, top, right } of range.getClientRects())
        boxes.push([left, top, right].map((it) => it * 0.75));
    }
    return boxes;
  })()`);
  assert.equal(seen.length, boxes.length);
  boxes.forEach(({ left, top, right }, index) => {
    const [x = 0, y = 0, end = 0] = seen[index] ?? [];
    const gap = Math.max(
      ...[x - left, y - top, end - right].map((it) => Math.abs(it)),
    );
    assert.ok(gap < 0.1, `line ${String(index)} is ${String(gap)} pt away`);
  });
});

test("once the program is stopped, the page says that nothing is saved any more", async (t) => {
  const { page, server, text, state } = await edit(t);
  await server.close();
  await text("basics.label").click();
  await page.keyboard.type("x");
  await state(words.stopped);
  assert.match(await text("basics.label").innerText(), /x/u);
});

test("no text of the page is missing", async (t) => {
  const { page } = await edit(t);
  assert.doesNotMatch(await page.locator("body").innerText(), /undefined/u);
  assert.equal(await page.title(), words.title);
});

type PartOf<T extends Section["type"]> = Extract<Section, { type: T }>;

function partOf<T extends Section["type"]>(cv: Cv, type: T): PartOf<T> {
  const found = cv.sections.find((it) => it.type === type);
  return (found as PartOf<T> | undefined) ?? assert.fail(type);
}

const nameOf = (key: string) => words.names[key] ?? assert.fail(key);

test("the buttons beside an item move it, add one after it and remove it", async (t) => {
  const { page, sheet, text, saved } = await edit(t);
  const press = (name: string) =>
    page.locator("#tools").getByRole("button", { name, exact: true }).click();
  const jobs = () => partOf(saved(), "work").items.map(({ name }) => name);
  const [first, second] = jobs();
  await text("sections[1].items[1].position").hover();
  await press(words.up);
  await until(() => jobs()[0] === second, "moved");
  await text("sections[1].items[0].position").hover();
  await press(words.add);
  await sheet.locator(":focus").waitFor();
  await page.keyboard.type("2019");
  await text("sections[1].items[1].position").click();
  await page.keyboard.type("Tester");
  await until(() => jobs().length === 3, "added");
  const [, added] = partOf(saved(), "work").items;
  assert.deepEqual(added, { dates: "2019", position: "Tester" });
  await text("basics.label").hover();
  await text("sections[1].items[1].position").hover();
  await press(words.remove);
  await until(() => jobs().length === 2, "removed");
  assert.deepEqual(jobs(), [second, first]);
  await page.click("#undo");
  await until(() => jobs().length === 3, "back");
});

test("the keyboard moves an item too, from the sheet and from the panel", async (t) => {
  const { page, text, saved, state } = await edit(t);
  const [first] = linesOf(exampleCv);
  const second = "Wrote the end-to-end tests of the customer area";
  const isNow = (...lines: unknown[]) =>
    until(
      () => JSON.stringify(linesOf(saved())) === JSON.stringify(lines),
      JSON.stringify(lines),
    );
  await text(line).click();
  await page.keyboard.press("Alt+ArrowUp");
  await isNow(second, first);
  await page.keyboard.type("!");
  await isNow(`${second}!`, first);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  await isNow(first, `${second}!`);
  await state(words.saved);
  await page.keyboard.press("Enter");
  await isNow(`${second}!`, first);
});

test("the panel holds what the sheet does not show", async (t) => {
  const { page, text, saved, state } = await edit(t);
  const project = () => partOf(saved(), "projects").items[0];
  await text("sections[2].items[0].name").click();
  const address = page.getByLabel(nameOf("url"));
  await address.fill("https://atlas.example.com/new");
  await address.press("Tab");
  await until(() => project()?.url?.endsWith("/new") === true, "an address");
  await address.fill("not an address");
  await address.press("Tab");
  await state(words.notSaved);
  await text("basics.label").click();
  await page.locator("#problem button").click();
  await address.and(page.locator(":focus")).waitFor();
  await address.fill("");
  await address.press("Tab");
  await until(() => project()?.url === undefined, "no address");

  await text("basics.contacts[0].text").click();
  await page.getByLabel(nameOf("type")).selectOption("phone");
  await until(() => saved().basics.contacts[0]?.type === "phone", "a type");
});

test("a field or a part that is missing can be added", async (t) => {
  const { page, text, saved } = await edit(t);
  await text("sections[1].items[1].position").click();
  await page.getByText(`+ ${nameOf("location")}`).click();
  await page.keyboard.type("Example City");
  await until(
    () => partOf(saved(), "work").items[1]?.location === "Example City",
    "a location",
  );
  await text("basics.summary.title").click();
  await page.locator("#selected").getByLabel(words.remove).click();
  await until(() => saved().basics.summary === undefined, "no profile");

  await text("sections[6].title").click();
  await page.locator("#selected").getByLabel(words.remove).click();
  await until(() => saved().sections.length === 7, "no interests");
  await page.getByText(`+ ${words.parts.interests}`).click();
  await page.keyboard.type("Hobbies");
  await text("sections[7].items[0].name").click();
  await page.keyboard.type("Chess");
  await until(() => saved().sections.length === 8, "a part");
  assert.deepEqual(saved().sections[7], {
    ...{ type: "interests", title: "Hobbies", items: [{ name: "Chess" }] },
  });
});

test("an education moves in its column, and can change it", async (t) => {
  const items = [1, 2, 1].map((column, index) => ({
    studyType: `Degree ${String(index)}`,
    column: column as 1 | 2,
  }));
  const education = { type: "education", title: "Education", items } as const;
  const { page, text, saved, state } = await edit(t, {
    ...{ ...exampleCv, sections: [{ ...education, items: [...items] }] },
  });
  const now = () => partOf(saved(), "education").items;
  const [first, second, third] = items;
  await text("sections[0].items[0].studyType").click();
  await page.keyboard.press("Alt+ArrowDown");
  await until(() => now()[2]?.studyType === "Degree 0", "moved");
  assert.deepEqual(now(), [second, third, first]);
  await state(words.saved);
  await page.getByLabel(nameOf("column")).selectOption("2");
  await until(() => now()[2]?.column === 2, "the other column");
});

test("the language of the CV and the title of its contacts are in the panel", async (t) => {
  const { page, saved } = await edit(t);
  const language = page.locator("#document").getByLabel(nameOf("language"));
  await language.fill("fr");
  await language.press("Enter");
  await until(() => saved().language === "fr", "a language");
  const title = page.getByLabel(nameOf("contactsTitle"), { exact: true });
  await title.fill("Contact");
  await title.press("Enter");
  await until(() => saved().basics.contactsTitle === "Contact", "a title");
  await title.fill("");
  await title.press("Enter");
  await until(() => saved().basics.contactsTitle === undefined, "no title");
});

test("the answer of the program does not change what is selected in the panel", async (t) => {
  const { page, saved, state } = await edit(t);
  const title = page.getByLabel(nameOf("contactsTitle"), { exact: true });
  await title.fill("Contact");
  // The whole text of the field before is selected, as for anybody who uses this key.
  await page.keyboard.press("Shift+Tab");
  await state(words.saved);
  await page.keyboard.type("fr");
  await page.keyboard.press("Enter");
  await state(words.saved);
  assert.equal(saved().basics.contactsTitle, "Contact");
  assert.equal(saved().language, "fr");
});

test("the page says whether the text fits, and one button makes it fit", async (t) => {
  const lines = Array.from({ length: 20 }, (_, it) => `Line ${String(it)}`);
  const other = { type: "other", title: "Other", lines } as const;
  const sections = exampleCv.sections.map((it) =>
    it.type === "other" ? { ...other, lines: [...lines] } : it,
  );
  const { page, saved } = await edit(t, { ...exampleCv, sections });
  const says = (text: string) =>
    page.locator("#length", { hasText: text }).waitFor({ timeout: 8000 });
  await says("does not fit");
  await page.click("#fit");
  await says(pageReport(null));
  assert.ok(saved().scale < 1);
  assert.equal(
    await page.locator("#percent").innerText(),
    `${String(Math.round(saved().scale * 100))} %`,
  );
});

test("the size changes by one hundredth, and Undo brings it back", async (t) => {
  const { page, saved } = await edit(t);
  await page.locator("#size").focus();
  await page.keyboard.press("ArrowLeft");
  await until(() => saved().scale === 0.99, "smaller");
  await page.click("#undo");
  await until(() => saved().scale === 1, "back");
  await page.locator("#percent", { hasText: "100 %" }).waitFor();
});

test("the export says where the PDF is, or what is wrong", async (t) => {
  const { page, text, state } = await edit(t);
  const exported = page.locator("#exported");
  await page.click("#export");
  await exported.getByText("/data/exports/CV.pdf").waitFor();
  await text("basics.label").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.click("#export");
  await exported.getByRole("button", { name: nameOf("label") }).click();
  await page.keyboard.type("Tester");
  await state(words.saved);
});
