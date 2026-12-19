#!/usr/bin/env node
/**
 * Example 3: supply a custom HTML body with `--content`, using a dataset that
 * has no images (Work/fixtures/no-images.json), so no image grid is rendered.
 *
 *   node examples/03-custom-content.mjs
 *
 * Equivalent CLI call (from the repo root):
 *   node scripts/generate-template.js --data=Work/fixtures/no-images.json \
 *     --content=examples/custom-body.html --out=examples/out/03-custom-content.html
 */
import { runAndReport } from './_shared.mjs';

const html = runAndReport(
  ['--data=Work/fixtures/no-images.json', '--content=examples/custom-body.html'],
  '03-custom-content.html',
);
process.stdout.write(`[example] custom body present: ${html.includes('Example custom body') ? 'yes' : 'no'}` + '\n');
process.stdout.write(`[example] image grid: ${html.includes('class="hnImageGrid"') ? 'yes' : 'no'}` + '\n');
