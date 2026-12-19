/**
 * Shared helper for the examples in this folder.
 * Spawns the repo's CLI (scripts/generate-template.js) from the repo root and
 * * writes the result to examples/out/ (ignored by examples/.gitignore;
 * the smoke test points HN_EXAMPLES_OUT at a temp dir instead).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const outDir = process.env.HN_EXAMPLES_OUT
  ? path.resolve(process.env.HN_EXAMPLES_OUT)
  : path.join(repoRoot, 'examples', 'out');

/** Run the generator CLI with the given args; returns { status, stdout, stderr }. */
export const runCli = (args) => {
  const result = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'generate-template.js'), ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
};

/** Output path for an example file name inside the output directory. */
export const outPath = (name) => {
  fs.mkdirSync(outDir, { recursive: true });
  return path.join(outDir, name);
};

/** Run the CLI, forward its messages, and exit with its status. */
export const runAndReport = (args, name) => {
  const out = outPath(name);
  const res = runCli([...args, `--out=${out}`]);
  if (res.stdout.trim()) process.stdout.write(res.stdout.trim() + '\n');
  if (res.status !== 0) {
    process.stderr.write(res.stderr.trim() + '\n');
    process.exit(res.status ?? 1);
  }
  const html = fs.readFileSync(out, 'utf8');
  process.stdout.write(`[example] wrote ${path.relative(repoRoot, out) || out} (${html.length} chars)` + '\n');
  return html;
};
