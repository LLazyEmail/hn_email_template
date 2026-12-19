# Contributing to hn_email_template

Thank you for contributing! Please read this guide before opening a PR.

---

## Quick Start

1. **Fork** the repository and create a feature branch:
   ```bash
   git checkout -b feature/my-improvement
   ```
2. Make your changes in the **appropriate module** (see [Where to add new code](#where-to-add-new-code) below).
3. **Run tests** and make sure they pass:
   ```bash
   cd Work && npm test
   ```
4. **Run the linter** and fix any issues:
   ```bash
   cd Work && npm run lint:fix
   ```
5. **Commit** using a clear commit message. Pre-commit hooks will run automatically.
6. Open a **Pull Request** against the `main` branch with a description of your changes.

Please keep PRs focused and atomic. If you have a large change, open an issue first to discuss the approach.

---

## Where to add new code

The current generator lives in `scripts/`. Add new code there, or in one of the maintained sub-modules:

| What you want to add | Where it lives |
|----------------------|----------------|
| Generator CLI changes or a new template variant | `scripts/generate-template.js` |
| HN slot markup (head, preheader, main, footer, HTML/BODY attributes) | `scripts/hn-parts.js` |
| Data-driven blocks (ads, image grid) | `scripts/hn-blocks.js` |
| Generator tests | `scripts/generate-template.test.js` |
| Input datasets | `content/` |
| Inner content components (article block, sponsor, etc.) | `sub-modules/innerComponents/src/` |
| Typography components and presets | `sub-modules/Typography/src/` |
| Miscellaneous components | `sub-modules/Miscellaneous/src/` |

`Work/` and the legacy layers under `archive/legacy/` are archived — do not add features there (see [AGENTS.md](AGENTS.md) and [docs/architecture.md](docs/architecture.md)). The earlier module-boundary rules are recorded in [ADR 0001 — Module Boundaries](docs/adr/0001-module-boundaries.md).

---

## Changelog fragments

User-facing changes to a published sub-module should include a Changeset under `.changeset/` (see [.changeset/README.md](.changeset/README.md)).

```bash
npx changeset
```

Or run the **Add changeset** GitHub Action. Renovate and Dependabot package updates get a patch changeset automatically; you do not need to add one on those PRs.

Merging a fragment PR lets **Version packages** open a Version PR. Merging that Version PR tags the release, creates the GitHub Release, and publishes to npm.

---

## Related Documents

- [ADR 0001 — Module Boundaries and Dependency Direction](docs/adr/0001-module-boundaries.md)
- [Work/ README](Work/README.md) — scripts, structure, and CI details
- [Root README](README.md) — full project overview and architecture
- [.changeset/README.md](.changeset/README.md) — versioning and publishing
