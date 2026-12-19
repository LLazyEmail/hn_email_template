#!/usr/bin/env node
/**
 * Example 2: render the ad-free variant (`--template=hn-without-ads`) from an
 * ES-module dataset in content/.
 *
 *   node examples/02-without-ads.mjs
 *
 * Equivalent CLI call (from the repo root):
 *   node scripts/generate-template.js --template=hn-without-ads --data=content/content2.js --out=examples/out/02-without-ads.html
 */
import { runAndReport } from './_shared.mjs';

const html = runAndReport(['--template=hn-without-ads', '--data=content/content2.js'], '02-without-ads.html');
process.stdout.write(`[example] ads block: ${html.includes('class="hnAds"') ? 'yes' : 'no'}` + '\n');
process.stdout.write(`[example] image grid cells: ${(html.match(/alt="Image \d+"/g) || []).length}` + '\n');
