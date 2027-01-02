---
title: Let Claude adapt the experiences
order: 8
issue: 130
github:
  state: closed
  pr: 138
  merged_at: 2027-01-01T22:52:03Z
  synced_at: 2027-01-02T11:47:37.105Z
---

# Let Claude adapt the experiences

The skill `prepare-application` tells Claude to change the title, the profile and the skills, and nothing else. An application can now hold
any part of the CV, and the editor highlights what differs. This task lets Claude write the lines of the experiences for the offer, with the
limits that the person relies on: nothing invented, no fact changed, little to read again, and each change shown before and after. It also
tells in the documents what an application may change.

**Files**

- Modify: `skills/prepare-application/SKILL.md`, `README.md`, `docs/CLI.md`, `docs/ARCHITECTURE.md`
- Test: `src/cli/skills.test.ts`

**Interfaces**

- Consumes: the field `sections` of the `changes` of an application, and `compareSheets(cv, sheet)`.
- Produces: nothing for another task.

- [ ] **Write the failing test**

In `src/cli/skills.test.ts`, replace:

```ts
import { readApplication } from "../core/jobs/application.ts";
```

with:

```ts
import { readApplication } from "../core/jobs/application.ts";
import { compareSheets } from "../core/jobs/edit/compare.ts";
```

In `src/cli/skills.test.ts`, replace:

```ts
test("an application that exists is read again before it is changed", () => {
```

with:

```ts
test("the example of an adapted part only changes the words of a line", () => {
  const blocks = [
    ...textOf("prepare-application").matchAll(/```json\n([\s\S]*?)```/g),
  ].map(([, block = ""]) => JSON.parse(block) as object);
  const [application, changes] = blocks;
  const read = readApplication(JSON.stringify({ ...application, changes }));
  assert.ok(read.ok);
  const sheet = adaptCv(exampleCv, read.value.changes);
  assert.ok(sheet.ok);
  const { texts, left } = compareSheets(exampleCv, sheet.value);
  const changed = texts.filter(({ isSame }) => !isSame);
  assert.deepEqual(left, []);
  assert.deepEqual(
    changed.map(({ field }) => field.replace(/^.*\]\./u, "")),
    ["highlights[0]"],
  );
  assert.ok(changed.every(({ before }) => before !== null));
});

test("Claude changes no fact, and leaves to the person what only they can say", () => {
  const text = textOf("prepare-application");
  assert.match(text, /Never change a date, a figure/u);
  assert.match(text, /Never write `added`/u);
  assert.match(text, /before and after/u);
});

test("an application that exists is read again before it is changed", () => {
```

- [ ] **Run it to verify it fails**

```
node --test src/cli/skills.test.ts
```

The skill has one example only, and none of these rules.

- [ ] **Write the implementation**

In `skills/prepare-application/SKILL.md`, replace:

```md
Leave out of `changes` what does not have to change. Nothing else of the CV can change: not an experience, not a date. `scale` is the size of
the text, which the person chooses in the editor: never add it, and never remove it.
```

with:

````md
Leave out of `changes` what does not have to change: it goes on following the CV.

### The experiences and the projects

You may also adapt the lines of a part, when it serves the offer. Copy the **whole** part from `sections` of the CV into `sections` of
`changes`, then change its lines:

```json
{
  "sections": [
    {
      "type": "projects",
      "title": "Projects",
      "items": [
        {
          "dates": "2025",
          "name": "Invented Atlas",
          "url": "https://atlas.example.com/",
          "description": "A map of places that do not exist",
          "highlights": ["Used for reading by three imaginary schools"]
        }
      ]
    }
  ]
}
```

- You may write a line in other words, shorten it, move it, or leave it out.
- Each line says what a line of the CV says, and nothing more. Never add one: ask the person, who adds it with their own words.
- **Never change a date, a figure, a position, a diploma, or the name of a company, a school or a project.**
- Ask before you leave out a whole experience: it can look like a gap.
- Change little. The person reads each change again, and a line that serves the offer already stays as it is.
- A part that you copy no longer follows the CV: copy only one where you change something.

### What belongs to the person

Never write `added`: it holds the skills that the person added or confirmed. Never add nor remove `scale`, the size of the text. Never
change `firstName`, `lastName` nor `contacts`. Keep all of them when they are there.
````

In `skills/prepare-application/SKILL.md`, replace:

```md
| `cv-too-long`         | shorten the profile, or keep fewer skills           |
```

with:

```md
| `cv-too-long`         | shorten the profile or a line, or keep fewer skills |
```

In `skills/prepare-application/SKILL.md`, replace:

```md
- the title, the whole profile and the whole letter: the tool cannot check that they are true;
```

with:

