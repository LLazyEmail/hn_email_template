#!/usr/bin/env node
/**
 * Example 4: render programmatically with the exported `renderHn()` API (no
 * CLI, no files written), then show what happens when the CLI gets an unknown
 * `--template` id.
 *
 *   node examples/04-programmatic-and-errors.mjs
 */
import { renderHn } from '../scripts/generate-template.js';
import { outPath, repoRoot, runCli } from './_shared.mjs';
import fs from 'node:fs';
import path from 'node:path';

const data = {
  title: 'Programmatic HN example',
  preview: 'Rendered with renderHn() directly',
  images: [
    { image1: { src: 'https://example.com/one.png', link: 'https://example.com/one' } },
    { image2: { src: 'https://example.com/two.png' } },
    { image3: { src: 'https://example.com/three.png' } },
  ],
};

const html = renderHn({ data, templateId: 'hn' });
const out = outPath('04-programmatic.html');
fs.writeFileSync(out, html, 'utf8');
process.stdout.write(`[example] wrote ${path.relative(repoRoot, out) || out} (${html.length} chars)` + '\n');
process.stdout.write(`[example] ads block (no ads in data): ${html.includes('class="hnAds"') ? 'yes' : 'no'}` + '\n');
process.stdout.write(`[example] image grid cells: ${(html.match(/alt="Image \d+"/g) || []).length}` + '\n');

const bad = runCli(['--template=does-not-exist', `--out=${outPath('04-never-written.html')}`]);
process.stdout.write(`[example] unknown template exit code: ${bad.status}` + '\n');
process.stdout.write(bad.stderr.trim().split('\n').filter((line) => line.startsWith('[generate-template]')).join('\n') + '\n');
