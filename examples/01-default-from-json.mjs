#!/usr/bin/env node
/**
 * Example 1: render the default HN newsletter from a JSON dataset.
 *
 *   node examples/01-default-from-json.mjs
 *
 * Equivalent CLI call (from the repo root):
 *   node scripts/generate-template.js --template=hn --data=Work/fixtures/default.json --out=examples/out/01-default.html
 */
import { runAndReport } from './_shared.mjs';

const html = runAndReport(['--template=hn', '--data=Work/fixtures/default.json'], '01-default.html');
process.stdout.write(`[example] ads block: ${html.includes('class="hnAds"') ? 'yes' : 'no'}` + '\n');
process.stdout.write(`[example] image grid cells: ${(html.match(/alt="Image \d+"/g) || []).length}` + '\n');
