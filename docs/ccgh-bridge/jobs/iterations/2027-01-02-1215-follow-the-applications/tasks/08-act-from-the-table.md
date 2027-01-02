---
title: Act from the table
order: 8
issue: 149
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.005Z
---

# Act from the table

The table now changes what it shows. A menu adds a step, with **Undo**. A note is written in its row and saved as the person types. The
details correct the company, the job, the link and the dates, remove a step, open the offer, or move the application to the trash. A form
adds an application that was sent without Claude. The trash is listed under the table. When Claude changed the same thing meanwhile, nothing
is replaced: the page says it, and keeps what was typed.

**Files**

- Create: `src/editor/page/note.js`, `src/editor/page/details.js`, `src/editor/page/adding.js`
- Modify: `src/editor/page/dashboard.html`, `src/editor/page/dashboard.css`, `src/editor/page/dashboard.js`, `src/editor/page/row.js`,
  `src/editor/page/choice.js`, `src/editor/page/panel.js`, `src/core/jobs/dashboard/view.ts`, `src/messages/en.ts`
- Test: `src/editor/dashboard.test.ts`

**Interfaces**

- Consumes: the calls `table/change`, `table/add`, `table/trash` and `table/putBack`; the page of the task before.
- Produces: `ask(name, body, receive)`, where `body` is a function called in its turn, and `receive` gets the answer before it is shown, or
  null; `say(text, undo)`; the other words of `TableWords`.

- [ ] **Write the failing test**

In `src/editor/dashboard.test.ts`, replace:

```ts
import { memoryDisk } from "../testing/memory-disk.ts";
```

with:

```ts
import { until } from "../testing/editor-page.ts";
import { memoryDisk } from "../testing/memory-disk.ts";
```

In `src/editor/dashboard.test.ts`, replace:

```ts
  const text = await row("evil").innerText();
  assert.equal(text.split(evil).length, 4);
  assert.equal(await page.locator("img, b").count(), 0);
```

with:

```ts
  const text = await row("evil").innerText();
  assert.equal(text.split(evil).length, 3);
  assert.equal(await row("evil").getByRole("textbox").inputValue(), evil);
  await row("evil").getByRole("button", { name: "Details" }).click();
  await row("evil").getByRole("button", { name: "Move to the trash" }).click();
  await page.getByText(`In the trash: ${evil}, ${evil}`).waitFor();
  assert.equal(await page.locator("img, b").count(), 0);
```

In `src/editor/dashboard.test.ts`, replace:

```ts
  assert.ok(text.includes("Ask for \u00c9lise\nat 10"));
```

with:

```ts
  const note = row("bakery").getByRole("textbox");
  assert.equal(await note.inputValue(), "Ask for \u00c9lise\nat 10");
```

In `src/editor/dashboard.test.ts`, replace:

```ts
  await row("clock").getByText("From Claude").waitFor();
```

with:

```ts
  const note = row("clock").getByRole("textbox");
  assert.equal(await note.inputValue(), "From Claude");
```

In `src/editor/dashboard.test.ts`, replace:

```ts
    row: (name: string) => page.locator(`#table tbody[data-name="${name}"]`),
```

with:

```ts
    row: (name: string) => page.locator(`#table tbody[data-name="${name}"]`),
    /** What the page says of the last action. */
    notice: page.locator("#notice"),
```

In `src/editor/dashboard.test.ts`, add at the end:

```ts
test("another step is written with the date of today, and Undo takes it back", async (t) => {
  const { row, saved, press, notice, names } = await show(t);
  const menu = row("atelier").getByRole("combobox");
  assert.equal(await menu.inputValue(), "sent");
  await menu.selectOption("interview");
  await notice.getByText(": Interview").waitFor();
  const added = { on: "2027-01-08", state: "interview" };
  assert.deepEqual(saved("atelier").steps, [...three.atelier.steps, added]);
  await row("atelier").getByText("today").waitFor();
  await press("Undo");
  await until(() => saved("atelier").steps.length === 1, "one step");
  await row("atelier").getByText("4 days").waitFor();
  assert.equal(await menu.inputValue(), "sent");
  assert.equal(await notice.isVisible(), false);
  assert.deepEqual(await names(), ["bakery", "atelier", "clock"]);
});

test("the arrows of the keyboard open the menu, and write no step on the way", async (t) => {
  const { row, page, saved } = await show(t);
  await row("atelier").getByRole("combobox").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  assert.equal(saved("atelier").steps.length, 1);
});

test("a note is written in its row, letter by letter, and removed when it is emptied", async (t) => {
  const { row, page, saved } = await show(t);
  const note = row("clock").getByRole("textbox", { name: "Note" });
  assert.equal(await note.isVisible(), false);
  await row("clock").getByRole("button", { name: "Add a note" }).click();
  await page.keyboard.type("Call on ");
  await until(() => saved("clock").note === "Call on ", "the start of a note");
  await page.keyboard.type("Monday");
  await page.keyboard.press("Enter");
  await page.keyboard.type("at 10");
  await until(() => saved("clock").note === "Call on Monday\nat 10", "a note");
  await note.fill("");
  await until(() => saved("clock").note === undefined, "no note");
  assert.deepEqual(saved("clock"), three.clock);
});