```md
- the title, the whole profile and the whole letter: the tool cannot check that they are true;
- each line that you changed in a part, before and after, and each one that you left out;
```

In `skills/prepare-application/SKILL.md`, replace:

```md
until Ctrl+C: `{{tool}} application edit <name>`. Never run it yourself.
```

with:

```md
until Ctrl+C: `{{tool}} application edit <name>`. Never run it yourself. There, all that differs from their CV is highlighted, with the text
of the CV under the mouse, and they can write anywhere on the sheet.
```

In `README.md`, replace:

```md
- **Give it an offer, and ask to prepare the application.** It shows you the title, the profile and the letter before any export: **read
  them, the tool cannot check that they are true**. It never sends anything for you.

To correct an application yourself, its title, its profile, its skills or its letter, open it by its name:
```

with:

```md
- **Give it an offer, and ask to prepare the application.** It may write the title, the profile and the lines of your experiences in other
  words, and shows you what it changed before any export: **read it, the tool cannot check that it is true**. It never sends anything for you.

To correct an application yourself, open it by its name:
```

In `README.md`, replace:

```md
It opens in your browser, as your CV does, with the offer beside it.
```

with:

```md
It opens in your browser, as your CV does, with the letter and the offer beside it. Write anywhere: your CV does not change. What differs from
it is highlighted, and the mouse shows what your CV says.
```

In `docs/CLI.md`, replace:

```md
`application preview` and `application export` do the same with the CV of an application, which is one of yours with another title,
another profile and other skills. These changes are in the file `application.json` of the application, and nothing else can change.
**A skill that your CV does not hold is refused**: add it to your CV first, if it is true. Nothing checks the title, the profile and
the letter: read them. The export also keeps `letter.txt` when the application has one, and its `export.json` holds the name of the
application.
```

with:

```md
`application preview` and `application export` do the same with the CV of an application, which is one of yours with changes for one
offer. They are in `changes`, in the file `application.json` of the application:

- `firstName`, `lastName`, `label` and `contacts`: another value for this field of `basics`.
- `contactsTitle` and `summary`: the same, or `null` to leave it out.
- `skills`: the skills to show, in their groups.
- `sections`: whole parts, which take the place of those of the CV.
- `order`: the types of the parts to show, in their order.
- `scale`: the size of the text.
- `added`: the skills that you added or confirmed, and that your CV does not hold.

What `changes` does not hold follows your CV. The language and the theme are always those of the CV. **A skill that neither your CV nor
`added` holds is refused**: keep it in the editor if it is true. Nothing checks the other texts nor the letter: read them. The export also
keeps `letter.txt` when the application has one, and its `export.json` holds the name of the application.
```

In `docs/CLI.md`, replace:

```md
- On the sheet, you write the title and the profile. The rest is greyed, because it belongs to your CV: **Open your CV** goes there, and what
  you change there changes all your applications.
- In the panel, you tick the skills of your CV that you want to show, and move them. A skill that your CV does not hold cannot be added.
- The size of the text is the one of this application only: `scale` in its `changes`.
- What differs from your CV is listed, each with a button that takes the one of the CV again. A text that you changed here no longer follows
  your CV.
```

with:

```md
- You write anywhere on the sheet, for this application only. **Open your CV** goes to the CV, and what you change there changes all your
  applications, except the parts that they changed.
- What differs from your CV is highlighted. The mouse shows what your CV says, and so does the panel for the text where you write, with a
  button that takes it again. **Next change** goes from one to the next, and **Show what differs** hides the highlight. It is never in the PDF.
- The panel lists the parts that differ, and what you left out, which **Put back** brings back. A part that you changed here no longer
  follows your CV, until it is the same again.
- In the panel, **Your skills** holds all those of your CV: tick those to show, move them, or add others. One that you add stays in this
  application, until **Add to your CV** puts it in your CV too.
- A skill that nobody confirmed, which Claude or a change of your CV may leave there, is refused until you choose **Keep it** or **Remove**.
```

In `docs/CLI.md`, replace:

```md
| `cv-skill-unknown`              | `20` | an application asks for a skill that its CV does not hold                   |
```

with:

```md
| `cv-skill-unknown`              | `20` | an application has a skill that its CV does not hold, and nobody confirmed  |
```

In `docs/ARCHITECTURE.md`, replace:

```md
  browser. Both save their files with `src/core/cv/edit/file-session.ts`. A page only shows what the program gives, and sends what the person
```

with:

```md
  browser. Both save their files with `src/core/cv/edit/file-session.ts`. A change of an application is one of its CV, made on the adapted
  sheet: only what differs is kept, by `src/core/jobs/adapt-cv.ts`. A page only shows what the program gives, and sends what the person
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/cli/skills.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add skills README.md docs src
git commit -m "Let Claude adapt the experiences"
```
