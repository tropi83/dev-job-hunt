---
title: Refuse design files
order: 1
issue: 33
github:
  state: closed
  pr: 44
  merged_at: 2026-12-30T16:31:35Z
  synced_at: 2026-12-30T19:40:46.972Z
---

# Refuse design files

The next tasks bring themes. Somebody's design often comes from a file of Illustrator or Photoshop, which may belong to somebody else,
and which this public repository must never receive. The guard already refuses the PDF files: it now refuses `.ai`, `.eps` and `.psd`
too, before any theme exists.

**Files**

- Modify: `tools/guard/personal-data.ts`, `README.md`
- Test: `tools/guard/personal-data.test.ts`

**Interfaces**

- Consumes: `isForbiddenFile(path: string): boolean`, which the guard calls for each file.
- Produces: the same function, which also refuses the three kinds of design files.

- [ ] **Write the failing test**

In `tools/guard/personal-data.test.ts`, replace:

```ts
    "key.pem",
  ];
```

with:

```ts
    "key.pem",
    "themes/mine/drawings/wave.ai",
    "Banner.EPS",
    "photo.psd",
  ];
```

- [ ] **Run it to verify it fails**

```
node --test tools/guard/personal-data.test.ts
```

Expected: `files that hold personal data by nature are forbidden` fails on `themes/mine/drawings/wave.ai`.

- [ ] **Write the implementation**

In `tools/guard/personal-data.ts`, replace:

```ts
/** Files that hold secrets or somebody's documents by nature, whatever is written in them. */
```

with:

```ts
/** Files that hold secrets, somebody's documents or somebody's design by nature, whatever is written in them. */
```

In `tools/guard/personal-data.ts`, replace:

```ts
    /\.(?:pdf|docx?|odt|rtf|pem|key|p12|pfx|sqlite|db)$/iu.test(name)
```

with:

```ts
    /\.(?:pdf|docx?|odt|rtf|ai|eps|psd|pem|key|p12|pfx|sqlite|db)$/iu.test(name)
```

In `README.md`, replace:

```md
machine, and documents such as PDF files. It gives the file and the line, never the value.
```

with:

```md
machine, documents such as PDF files, and design files (`.ai`, `.eps`, `.psd`). It gives the file and the line, never the value.
```

- [ ] **Run the tests to verify they pass**

```
node --test tools/guard/personal-data.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add tools/guard/personal-data.ts tools/guard/personal-data.test.ts README.md
```

```
git commit -m "Refuse design files in the guard"
```