test("a row does not leave while its note is written, even if the search no longer finds it", async (t) => {
  const { row, page, saved, names } = await show(t);
  await page.getByRole("searchbox").fill("elise");
  const note = row("bakery").getByRole("textbox", { name: "Note" });
  await note.fill("Somebody else");
  await until(() => saved("bakery").note === "Somebody else", "another note");
  await page.waitForTimeout(100);
  assert.deepEqual(await names(), ["bakery"]);
  await page.keyboard.type("!");
  await until(() => saved("bakery").note === "Somebody else!", "still there");
  await page.getByRole("searchbox").fill("elise ");
  assert.deepEqual(await names(), []);
});

test("a note that Claude wrote meanwhile is not replaced without a word, and nothing typed is lost", async (t) => {
  const { row, page, disk, saved, notice } = await show(t);
  const note = row("bakery").getByRole("textbox", { name: "Note" });
  const other = { ...three.bakery, note: "From Claude" };
  await note.focus();
  disk.files.set(fileOf("bakery"), JSON.stringify(other));
  await note.fill("Mine");
  await notice.getByText("From Claude").waitFor();
  assert.equal(saved("bakery").note, "From Claude");
  assert.equal(await note.inputValue(), "Mine");
  // Now that both are known, writing goes on.
  await page.keyboard.type("!");
  await until(() => saved("bakery").note === "Mine!", "mine");
  assert.equal(await notice.isVisible(), false);
});

test("what was typed is sent before another action, and the page asks before it is lost", async (t) => {
  const { row, page, saved, server } = await show(t);
  await row("bakery").getByRole("textbox", { name: "Note" }).fill("Quick");
  await row("bakery").getByRole("combobox").selectOption("accepted");
  await until(() => saved("bakery").steps.length === 2, "two steps");
  assert.equal(saved("bakery").note, "Quick");
  await server.close();
  await row("bakery").getByRole("textbox", { name: "Note" }).fill("Lost");
  await page.locator("#state", { hasText: words.stopped }).waitFor();
  const asked = new Promise((resolve) => {
    page.once("dialog", (dialog) => {
      resolve(dialog.type());
      void dialog.dismiss();
    });
  });
  await page.evaluate("void setTimeout(() => location.reload())");
  assert.equal(await asked, "beforeunload");
});

test("the company, the job and the link are corrected in the details", async (t) => {
  const { row, page, saved, notice } = await show(t);
  const atelier = row("atelier");
  const field = (name: string) =>
    atelier.getByRole("textbox", { name, exact: true });
  await atelier.getByRole("button", { name: "Details" }).click();
  await field("Company").fill("Atelier");
  await field("Job").fill("Tester");
  await field("Link").fill("https://jobs.example.com/7");
  await page.keyboard.press("Enter");
  const url = "https://jobs.example.com/7";
  await until(() => saved("atelier").offer.url === url, "a link");
  const offer = { company: "Atelier", title: "Tester", url };
  assert.deepEqual(saved("atelier"), { ...three.atelier, offer });
  const link = atelier.getByRole("link", { name: "Open the offer" });
  assert.equal(await link.getAttribute("href"), url);
  assert.equal(await link.getAttribute("target"), "_blank");

  await field("Company").fill(" ");
  await field("Job").focus();
  await notice.getByText("the company").waitFor();
  await until(() => saved("atelier").offer.company === "Atelier", "kept");
  assert.equal(await field("Company").inputValue(), "Atelier");
  await field("Link").fill("javascript:alert(1)");
  await field("Job").focus();
  await notice.getByText("the link").waitFor();
  assert.deepEqual(saved("atelier").offer, offer);
});

test("the date of a step is corrected, and a step is removed, except for the last one", async (t) => {
  const steps = [
    { on: "2026-12-01", state: "sent" },
    { on: "2027-01-05", state: "interview" },
  ] as const;
  const one = { ...three.clock, steps: [...steps] };
  const { row, saved } = await show(t, { one });
  await row("one").getByRole("button", { name: "Details" }).click();
  const lines = row("one").locator(".steps li");
  assert.equal(await lines.count(), 2);
  await lines.nth(1).locator("input").fill("2027-01-07");
  await until(() => saved("one").steps[1]?.on === "2027-01-07", "a date");
  await row("one").getByText("1 day", { exact: true }).waitFor();
  await lines.nth(0).getByRole("button", { name: "Remove" }).click();
  await until(() => saved("one").steps.length === 1, "one step");
  assert.equal(saved("one").steps[0]?.state, "interview");
  await lines.nth(1).waitFor({ state: "detached" });
  const remove = lines.getByRole("button", { name: "Remove" });
  assert.equal(await remove.isVisible(), false);
});

