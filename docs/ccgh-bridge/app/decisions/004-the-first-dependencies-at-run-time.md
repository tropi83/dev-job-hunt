---
title: The first dependencies at run time
date: 2026-12-30
status: accepted
supersedes: null
---

# The first dependencies at run time

## The question

Until now, the tool runs with Node alone: every dependency serves to check the code. The CV engine has to check a file that a person
writes, to drive a browser that makes the PDF, and to read that PDF again. What enters the program for that?

## What is decided

Three dependencies, approved by the owner on 2026-12-30, at exact versions:

| Package | What for | License | Published |
|---|---|---|---|
| `zod` 4.6.7 | check the content of a CV, and make its JSON schema | MIT | 2026-10-12 |
| `playwright-core` 1.66.1 | drive the installed Chrome | Apache-2.0 | 2026-12-17 |
| `pdfjs-dist` 6.5.438 | check every PDF that is exported | Apache-2.0 | 2026-11-01 |

None has an install script, and all are more than seven days old, as [decision 002](002-the-tools-that-check-the-code.md) asks. The first
two have no dependency. The third has one, optional: `@napi-rs/canvas`.

- **`playwright-core`, not `playwright`**: it is the same library without the test runner. It downloads no browser.
- **The browser is not a dependency of the project**: it is the Google Chrome of the machine, signed by its publisher. Without it, the
  command says so with a named error.
- `src/core` imports neither `playwright-core` nor `pdfjs-dist`: they stay behind ports, in `src/adapters`.

## `@napi-rs/canvas` is not installed

`pdfjs-dist` uses it to draw pages, and the engine only reads them. Its Windows binary is not signed (version 1.2.1, checked on
2026-12-30). In `pnpm-workspace.yaml`:

```yaml
ignoredOptionalDependencies:
  - "@napi-rs/canvas"
```

Tried on 2026-12-30 with pnpm 11.29.1 and Node 26.15.1, in a throwaway folder. Without the setting, the package and one native file are
installed. With it, neither is, from a new install as from a frozen lockfile.

The setting is the one of
[the documentation of pnpm 11](https://github.com/pnpm/pnpm.io/blob/2a40948/versioned_docs/version-11.x/settings/dependency-resolution.md#ignoredoptionaldependencies),
brought up to 11.29.0 on 2026-11-22. pnpm 12 deprecates it for `"@napi-rs/canvas:optional": "-"` under `overrides`, which 11.29.1 refuses
(`ERR_PNPM_INVALID_SELECTOR`). To change with the version of pnpm: [decision 001](001-pnpm-11-until-its-support-ends.md).

## What was dropped

- **A check written by hand** instead of zod: no dependency, but the JSON schema would be a second description of the same file, to keep
  right in every change.
- **Driving Chrome from its command line**, without a library: its options do not block the requests to the network one by one, and the
  engine has to prove that there is none.
- **The Chromium that Playwright downloads**: it is not signed, and Smart App Control can block it, like the version of pnpm set aside in
  [decision 001](001-pnpm-11-until-its-support-ends.md).
