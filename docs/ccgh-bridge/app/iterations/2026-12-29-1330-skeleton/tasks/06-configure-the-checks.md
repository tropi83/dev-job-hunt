---
title: Configure the checks
order: 6
issue: 7
github:
  state: closed
  pr: 13
  merged_at: 2026-12-29T20:16:59Z
  synced_at: 2026-12-29T20:39:58.257Z
---

# Configure the checks

Until now, CI only verifies the documentation of ccgh: a broken test does nothing there. This task writes in `check`, in
`ccgh.json`, the command that the hook of ccgh runs before each commit that holds code, and that CI runs on each pull request. It
comes last, because `check` has to exist and be green.

**Files**

- Modify: `ccgh.json`: the list `check`
- Modify: `.github/workflows/ccgh-validate.yml`: rewritten by `ccgh init`, never by hand

**Interfaces**

- Consumes: `pnpm run check`, `packageManager` and `.node-version`, which `ccgh init` reads to write the installation steps.
- Produces: `check` in `ccgh.json`, run as it is at the root by the hook and by `ccgh-validate`.

**Criteria**

- [ ] A pull request with a broken test is red.
- [ ] In the log of CI, `setup-node` saves the cache of `.pnpm-store`, then finds it again at the next run.
- [ ] The tests pass on Linux with Node 26, in CI.

A single command is kept, `pnpm run check`. The list of the checks lives in `package.json`, in one place, and its parts run in
parallel. Count about 12 seconds for each commit that holds code.

- [ ] **Run it once from the root**: `pnpm run check` returns 0.

- [ ] **Write the command** in `ccgh.json`:

```json
{
  "action": "Hova25/ccgh-bridge@v1",
  "base": "main",
  "language": {
    "refuse": []
  },
  "check": ["pnpm run check"]
}
```

- [ ] **Rewrite the workflow**, which then installs the dependencies and runs the command:

```bash
ccgh init
```

`git diff` only shows `ccgh.json` and `ccgh-validate.yml`. The second one gains four steps: `pnpm/action-setup`,
`actions/setup-node`, `pnpm install --frozen-lockfile` and `pnpm run check`. If `ccgh init` changes something else, or if one of
these steps breaks in CI, stop and report it, without correcting the workflow by hand.

- [ ] **Commit** the two files together

```
git add ccgh.json .github/workflows/ccgh-validate.yml
```

```
git commit -m "Run the project's checks before a commit and on every pull request"
```

- [ ] **Prove that CI protects**: with the owner's agreement, push to the branch of this task a commit that breaks a test, see
  `ccgh-validate` red, then undo it with `git revert` and see it green.

The hook of ccgh refuses this broken commit, as expected. So the owner makes it themselves, in their terminal.