test("a date that is being typed is not written until it is whole", async (t) => {
  const { row, page, saved } = await show(t);
  await row("atelier").getByRole("button", { name: "Details" }).click();
  const date = row("atelier").locator(".steps input");
  await date.click({ position: { x: 12, y: 12 } });
  // The day is the month: some languages start with the one, some with the other.
  await page.keyboard.type("010120");
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await page.waitForTimeout(700);
  assert.match(saved("atelier").steps[0]?.on ?? "", /^2027-01-/u);
  await page.keyboard.type("26");
  await until(() => saved("atelier").steps[0]?.on === "2026-01-01", "a date");
  assert.equal(await date.inputValue(), "2026-01-01");
});

test("an application goes to the trash, and comes back from both places", async (t) => {
  const { row, press, disk, notice, page } = await show(t);
  const before = new Map(disk.files);
  const moveIt = async () => {
    await row("clock").getByRole("button", { name: "Details" }).click();
    await row("clock")
      .getByRole("button", { name: "Move to the trash" })
      .click();
    await row("clock").waitFor({ state: "detached" });
  };
  await moveIt();
  const label = "Full stack developer, Clock & Co";
  await notice.getByText(`In the trash: ${label}`).waitFor();
  assert.equal(disk.files.has(fileOf("clock")), false);
  await press("Undo");
  await row("clock").waitFor();
  assert.deepEqual(disk.files, before);

  await moveIt();
  const trash = page.locator("#trash");
  await trash.getByText("Trash 1").click();
  await trash.getByText(label).waitFor();
  await trash.getByRole("button", { name: "Put back" }).click();
  await row("clock").waitFor();
  await notice.getByText(`Back in the table: ${label}`).waitFor();
  assert.equal(await trash.isVisible(), false);
  assert.deepEqual(disk.files, before);
});

test("an application that was sent without Claude is added", async (t) => {
  const { page, press, saved, names, notice } = await show(t);
  await press("Add an application");
  const form = page.locator("#adding");
  const field = (name: string) => form.getByLabel(name, { exact: true });
  assert.equal(await page.locator("#new-cv").isVisible(), false);
  assert.equal(await page.locator("#new-state").inputValue(), "sent");
  assert.equal(await field("Date").inputValue(), "2027-01-08");
  await field("Company").fill("New Workshop");
  await field("Link").fill("jobs.example.com");
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await notice.getByText("the job, the link").waitFor();
  assert.equal(await field("Job").getAttribute("aria-invalid"), "true");
  assert.equal(await field("Company").getAttribute("aria-invalid"), "false");
  assert.equal((await names()).length, 3);

  await field("Job").fill("Tester");
  await field("Link").fill("https://jobs.example.com/9");
  await field("Date").fill("2027-01-06");
  await page.keyboard.press("Enter");
  await notice.getByText("Added: Tester, New Workshop").waitFor();
  assert.deepEqual(saved("new-workshop-tester"), {
    ...{ version: 1, cv: "web", changes: {} },
    offer: {
      ...{ company: "New Workshop", title: "Tester" },
      url: "https://jobs.example.com/9",
    },
    steps: [{ on: "2027-01-06", state: "sent" }],
  });
  assert.ok((await names()).includes("new-workshop-tester"));
  assert.equal(await form.isVisible(), false);
  await press("Add an application");
  assert.equal(await field("Company").inputValue(), "");
});

test("the form asks which CV, and says that another application has the same link", async (t) => {
  const url = "https://jobs.example.com/42";
  const one = { ...three.clock, offer: { ...three.clock.offer, url } };
  const files = { "/data/cvs/mobile.json": JSON.stringify(exampleCv) };
  const { page, press, saved } = await show(t, { one }, files);
  await press("Add an application");
  const form = page.locator("#adding");
  const field = (name: string) => form.getByLabel(name, { exact: true });
  await page.locator("#new-cv").selectOption("web");
  await field("Link").fill(`${url} `);
  const same = form.getByText("Full stack developer, Clock & Co");
  await same.waitFor();
  await field("Link").fill(`${url}3`);
  await same.waitFor({ state: "hidden" });
  await field("Link").fill(url);
  await field("Company").fill("Clock & Co");
  await field("Job").fill("Full stack developer");
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await form.waitFor({ state: "hidden" });
  assert.equal(saved("clock-co-full-stack-developer").cv, "web");
});

