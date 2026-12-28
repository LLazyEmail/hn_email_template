# Next-cycle execution plan

Snapshot: 2026-12-29, `main` at `f6f522ca` (merge of #368). This is a proposal for Arthur to approve once; each item below is then executed as a small draft PR. Nothing in this document changes runtime behavior.

## 1. Current state snapshot

### Default branch and code

- The default branch is `main`. The current generator is the Node ESM CLI in [`scripts/generate-template.js`](../../scripts/generate-template.js), which exports `renderHn()` for `hn` and `hn-without-ads` and uses `@llazyemail/template-runtime-display` (locked at 1.2.1) from GitHub Packages.
- `sub-modules/Typography`, `sub-modules/innerComponents`, and `sub-modules/Miscellaneous` are standalone Rollup/Jest packages and are still built in CI. Older code is under `archive/`; `Work/` is a stub whose only script forwards to `scripts/generate-template.js`.
- The root `package.json` contains only Changesets scripts (`changeset`, `version-packages`, `release`) and declares Node `>=22.11`. `scripts/package.json` has `generate` and `test`; on `main`, `test` runs only `node --test ./generate-template.test.js`.

### Workflows

All seven workflows in `.github/workflows/` are active.

| Workflow                | What it does                                                                                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `node.js.yml`           | On pushes and PRs to `main`: `scripts` job on Node 24 (`npm ci`, `npm test`, generate `generated/hn.html`, upload `generated-hn-html`); `sub-modules` matrix on Node 22 and 24 for all three packages (`npm ci`, lint, build, test). |
| `eslint.yml`            | ESLint 9 with `scripts/eslint.config.js`, run in `scripts/` only; uploads SARIF. Runs on pushes, PRs, and a weekly schedule.                                                                                                         |
| `codeql-analysis.yml`   | JavaScript CodeQL analysis on pushes, PRs, and a weekly schedule.                                                                                                                                                                    |
| `add-changeset.yml`     | Manual workflow that opens a PR with a changeset for one of the three sub-module packages.                                                                                                                                           |
| `add-bot-changeset.yml` | Adds a patch changeset to Renovate/Dependabot PRs that change root or sub-module package manifests or lockfiles.                                                                                                                     |
| `changesets.yml`        | On push to `main`, opens the Version packages PR or creates tags and GitHub Releases.                                                                                                                                                |
| `npm-publish.yml`       | After a successful Version packages run, a published release, or manual dispatch, builds and tests the sub-modules and publishes with Changesets.                                                                                    |

No pending changesets are tracked on `main` (only `.changeset/README.md` and `.changeset/config.json`).

### Auto-rebase

- This repository has **no auto-rebase workflow**. LLazyEmail repositories standardize on `LLazyEmail/pr-rebase/.github/workflows/reusable-auto-rebase.yml`; none of the workflows here calls it or the older `LLazyEmail/documentation-actions` rebase workflow.
- `renovate.json` configures weekly Renovate updates. The only mention of rebasing in the workflows is a comment in `add-bot-changeset.yml` about Renovate dropping a changeset.

### Test and build health

- The latest push runs on `main` (`f6f522ca`, 2026-11-29) succeeded for Node.js CI, ESLint, Version packages, and Publish to npm. The most recent scheduled ESLint (2026-12-27, 00:58 Kyiv time) and CodeQL (2026-12-25) runs also succeeded.
- Local verification on 2026-12-29 with Node 24.24.0, after `npm ci` in each directory:

| Directory                     | Result                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| `scripts/`                    | `npm test`: 3/3 passed. `node generate-template.js --out=...` generated the default email. |
| `sub-modules/Typography`      | lint and build passed; 114/114 tests passed (27 snapshots).                                |
| `sub-modules/innerComponents` | lint and build passed; 43/43 tests passed.                                                 |
| `sub-modules/Miscellaneous`   | lint and build passed; 33/33 tests passed.                                                 |

- Additional local render: `content/content1.js`, `content2.js`, `content3.js`, and `Work/fixtures/{default,minimal,no-images}.json` were each rendered as `hn` and `hn-without-ads`. All 12 outputs rendered with no `lintEmail` errors (same settings as the existing test: `no-external-stylesheet` off). Each output had the same five warnings: two `link-hygiene`, one `html-lang-and-title` (missing `lang`), and two `dark-mode-contrast`. The footer contains `mailto:stories@hackernoon.com` and `*|UNSUB|*`, and the generator passes `lang: false`.
- Generating from `content/content2.js` prints a Node `MODULE_TYPELESS_PACKAGE_JSON` warning because the root `package.json` does not declare a module type.
- Coverage on `main`: `scripts/generate-template.js` is at 63.30% lines, 50% branches, and 20% functions; the CLI path is mostly uncovered. `hn-blocks.js` is at 100% lines and 75% branches; `hn-parts.js` is at 100%. Jest reported 100% for the files it collected in each sub-module. Several Typography and innerComponents test files are named `index.te-st.js` (one is `index.tezt.js`); the Jest runs above executed 4 Typography suites and 1 innerComponents suite.

## 2. Open PR merge order and overlap audit

Four PRs are open. All target `main`, all are **drafts**, and none is behind `main`. Each has 13/13 successful checks (Node.js CI, ESLint, CodeQL, DeepSource, and Snyk) and is `MERGEABLE` / `CLEAN`. None has a submitted review.

| Order | PR                                                                                                                                               | CI            | Mergeability          | Files                                                                                                                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | [#369](https://github.com/LLazyEmail/hn_email_template/pull/369) docs: add MIT LICENSE and fix broken README links                               | 13/13 success | `MERGEABLE` / `CLEAN` | `LICENSE`, `README.md`                                                                                                                                  |
| 2     | [#370](https://github.com/LLazyEmail/hn_email_template/pull/370) docs: fix broken relative links in CONTRIBUTING.md and docs/                    | 13/13 success | `MERGEABLE` / `CLEAN` | `CONTRIBUTING.md`, `docs/adr/0001-module-boundaries.md`, `docs/history/read4-work-package-readme.md`, `docs/history/readme3-work-ci-migration-notes.md` |
| 3     | [#371](https://github.com/LLazyEmail/hn_email_template/pull/371) test(scripts): edge-case tests for HN generator + escaping/malformed-data fixes | 13/13 success | `MERGEABLE` / `CLEAN` | `AGENTS.md`, `scripts/generate-template.edge-cases.test.js`, `scripts/generate-template.js`, `scripts/hn-blocks.js`, `scripts/package.json`             |
| 4     | [#372](https://github.com/LLazyEmail/hn_email_template/pull/372) examples: runnable HN examples + smoke tests                                    | 13/13 success | `MERGEABLE` / `CLEAN` | 9 new files under `examples/`                                                                                                                           |

**File overlap:** none. The four PRs change 20 distinct files, and no file appears in more than one PR. This plan adds only `docs/plans/next-cycle-execution-plan.md`, which none of them touches.

**Related content across different files:**

- #369 changes the README link to `CONTRIBUTING.md#where-to-add-new-code` and notes that the section no longer exists. #370 restores that section. After both merge, the README note needs a follow-up (M2.3).
- #371 adds 47 edge-case tests, escapes `title` and `preview`, and handles malformed `ads`, `images`, and column counts. It changes `npm test` to `node --test ./*.test.js`, so every new `scripts/*.test.js` file will run in CI.
- #372's examples call the generator. Its own description says CI does not run `examples/examples-smoke.test.js`. Merging #371 first lets the examples be rechecked against the escaped output before #372 merges.

**Recommended order:** this plan PR (independent, can merge at any time) → #369 → #370 → #371 → #372. Mark each draft ready only after Arthur's approval, and merge when CI is green and any required approvals are present.

### Open issues

| Issue                                                              | Summary and proposed handling                                                                                                                                                                                                   |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#217](https://github.com/LLazyEmail/hn_email_template/issues/217) | 2023 link to a `react-plain-template-example` comparison. Leave for triage.                                                                                                                                                     |
| [#143](https://github.com/LLazyEmail/hn_email_template/issues/143) | 2022 request to cover typography with default throwing wrappers. `sub-modules/Typography/src/validation.js` and `sub-modules/Typography/tests/validation.test.js` now exist; review the issue against that code before closing. |
| [#127](https://github.com/LLazyEmail/hn_email_template/issues/127) | 2022 issue about exposing classes to run display externally, linking to `markdown-to-email` issue #1349. The current generator exports `renderHn()`; review before closing.                                                     |
| [#113](https://github.com/LLazyEmail/hn_email_template/issues/113) | 2022 "CONFIG FILE" with an empty body. Leave for triage.                                                                                                                                                                        |
| [#81](https://github.com/LLazyEmail/hn_email_template/issues/81)   | 2022 task to migrate tests to a React version. Out of scope for the current plain-JavaScript generator unless Arthur revives it.                                                                                                |
| [#4](https://github.com/LLazyEmail/hn_email_template/issues/4)     | Renovate Dependency Dashboard. It still lists #215 under "Open", but #215 is closed without merging. Keep the dashboard issue open.                                                                                             |

## 3. Next-cycle execution milestones

Each planned PR below owns a distinct set of files. Open every PR as a draft, and put a "Merge after #N" note at the top of any PR that depends on another. Do not edit `archive/`. User-facing changes to a published sub-module need a changeset.

### Milestone 1 — Clear the open PR queue

1. Mark #369, #370, #371, and #372 ready and merge them in that order.
2. Before merging #372, run `node --test examples/examples-smoke.test.js` against the merged #371 generator. If it fails, fix it on the #372 branch, since that is the only PR that owns `examples/`.

### Milestone 2 — CI, auto-rebase, and agent guidance

| ID   | PR                                     | Files                                                                                 | Acceptance                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---- | -------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M2.1 | Add auto-rebase                        | New `.github/workflows/auto-rebase-prs.yml`                                           | Follow the quick start in `LLazyEmail/pr-rebase`: scheduled and manual runs calling `LLazyEmail/pr-rebase/.github/workflows/reusable-auto-rebase.yml@v1` (pin to a commit SHA if repository rules require it), with `contents: write` and `pull-requests: write`. Leave `rebase-conflicts` and `squash` off so updates do not force-push. Consider `delegate-bot-rebase: true` for Renovate/Dependabot. Confirm `AUTO_REBASE_TOKEN` availability, which `pr-rebase` recommends so updated branches re-trigger CI.                                                                                  |
| M2.2 | Run and lint examples in CI            | `.github/workflows/node.js.yml`, `.github/workflows/eslint.yml`                       | After #371 and #372: add a Node.js CI step running `node --test ../examples/examples-smoke.test.js` from `scripts/`, and extend the ESLint workflow to lint `../examples` with `scripts/eslint.config.js`. Make lint failures in either directory fail the job.                                                                                                                                                                                                                                                                                                                                    |
| M2.3 | Correct agent and contributor guidance | `AGENTS.md`, `CONTRIBUTING.md`, `tests/README.md`, `generated/README.md`, `README.md` | After #369–#372 and M2.1–M2.2. `AGENTS.md` says "Only `--template=hn` is supported", but the CLI supports `hn` and `hn-without-ads`; it also says there is no root `package.json`, but the root has one for Changesets. `CONTRIBUTING.md` and `tests/README.md` still direct tests to `Work/`, which has no `test` or `lint:fix` script. `generated/README.md` mentions a nonexistent `Work/scripts/generate-template.js`. Annotate these, keep existing content, restore the README link to the section added by #370, link this plan from the README, and document auto-rebase and the examples. |

### Milestone 3 — Rendering compatibility

Current state: this repository's generator calls `@llazyemail/template-runtime-display` directly. It does not depend on `@llazyemail/generate-template`, and no tracked file outside `archive/` references `LLazyEmail/generate-template` or `LLazyEmail/free-email-templates-to-try`.

| ID   | PR                                                    | Files                                                                                                                                                                | Acceptance                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M3.1 | Add an optional `generate-template` adapter           | New `scripts/hn-generator-catalog.mjs`, new `scripts/hn-generator-catalog.test.js`, new `docs/compatibility.md`, `scripts/package.json`, `scripts/package-lock.json` | After #371. `@llazyemail/generate-template` (1.9.2 at `7d2e40f6`) exposes `createGenerator({ catalog, samplePayloads })`, where catalog entries provide `ids` and a `render` function. Register `hn` and `hn-without-ads` as entries that call the existing `renderHn()`, and export `createProjectGenerator()` for the `generate-template` CLI. Keep the existing HN CLI unchanged. Tests assert that both engines produce identical HTML for both variants and that an unknown id fails. Document the mapping in `docs/compatibility.md`. |
| M3.2 | Publish both HN variants to the free template catalog | Separate PR in `LLazyEmail/free-email-templates-to-try`: new `10 HackerNoon/hn/index.html`, `10 HackerNoon/hn-without-ads/index.html`, and a README in that folder   | After #371 and M3.1. That repository's `scripts/build-catalog.mjs` turns numbered folders into categories and lists `.html` files. Generate both files from `content/content2.js`, record the source commit and generation commands, and include the MIT license notice (after #369). Run that repository's build. Do not copy third-party templates from that collection into this repository; its README says those templates were created by others.                                                                                     |
| M3.3 | Remove the content module-type warning                | New `content/package.json` containing `{"type": "module"}`                                                                                                           | Verify that `content1.js`, `content2.js`, `content3.js`, and the `files/` re-export shims still load, and that generating from `content/content2.js` no longer prints `MODULE_TYPELESS_PACKAGE_JSON`. This avoids changing the module type of the whole repository through the root `package.json`.                                                                                                                                                                                                                                         |

### Milestone 4 — Test coverage and email quality

| ID   | PR                                         | Files                                  | Acceptance                                                                                                                                                                                                                                                                                                                                                                       |
| ---- | ------------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M4.1 | Add a dataset and variant rendering matrix | New `scripts/datasets.test.js`         | After #371. Render the three `content/content*.js` datasets and three `Work/fixtures/*.json` files with both template variants. Assert no `lintEmail` errors, preserve the Outlook `xmlns:v` / `xmlns:o` attributes, and check the footer unsubscribe link. Normalize or freeze the current year in any snapshot, because the default copyright uses `new Date().getFullYear()`. |
| M4.2 | Review legacy sub-module test fixtures     | New `docs/submodule-test-inventory.md` | Record which `index.te-st.js` / `index.tezt.js` files Jest does not collect and whether each is still relevant. Do not rename or delete them in this PR; any later removal follows the repository's archive and recovery rules.                                                                                                                                                  |
| M4.3 | Triage email lint warnings                 | New `docs/email-lint-warnings.md`      | Record the five warnings observed above and decide per warning whether it is expected (for example, the Mailchimp unsubscribe merge tag and the `mailto:` link) or should be fixed. Any rendering fix is a later, separate PR.                                                                                                                                                   |

The combined documentation work is in M2.3; M4.2 and M4.3 only add new documents. None of the planned PRs shares a file with another planned PR.

## 4. Open decisions for Arthur

1. **Merge the current queue:** Mark #369, #370, #371, and #372 ready and merge them in that order, provided CI stays green?
2. **Auto-rebase:** Add `.github/workflows/auto-rebase-prs.yml` calling `LLazyEmail/pr-rebase/.github/workflows/reusable-auto-rebase.yml`, without force-push options?
3. **generate-template:** Add `@llazyemail/generate-template` as a dependency of `scripts/` for an optional adapter, keeping the existing HN CLI?
4. **Free template catalog:** Open a separate PR in `LLazyEmail/free-email-templates-to-try` adding both generated HN variants under `10 HackerNoon/`?
5. **Old issues:** Leave #217, #143, #127, #113, and #81 open for a separate triage, without closing any of them during this cycle?

Reply with five yes/no answers, for example: `1 yes, 2 yes, 3 yes, 4 yes, 5 yes`.
