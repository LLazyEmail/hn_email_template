# Changesets

This repo uses [Changesets](https://github.com/changesets/changesets) for versioning and publishing, following the same release flow as [markdown-regex](https://github.com/LLazyEmail/markdown-regex).

Published packages (independent versions):

- `atherdon-newsletter-js-layouts-typography`
- `atherdon-newsletter-js-layouts-misc`
- `atherdon-newsletter-js-layouts-body`

Private packages (`Work/`, `scripts/`, `archive/`) are not in the workspace and are not versioned or published.

Package discovery is via `pnpm-workspace.yaml` only. The root `package.json` deliberately has no `workspaces` field, so each sub-module keeps its own `package-lock.json` and `npm ci` still works in CI. Changesets v3 treats that file as a pnpm repo, so the publish job installs pnpm and publishes with it.

## Flow

1. Add a fragment: `npx changeset` (or the **Add changeset** GitHub Action). Renovate and Dependabot dependency PRs get a patch fragment automatically from `add-bot-changeset.yml`.
2. On push to `main`, `changesets.yml` opens a **Version packages** PR while fragments are pending.
3. When that PR merges (no fragments left), the same workflow runs `changeset git-tag`, pushes tags, and creates the GitHub Release from each `CHANGELOG.md`.
4. A successful **Version packages** run starts `npm-publish.yml` via `workflow_run`. That workflow builds and tests each sub-module with npm, then runs `changeset publish --no-git-tag` through npm trusted publishing (OIDC), so no `NPM_TOKEN` secret is needed. A failed publish is retried on the next successful version run; `changeset publish` only ships versions that are not yet on npm.

## Trusted publishing

Each public package must trust `.github/workflows/npm-publish.yml` in its npm package settings (OIDC). No `NPM_TOKEN` is stored.