test("without a CV, the form says how to make one, and adds nothing", async (t) => {
  const { page, press, disk } = await show(t, {});
  disk.files.clear();
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await page.waitForTimeout(100);
  await press("Add an application");
  const form = page.locator("#adding");
  await form.getByText("cv new").waitFor();
  assert.equal(await form.getByLabel("Company").isVisible(), false);
  const add = form.getByRole("button", { name: "Add", exact: true });
  assert.equal(await add.isVisible(), false);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/editor/dashboard.test.ts
```

Expected: the tests that act fail, because the page only shows.

- [ ] **Write the implementation**

In `src/core/jobs/dashboard/view.ts`, replace:

```ts
  readonly noMatch: string;
```

with:

```ts
  readonly noMatch: string;
  readonly undo: string;
  readonly note: string;
  readonly addNote: string;
  /** Said before the note that another program wrote meanwhile. */
  readonly noteNow: string;
  readonly details: string;
  readonly link: string;
  readonly openOffer: string;
  readonly remove: string;
  readonly toTrash: string;
  /** Said before the name of an application, as the next ones. */
  readonly moved: string;
  readonly isBack: string;
  readonly added: string;
  readonly trash: string;
  readonly putBack: string;
  /** The button that opens the form, then the one that ends it. */
  readonly add: string;
  readonly addIt: string;
  readonly cancel: string;
  readonly cv: string;
  readonly date: string;
  readonly noCv: string;
  readonly sameLink: string;
```

In `src/messages/en.ts`, replace:

```ts
  noMatch: "No application matches.",
```

with:

```ts
  noMatch: "No application matches.",
  undo: "Undo",
  ...{ note: "Note", addNote: "Add a note" },
  noteNow: "The file now says:",
  ...{ details: "Details", link: "Link", openOffer: "Open the offer" },
  ...{ remove: "Remove", toTrash: "Move to the trash" },
  ...{ moved: "In the trash:", isBack: "Back in the table:", added: "Added:" },
  ...{ trash: "Trash", putBack: "Put back" },
  ...{ add: "Add an application", addIt: "Add", cancel: "Cancel" },
  ...{ cv: "CV", date: "Date" },
  noCv: "There is no CV yet, and an application starts from one. Make it first, in a terminal: node src/cli/main.ts cv new web",
  sameLink: "Another application has this link already:",
```

In `src/editor/page/panel.js`, replace:

```js
  for (const name of ["pointerup", "pointercancel"]) {
```

with:

```js
  // A menu that opens may keep the end of the click for itself: it gives its choice.
  for (const name of ["pointerup", "pointercancel", "change"]) {
```

In `src/editor/page/choice.js`, replace:

```js
    /**
     * The rows that are chosen, in their order.
     *
     * @param {readonly Row[]} rows
     */
    apply(rows) {
      const wanted = plain(choice.search).split(/\s+/u).filter(Boolean);
      const chosen = rows.filter((row) => {
```

with:

```js
    /**
     * The rows that are chosen, in their order.
     *
     * @param {readonly Row[]} rows
     * @param {(row: Row) => boolean} isKept Whether somebody is writing in this one.
     */
    apply(rows, isKept) {
      const wanted = plain(choice.search).split(/\s+/u).filter(Boolean);
      const chosen = rows.filter((row) => {
        if (isKept(row)) return true;
```

Create `src/editor/page/note.js`:

```js
/**
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableView} TableView
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableWords} TableWords
 * @typedef {import("./dashboard.js").Ask} Ask
 */

const delay = 300;

/**
 * The note of one application, which is sent whole at each pause.
 *
 * @param {object} page
 * @param {TableWords} page.words
 * @param {() => string} page.nameOf The name of the application.
 * @param {Ask} page.ask
 * @param {(text: string) => void} page.say
 */
export function openNote({ words, nameOf, ask, say }) {
  const area = document.createElement("textarea");
  area.ariaLabel = words.note;
  area.rows = 1;
  /** The note of the file that the person has seen: only this one may be replaced. */
  let known = "";
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  /** What was typed is not in the file, and waits for another key. */
  let isRefused = false;

  /** Sends what was typed, without waiting any longer. */
  function flush() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    let sent = "";
    const body = () => {
      sent = area.value;
      const change = { do: "write", field: "note", before: known, value: sent };
      return { name: nameOf(), change };
    };
    void ask("change", body, (answer) => {
      isRefused = answer === null || answer.problem !== null;
      if (answer === null) return;
      if (answer.problem === null) {
        known = sent;
        return;
      }
      const row = answer.rows.find(({ name }) => name === nameOf());
      if (row === undefined || row.note === known) return;
      known = row.note;
      say(`${answer.problem.message} ${words.noteNow} ${row.note}`);
    });
  }

  area.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  });

  return {
    area,
    flush,
    isWaiting: () => timer !== undefined || isRefused,
    /** @param {string} note */
    draw(note) {
      if (timer !== undefined || isRefused) return;
      known = note;
      if (area.value !== note) area.value = note;
    },
  };
}
```

Create `src/editor/page/details.js`:

```js
import { lastOf } from "./choice.js";
import { button } from "./elements.js";

/**
 * @typedef {import("../../core/jobs/application.ts").Step} Step
 * @typedef {import("../../core/jobs/dashboard/view.ts").Row} Row
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableWords} TableWords
 */

const delay = 500;

/**
 * What an application holds, to correct it.
 *
 * @param {object} page
 * @param {TableWords} page.words
 * @param {(change: object) => void} page.change
 * @param {() => void} page.moveToTrash
 */
export function openDetails({ words, change, moveToTrash }) {
  const element = document.createElement("div");
  element.className = "details";
  const fields = [
    openField("company", words.columns.company),
    openField("title", words.columns.title),
    openField("url", words.link),
  ];
  const steps = document.createElement("ul");
  steps.className = "steps";
  /** @type {ReturnType<typeof openStep>[]} */
  let lines = [];
  const link = document.createElement("a");
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = words.openOffer;
  const last = document.createElement("div");
  last.className = "row";
  last.append(link, button(words.toTrash, moveToTrash));
  element.append(...fields.map((it) => it.label), steps, last);

  /**
   * @param {"company" | "title" | "url"} field
   * @param {string} name
   */
  function openField(field, name) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    /** What the file held when it was shown. */
    let before = "";
    label.append(name, input);
    input.addEventListener("change", () => {
      change({ do: "write", field, before, value: input.value });
    });
    return {
      label,
      /** @param {Row} row */
      draw(row) {
        if (document.activeElement === input && input.value !== before) return;
        before = row[field];
        input.value = before;
      },
    };
  }

  /** @param {number} at */
  function openStep(at) {
    const line = document.createElement("li");
    const date = document.createElement("input");
    date.type = "date";
    const name = document.createElement("span");
    /** @type {Step | null} */
    let step = null;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    const remove = button(words.remove, () => {
      change({ do: "removeStep", at, step });
    });

    /** While a year is typed, it is the year 2, then 20, then 202. */
    const isWhole = () => date.value >= "1000";

    function send() {
      clearTimeout(timer);
      timer = undefined;
      if (!isWhole() || date.value === step?.on) return;
      change({ do: "dateStep", at, step, on: date.value });
    }

    // Each number that is typed gives another date: only the last one is meant.
    date.addEventListener("change", () => {
      clearTimeout(timer);
      timer = setTimeout(send, delay);
    });
    date.addEventListener("blur", () => {
      send();
      if (!isWhole()) date.value = step?.on ?? "";
    });
    line.append(date, name, remove);
    return {
      line,
      /**
       * @param {Step} now
       * @param {boolean} isOnly
       */
      draw(now, isOnly) {
        step = now;
        const isTyped = timer !== undefined || !isWhole();
        const isKept = isTyped && document.activeElement === date;
        if (!isKept && date.value !== now.on) date.value = now.on;
        date.ariaLabel = `${words.date}: ${words.states[now.state]}`;
        name.textContent = words.states[now.state];
        remove.hidden = isOnly;
      },
    };
  }

  return {
    element,
    /** @param {Row} row */
    draw(row) {
      for (const it of fields) it.draw(row);
      if (lines.length !== row.steps.length) {
        lines = row.steps.map((_, at) => openStep(at));
        steps.replaceChildren(...lines.map(({ line }) => line));
      }
      row.steps.forEach((step, at) => {
        lines[at]?.draw(step, step === lastOf(row) && at === 0);
      });
      // The program only accepts these addresses. The page never opens another one either.
      const isLink = /^https?:\/\//iu.test(row.url);
      link.hidden = !isLink;
      if (isLink) link.href = row.url;
    },
  };
}
```

Write `src/editor/page/row.js` again:

```js
import { lastOf } from "./choice.js";
import { openDetails } from "./details.js";
import { button } from "./elements.js";
import { openNote } from "./note.js";

/**
 * @typedef {import("../../core/jobs/application.ts").State} State
 * @typedef {import("../../core/jobs/dashboard/view.ts").Row} Row
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableWords} TableWords
 * @typedef {import("./dashboard.js").Ask} Ask
 * @typedef {import("./dashboard.js").Say} Say
 */

/**
 * The lines of one application. They are made once, and drawn again each time something changes.
 *
 * @param {Row} first
 * @param {object} page
 * @param {TableWords} page.words
 * @param {readonly State[]} page.states
 * @param {Ask} page.ask
 * @param {Say} page.say
 */
export function openRow(first, { words, states, ask, say }) {
  let row = first;
  const { name } = first;
  const element = document.createElement("tbody");
  element.dataset.name = name;
  const line = element.insertRow();
  const company = line.insertCell();
  const title = line.insertCell();
  const menu = document.createElement("select");
  menu.append(...states.map((it) => new Option(words.states[it], it)));
  line.insertCell().append(menu);
  const since = line.insertCell();

  const note = openNote({ words, nameOf: () => name, ask, say });
  const noteLine = element.insertRow();
  const noteCell = noteLine.insertCell();
  noteCell.append(note.area);
  const details = openDetails({
    words,
    change: (change) => void ask("change", () => ({ name, change })),
    moveToTrash,
  });
  const detailsLine = element.insertRow();
  const detailsCell = detailsLine.insertCell();
  detailsCell.append(details.element);
  detailsLine.hidden = true;
  for (const it of [noteCell, detailsCell]) it.colSpan = 5;

  /** Whether the person asked to write a note: it is empty until then. */
  let isNoting = false;
  const noteButton = button(words.addNote, () => {
    isNoting = true;
    draw(row);
    note.area.focus();
  });
  const detailsButton = button(words.details, () => {
    detailsLine.hidden = !detailsLine.hidden;
    detailsButton.ariaExpanded = String(!detailsLine.hidden);
  });
  detailsButton.ariaExpanded = "false";
  const buttons = document.createElement("div");
  buttons.className = "row";
  buttons.append(noteButton, detailsButton);
  line.insertCell().append(buttons);

  const label = () => `${row.title}, ${row.company}`;

  function addStep() {
    const change = { do: "addStep", state: menu.value };
    const { length } = row.steps;
    void ask(
      "change",
      () => ({ name, change }),
      (answer) => {
        const now = answer?.rows.find((it) => it.name === name);
        if (now === undefined || now.steps.length <= length) return;
        const step = lastOf(now);
        const undo = { do: "removeStep", at: now.steps.length - 1, step };
        say(`${label()}: ${words.states[step.state]}`, () => {
          void ask("change", () => ({ name, change: undo }));
        });
      },
    );
  }

  function moveToTrash() {
    void ask(
      "trash",
      () => ({ name }),
      (answer) => {
        const folder = answer?.folder ?? null;
        if (folder === null) return;
        say(`${words.moved} ${label()}`, () => {
          void ask("putBack", () => ({ folder }));
        });
      },
    );
  }

  menu.addEventListener("change", addStep);
  menu.addEventListener("keydown", (event) => {
    // In a menu that is closed, each arrow chooses: it would write each step on the way.
    const isArrow = event.key === "ArrowUp" || event.key === "ArrowDown";
    if (!isArrow || event.altKey || menu.matches(":open")) return;
    event.preventDefault();
    menu.showPicker();
  });

  /** @param {Row} now */
  function draw(now) {
    row = now;
    const last = lastOf(row);
    company.textContent = row.company;
    title.textContent = row.title;
    menu.value = last.state;
    menu.ariaLabel = `${words.columns.state}: ${label()}`;
    since.textContent = row.since;
    since.title = last.on;
    note.draw(row.note);
    noteLine.hidden = note.area.value === "" && !isNoting;
    noteButton.hidden = !noteLine.hidden;
    details.draw(row);
  }

  return {
    ...{ element, draw, flush: note.flush, isWaiting: note.isWaiting },
    /** Whether a text of this application is being written. */
    isWriting: () => {
      const active = document.activeElement;
      const isText =
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLInputElement;
      return isText && element.contains(active);
    },
  };
}
```

Create `src/editor/page/adding.js`:

```js
import { byId } from "./elements.js";

/**
 * @typedef {import("../../core/jobs/application.ts").State} State
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableView} TableView
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableWords} TableWords
 * @typedef {import("./dashboard.js").Ask} Ask
 * @typedef {import("./dashboard.js").Say} Say
 */

/**
 * The form of an application that Claude did not prepare.
 *
 * @param {object} page
 * @param {TableWords} page.words
 * @param {readonly State[]} page.states
 * @param {() => TableView} page.viewOf
 * @param {Ask} page.ask
 * @param {Say} page.say
 */
export function openAdding({ words, states, viewOf, ask, say }) {
  const form = byId("adding", HTMLFormElement);
  const inputs = {
    company: byId("new-company", HTMLInputElement),
    title: byId("new-title", HTMLInputElement),
    url: byId("new-url", HTMLInputElement),
    on: byId("new-on", HTMLInputElement),
  };
  const state = byId("new-state", HTMLSelectElement);
  const cv = byId("new-cv", HTMLSelectElement);
  const same = byId("same", HTMLElement);
  state.append(...states.map((it) => new Option(words.states[it], it)));

  function open() {
    form.reset();
    mark([]);
    state.value = "sent";
    inputs.on.value = viewOf().today;
    same.hidden = true;
    form.hidden = false;
    draw();
    inputs.company.focus();
  }

  /** Some CVs may have been added since. */
  function draw() {
    if (form.hidden) return;
    const { cvs } = viewOf();
    const { value } = cv;
    cv.replaceChildren(...cvs.map((it) => new Option(it, it)));
    if (cvs.includes(value)) cv.value = value;
    byId("which", HTMLElement).hidden = cvs.length < 2;
    byId("asked", HTMLElement).hidden = cvs.length === 0;
    byId("no-cv", HTMLElement).hidden = cvs.length > 0;
  }

  /** @param {readonly string[]} fields Those to write again. */
  function mark(fields) {
    for (const [name, input] of Object.entries(inputs)) {
      input.ariaInvalid = String(fields.includes(name));
    }
  }

  function send() {
    const body = () => ({
      company: inputs.company.value,
      title: inputs.title.value,
      url: inputs.url.value,
      ...{ cv: cv.value, state: state.value, on: inputs.on.value },
    });
    void ask("add", body, (answer) => {
      mark(answer?.problem?.fields ?? []);
      const added = answer?.rows.find(({ name }) => name === answer.name);
      if (added === undefined) return;
      form.hidden = true;
      say(`${words.added} ${added.title}, ${added.company}`);
    });
  }

  inputs.url.addEventListener("input", () => {
    const url = inputs.url.value.trim();
    const other = viewOf().rows.find((it) => url !== "" && it.url === url);
    same.hidden = other === undefined;
    same.textContent =
      other === undefined
        ? ""
        : `${words.sameLink} ${other.title}, ${other.company}`;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    send();
  });
  byId("cancel", HTMLButtonElement).addEventListener("click", () => {
    form.hidden = true;
  });
  byId("add", HTMLButtonElement).addEventListener("click", open);

  return { draw };
}
```

In `src/editor/page/dashboard.html`, replace:

```html
        <input type="search" id="search" />
      </label>
    </header>
    <p id="state" role="status" hidden></p>
```

with:

```html
        <input type="search" id="search" />
      </label>
      <button type="button" id="add" data-word="add"></button>
    </header>
    <div id="notice" class="row" role="status" hidden>
      <span id="said"></span>
      <button type="button" id="undo" data-word="undo"></button>
    </div>
    <p id="state" role="status" hidden></p>
    <form id="adding" novalidate hidden>
      <div id="asked">
        <label>
          <span data-word="company"></span>
          <input id="new-company" />
        </label>
        <label>
          <span data-word="job"></span>
          <input id="new-title" />
        </label>
        <label>
          <span data-word="link"></span>
          <input id="new-url" type="url" placeholder="https://" />
        </label>
        <label>
          <span data-word="step"></span>
          <select id="new-state"></select>
        </label>
        <label>
          <span data-word="date"></span>
          <input id="new-on" type="date" />
        </label>
        <label id="which">
          <span data-word="cv"></span>
          <select id="new-cv"></select>
        </label>
        <button data-word="addIt"></button>
      </div>
      <p id="no-cv" data-word="noCv"></p>
      <p id="same" role="status"></p>
      <button type="button" id="cancel" data-word="cancel"></button>
    </form>
```

In `src/editor/page/dashboard.html`, replace:

```html
    <p id="empty" hidden></p>
```

with:

```html
    <p id="empty" hidden></p>
    <details id="trash" hidden>
      <summary id="count"></summary>
      <ul id="trashed"></ul>
    </details>
```

In `src/editor/page/dashboard.css`, replace:

```css
#table .note td {
  padding-top: 0;
  color: #43506e;
  white-space: pre-wrap;
}
```

with:

```css
#table tr + tr td {
  padding-top: 0;
}

/* It grows with its text. */
#table textarea {
  display: block;
  width: 100%;
  field-sizing: content;
  padding: 0.35rem 0.5rem;
  border: 1px solid transparent;
  border-radius: 0.4rem;
  background: #f6f8fc;
  color: #43506e;
  font: inherit;
  resize: none;
}

#table textarea:hover,
#table textarea:focus {
  border-color: #b8c2d6;
  background: #fff;
}

#table td:last-child .row {
  justify-content: end;
}

.details {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 0.75rem;
  padding-bottom: 0.5rem;
}

.details label {
  flex: 1 1 14rem;
}

.details .steps,
.details > .row {
  flex: 1 1 100%;
}

.details > .row {
  align-items: center;
  gap: 1rem;
}

.steps,
#trashed {
  display: grid;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.steps li,
#trashed li {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.steps span {
  min-width: 6rem;
}

