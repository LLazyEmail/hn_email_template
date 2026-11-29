# Changesets

This repo uses [Changesets](https://github.com/changesets/changesets) for versioning and publishing, following the same release flow as [markdown-regex](https://github.com/LLazyEmail/markdown-regex).

Published packages (independent versions):

- `atherdon-newsletter-js-layouts-typography`
- `atherdon-newsletter-js-layouts-misc`
- `atherdon-newsletter-js-layouts-body`

Private packages (`Work/`, `scripts/`, `archive/`) are not in the workspace and are not versioned or published.

Package discovery is via `pnpm-workspace.yaml` only. The root `package.json` deliberately has no `workspaces` field, so each sub-module keeps its own `package-lock.json` and `npm ci` still works in CI.

## Flow

1. Add a fragment: `npx changeset` (or the **Add changeset** GitHub Action). Renovate and Dependabot dependency PRs get a patch fragment automatically from `add-bot-changeset.yml`.
2. On push to `main`, `changesets.yml` opens a **Version packages** PR while fragments are pending.
3. When that PR merges (no fragments left), the same workflow runs `changeset git-tag`, pushes tags, creates the GitHub Release from each `CHANGELOG.md`, and dispatches `npm-publish.yml`.
4. `npm-publish.yml` runs `changeset publish --no-git-tag` through npm trusted publishing (OIDC), so no `NPM_TOKEN` secret is needed. Changesets v3 dropped `--provenance` and `--no-git-checks`; provenance is attached by trusted publishing, and `NPM_CONFIG_GIT_CHECKS=false` replaces the old git-checks flag. Tags are created earlier by `changeset git-tag`, so publish skips them. Releases created by `GITHUB_TOKEN` do not fire `release: published`, which is why the workflow is dispatched explicitly.

## Trusted publishing

Each public package must trust `.github/workflows/npm-publish.yml` in its npm package settings (OIDC). No `NPM_TOKEN` is stored.
