/**
 * examples-smoke.test.js
 * Smoke tests for the runnable examples in examples/.
 *
 *   node --test examples/examples-smoke.test.js
 *
 * Each example is executed as a child process with HN_EXAMPLES_OUT pointing at
 * a temporary directory, then its exit code, stdout and generated HTML are checked.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const examplesDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(examplesDir, "..");

const runExample = (t, name, { cwd = repoRoot } = {}) => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hn-examples-'));
  t.after(() => fs.rmSync(outDir, { recursive: true, force: true }));
  const res = spawnSync(process.execPath, [path.join(examplesDir, name)], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, HN_EXAMPLES_OUT: outDir },
  });
  assert.equal(res.status, 0, `${name} exited with ${res.status}\n${res.stderr}`);
  const read = (file) => fs.readFileSync(path.join(outDir, file), 'utf8');
  return { stdout: res.stdout, stderr: res.stderr, outDir, read };
};

const assertHnDocument = (html) => {
  assert.match(html, /^<!DOCTYPE html PUBLIC "-\/\/W3C\/\/DTD XHTML 1.0 Transitional/);
  assert.match(html, /xmlns:v="urn:schemas-microsoft-com:vml"/);
  for (const id of ['bodyTable', 'templateHeader', 'templateFooter']) {
    assert.ok(html.includes(`id="${id}"`), `missing id="${id}"`);
  }
};

const imageCells = (html) => (html.match(/alt="Image \d+"/g) || []).length;

test('01-default-from-json renders ads and the 6-image grid', (t) => {
  const { stdout, read } = runExample(t, '01-default-from-json.mjs');
  const html = read('01-default.html');
  assertHnDocument(html);
  assert.match(html, /<title>Secrets Of High-Performing Teams: Part II<\/title>/);
  assert.match(html, /class="hnAds"/);
  assert.match(html, /Bridgecrew_stacked\.jpg/);
  assert.equal(imageCells(html), 6);
  assert.match(stdout, /ads block: yes/);
  assert.match(stdout, /image grid cells: 6/);
});

test('02-without-ads drops the ads block but keeps the image grid', (t) => {
  const { stdout, read } = runExample(t, '02-without-ads.mjs', { cwd: os.tmpdir() });
  const html = read('02-without-ads.html');
  assertHnDocument(html);
  assert.doesNotMatch(html, /class="hnAds"/);
  assert.doesNotMatch(html, /Bridgecrew_stacked\.jpg/);
  assert.equal(imageCells(html), 6);
  assert.match(stdout, /ads block: no/);
});

test('03-custom-content inserts the --content body and skips an empty image grid', (t) => {
  const { stdout, read } = runExample(t, '03-custom-content.mjs');
  const html = read('03-custom-content.html');
  assertHnDocument(html);
  assert.match(html, /<h1 style="margin: 0 0 8px 0;">Example custom body<\/h1>/);
  assert.match(html, /class="hnAds"/);
  assert.match(html, /Ship faster with automated security scanning/);
  assert.doesNotMatch(html, /class="hnImageGrid"/);
  assert.doesNotMatch(html, /<h1[^>]*>No-Images Fixture/, 'fallback body must not be used when --content is given');
  assert.match(stdout, /custom body present: yes/);
});

test('04-programmatic-and-errors renders via renderHn() and reports unknown templates', (t) => {
  const { stdout, outDir, read } = runExample(t, '04-programmatic-and-errors.mjs');
  const html = read('04-programmatic.html');
  assertHnDocument(html);
  assert.match(html, /<title>Programmatic HN example<\/title>/);
  assert.match(html, /mcnPreviewText[^>]*>Rendered with renderHn\(\) directly</);
  assert.doesNotMatch(html, /class="hnAds"/);
  assert.equal(imageCells(html), 3);
  // Odd image count: the last row is padded with an empty cell.
  assert.match(html, /<td width="50%"><\/td>/);
  assert.match(stdout, /unknown template exit code: 1/);
  assert.match(stdout, /unknown --template "does-not-exist" \(supported: hn, hn-without-ads\)/);
  assert.equal(fs.existsSync(path.join(outDir, '04-never-written.html')), false);
});