/* Over the page: a row never moves under the mouse when it comes. */
#notice {
  position: fixed;
  right: 1.5rem;
  bottom: 1rem;
  left: 1.5rem;
  z-index: 1;
  align-items: center;
  max-width: 48rem;
  margin: 0 auto;
  padding: 0.6rem 0.75rem;
  border: 1px solid #b8c2d6;
  border-radius: 0.4rem;
  background: #fff;
  box-shadow: 0 2px 12px rgb(22 32 58 / 15%);
  overflow-wrap: anywhere;
}

#said {
  flex: 1;
  white-space: pre-wrap;
}

#adding {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 0.75rem;
  margin-bottom: 1rem;
  padding: 1rem;
  border-radius: 0.4rem;
  background: #fff;
}

#adding p {
  flex: 1 1 100%;
  margin: 0;
}

#same {
  order: 1;
}

#asked {
  display: contents;
}

[aria-invalid="true"] {
  border-color: #b42318;
}

#trash {
  margin-top: 1rem;
}

#trash summary {
  cursor: pointer;
}

#trashed {
  padding: 0.75rem 0;
}
```

Write `src/editor/page/dashboard.js` again:

```js
import { openAdding } from "./adding.js";
import { openChoice } from "./choice.js";
import { button, byId } from "./elements.js";
import { showState, showWords, watch, whenReleased } from "./panel.js";
import { call } from "./program.js";
import { openRow } from "./row.js";

