# examples/

Small, runnable examples for the HN email generator in [`scripts/`](../scripts/generate-template.js).
Each example is a standalone Node script that calls the generator (CLI or the exported
`renderHn()` API) and writes HTML to `examples/out/` (ignored by git via
[`examples/.gitignore`](.gitignore)). Set `HN_EXAMPLES_OUT` to write somewhere else.

## Setup

The generator depends on `@llazyemail/template-runtime-display` from GitHub Packages:

```bash
cd scripts
export NODE_AUTH_TOKEN=<GitHub token with read:packages>
npm ci
cd ..
```

## Run

From the repository root (Node 24, same as the `scripts` CI job):

| Example | Command | What it shows | Output |
|---------|---------|---------------|--------|
| 1 | `node examples/01-default-from-json.mjs` | Default `hn` template from the JSON dataset `Work/fixtures/default.json` | `examples/out/01-default.html` — ads block + 6-image grid |
| 2 | `node examples/02-without-ads.mjs` | `--template=hn-without-ads` with the ES-module dataset `content/content2.js` | `examples/out/02-without-ads.html` — no ads block, 6-image grid kept |
| 3 | `node examples/03-custom-content.mjs` | Custom body via `--content=examples/custom-body.html` with `Work/fixtures/no-images.json` | `examples/out/03-custom-content.html` — custom body + ads, no image grid |
| 4 | `node examples/04-programmatic-and-errors.mjs` | Calls `renderHn()` directly with inline data (3 images, no ads), then runs the CLI with an unknown `--template` | `examples/out/04-programmatic.html` — 3-image grid with the odd row padded; prints `unknown template exit code: 1` |

### Sample output

```text
$ node examples/01-default-from-json.mjs
[generate-template] generated: /path/to/hn_email_template/examples/out/01-default.html
[example] wrote examples/out/01-default.html (9591 chars)
[example] ads block: yes
[example] image grid cells: 6
```

```text
$ node examples/04-programmatic-and-errors.mjs
[example] wrote examples/out/04-programmatic.html (6819 chars)
[example] ads block (no ads in data): no
[example] image grid cells: 3
[example] unknown template exit code: 1
[generate-template] failed: unknown --template "does-not-exist" (supported: hn, hn-without-ads)
```

(Exact character counts can change when the generator markup changes.)

## Files

- `_shared.mjs` — helper that spawns `scripts/generate-template.js` from the repo root, so the examples work no matter which directory you run them from.
- `custom-body.html` — sample body used by example 3.
- `examples-smoke.test.js` — smoke tests that run every example in a temp directory and check exit codes and generated HTML.

## Smoke tests

```bash
node --test examples/examples-smoke.test.js
```

> Note: `npm test` in `scripts/` runs only `scripts/generate-template.test.js`, so run the
> command above to check the examples.