/**
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableOpening} TableOpening
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableView} TableView
 *
 * @typedef {TableView & { readonly name?: string | null; readonly folder?: string | null }} Answer
 *   The whole table, with what the action gives.
 *
 * @callback Ask Asks the program, one call after the other, and shows the table that it gives.
 * @param {string} name
 * @param {() => object} [body] Called once what was asked before is done.
 * @param {(answer: Answer | null) => void} [receive] Called before the table is shown, with null when
 *   the program did not answer.
 * @returns {Promise<void>}
 *
 * @callback Say Shows a sentence, with a button that takes the action back when there is one.
 * @param {string} text
 * @param {() => void} [undo]
 * @returns {void}
 */

const opening = /** @type {TableOpening} */ (await call("table/open"));
const { words, states } = opening;
const { company, title: job, state: step } = words.columns;
const named = { ...words, company, job, step };
showWords(named);

/** @type {TableView} */
let view = opening;
/** @type {Map<string, ReturnType<typeof openRow>>} */
const rows = new Map();
const table = byId("table", HTMLTableElement);
const stateLine = byId("state", HTMLElement);
const notice = byId("notice", HTMLElement);
const undoButton = byId("undo", HTMLButtonElement);

const choice = openChoice({
  ...{ words, states },
  change: () => {
    drawNow();
  },
});
const adding = openAdding({
  ...{ words, states, viewOf: () => view, ask, say },
});

/** Under the mouse, a button would be another one: what comes from the program waits for its end. */
const draw = whenReleased(drawNow);

function drawNow() {
  for (const name of rows.keys()) {
    if (!view.rows.some((it) => it.name === name)) rows.delete(name);
  }
  choice.draw(view.rows);
  const shown = choice.apply(
    view.rows,
    ({ name }) => rows.get(name)?.isWriting() === true,
  );
  const elements = shown.map((it) => {
    const row = rows.get(it.name) ?? openRow(it, { words, states, ask, say });
    rows.set(it.name, row);
    row.draw(it);
    return row.element;
  });
  const isSame =
    elements.length === table.tBodies.length &&
    elements.every((it, index) => it === table.tBodies[index]);
  if (!isSame) place(elements);
  const empty = byId("empty", HTMLElement);
  empty.hidden = shown.length > 0;
  empty.textContent = view.rows.length === 0 ? words.none : words.noMatch;
  adding.draw();
  drawBroken();
  drawTrash();
}

/** @param {readonly HTMLElement[]} elements The lines of the table, in their order. */
function place(elements) {
  const active = document.activeElement;
  for (const it of [...table.tBodies]) it.remove();
  table.append(...elements);
  // What moves loses the focus.
  if (active instanceof HTMLElement && table.contains(active)) active.focus();
}

function drawBroken() {
  const box = byId("broken", HTMLElement);
  box.hidden = view.broken.length === 0;
  box.replaceChildren(
    ...view.broken.map(({ name, message }) => {
      const line = document.createElement("p");
      line.textContent = `${name}: ${message}`;
      return line;
    }),
  );
}

function drawTrash() {
  const { trash } = view;
  byId("trash", HTMLElement).hidden = trash.length === 0;
  byId("count", HTMLElement).textContent =
    `${words.trash} ${String(trash.length)}`;
  byId("trashed", HTMLElement).replaceChildren(
    ...trash.map(({ folder, label, on }) => {
      const line = document.createElement("li");
      const putBack = button(words.putBack, () =>
        ask(
          "putBack",
          () => ({ folder }),
          (answer) => {
            const isBack = (answer?.name ?? null) !== null;
            if (isBack) say(`${words.isBack} ${label}`);
          },
        ),
      );
      line.append(putBack, `${on}  ${label}`);
      return line;
    }),
  );
}

/** @type {(() => void) | null} */
let undo = null;

/** @type {Say} */
function say(text, takeBack) {
  undo = takeBack ?? null;
  byId("said", HTMLElement).textContent = text;
  undoButton.hidden = undo === null;
  notice.hidden = text === "";
}

undoButton.addEventListener("click", () => {
  undo?.();
});

/** How many calls have no answer yet. */
let asked = 0;
let last = Promise.resolve();

/** @type {Ask} */
function ask(name, body = () => ({}), receive = () => undefined) {
  // What was typed goes first.
  for (const row of rows.values()) row.flush();
  asked++;
  last = last.then(async () => {
    /** @type {Answer | null} */
    let answer = null;
    let failure = words.failed;
    try {
      answer = /** @type {Answer} */ (await call(`table/${name}`, body()));
    } catch (error) {
      // A browser gives this error when nothing answers.
      if (error instanceof TypeError) failure = words.stopped;
    }
    asked--;
    stateLine.hidden = answer !== null;
    if (answer === null) showState("wrong", failure);
    else view = answer;
    // Looking at the files again is no action: what was said stays.
    if (name !== "read") say(answer?.problem?.message ?? "");
    receive(answer);
    draw();
  });
  return last;
}

drawNow();

watch({
  check: () => void ask("read"),
  isBusy: () => asked > 0,
  isWrong: () => [...rows.values()].some((it) => it.isWaiting()),
  frame: null,
});
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/editor/dashboard.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Act from the table"
```
