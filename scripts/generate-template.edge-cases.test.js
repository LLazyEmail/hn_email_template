/**
 * generate-template.edge-cases.test.js
 * Edge-case coverage for the HN generator (scripts/generate-template.js,
 * scripts/hn-parts.js, scripts/hn-blocks.js) and the CLI.
 * Run with: cd scripts && npm test   (node --test ./*.test.js)
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { renderHn } from './generate-template.js';
import { adsHtml, imageGridHtml } from './hn-blocks.js';
import { footerHtml, headHtml, preheaderHtml, mainHtml, FOOTER_DEFAULTS, SOCIAL_LINKS } from './hn-parts.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const cli = path.join(here, 'generate-template.js');
const repoRoot = path.resolve(here, '..');

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hn-edge-'));
const writeJson = (dir, name, value) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
  return file;
};
const runCli = (args, cwd) =>
  spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', timeout: 20000 });

const count = (html, re) => (html.match(re) || []).length;
const img = (index, extra = {}) => ({ [`image${index}`]: { src: `https://example.com/${index}.png`, ...extra } });

describe('renderHn: title / preview escaping', () => {
  const data = { title: '<b>T</b> & "q"', preview: "<i>P</i> & 'x'" };

  test('escapes title inside <title>', () => {
    const html = renderHn({ data });
    assert.ok(html.includes('<title>&lt;b&gt;T&lt;/b&gt; &amp; &quot;q&quot;</title>'));
    assert.ok(!html.includes('<title><b>'));
  });

  test('escapes preview inside the preheader', () => {
    const html = renderHn({ data });
    assert.match(html, /mcnPreviewText[^>]*>&lt;i&gt;P&lt;\/i&gt; &amp; &#39;x&#39;</);
  });

  test('escapes title and preview in the generated fallback content block', () => {
    const html = renderHn({ data });
    assert.ok(html.includes('<h1 style="margin: 0 0 8px 0;">&lt;b&gt;T&lt;/b&gt; &amp; &quot;q&quot;</h1>'));
    assert.ok(html.includes('<p style="margin: 0;">&lt;i&gt;P&lt;/i&gt; &amp; &#39;x&#39;</p>'));
  });

  test('plain titles are unchanged by escaping', () => {
    const html = renderHn({ data: { title: 'Secrets Of High-Performing Teams: Part II' } });
    assert.ok(html.includes('<title>Secrets Of High-Performing Teams: Part II</title>'));
  });

  test('explicit content HTML is inserted verbatim (not escaped)', () => {
    const html = renderHn({ data: { title: 'T' }, content: '<p class="custom">Body &amp; more</p>' });
    assert.ok(html.includes('<p class="custom">Body &amp; more</p>'));
    assert.ok(!html.includes('<h1'));
  });
});

describe('renderHn: missing fields and defaults', () => {
  test('no arguments at all renders the default title and no blocks', () => {
    const html = renderHn();
    assert.ok(html.includes('<title>[Generated Template]</title>'));
    assert.match(html, /^<!DOCTYPE html PUBLIC "-\/\/W3C\/\/DTD XHTML 1.0 Transitional/);
    assert.ok(!html.includes('class="hnAds"'));
    assert.ok(!html.includes('class="hnImageGrid"'));
  });

  test('empty-string title falls back to the default title', () => {
    assert.ok(renderHn({ data: { title: '' } }).includes('<title>[Generated Template]</title>'));
  });

  test('numeric title is rendered as text', () => {
    assert.ok(renderHn({ data: { title: 42 } }).includes('<title>42</title>'));
  });

  test('empty ads and images arrays render neither block', () => {
    const html = renderHn({ data: { title: 'M', ads: [], images: [] } });
    assert.ok(!html.includes('class="hnAds"'));
    assert.ok(!html.includes('class="hnImageGrid"'));
    assert.ok(html.includes('id="templateFooter"'));
  });

  test('unknown templateId behaves like "hn" (ads included)', () => {
    const html = renderHn({ data: { ads: [{ slogan: 'S' }] }, templateId: 'something-else' });
    assert.ok(html.includes('class="hnAds"'));
  });

  test('footer overrides from data.footer replace only the given fields', () => {
    const html = renderHn({ data: { footer: { unsubscribe: '<a href="#u">opt out</a>' } } });
    assert.ok(html.includes('<a href="#u">opt out</a>'));
    assert.ok(!html.includes('*|UNSUB|*'));
    assert.ok(html.includes('PO Box 2206'));
  });
});

describe('adsHtml', () => {
  test('returns empty string for missing, empty or link-only ads', () => {
    assert.equal(adsHtml(), '');
    assert.equal(adsHtml([]), '');
    assert.equal(adsHtml([{ link: 'https://example.com' }]), '');
  });

  test('merges slogan / link / logo split across entries', () => {
    const html = adsHtml([{ slogan: 'Buy' }, { link: 'https://example.com/a?b=1&c=2' }, { logo: 'https://example.com/l.png' }]);
    assert.equal(count(html, /href="https:\/\/example.com\/a\?b=1&amp;c=2"/g), 2);
    assert.ok(html.includes('alt="Buy"'));
    assert.ok(html.includes('>Buy</a>'));
  });

  test('logo without slogan uses alt="Sponsor" and href="#"', () => {
    const html = adsHtml([{ logo: 'l.png' }]);
    assert.ok(html.includes('alt="Sponsor"'));
    assert.ok(html.includes('href="#"'));
    assert.ok(!html.includes('<p '));
  });

  test('later entries override earlier ones for the same key', () => {
    const html = adsHtml([{ slogan: 'first' }, { slogan: 'second' }]);
    assert.ok(html.includes('second'));
    assert.ok(!html.includes('first'));
  });

  test('escapes slogan and link', () => {
    const html = adsHtml([{ slogan: 'a"b<c' }, { link: '" onclick="x' }]);
    assert.ok(html.includes('a&quot;b&lt;c'));
    assert.ok(!html.includes('onclick="x"'));
  });

  test('null entries inside ads are ignored', () => {
    assert.ok(adsHtml([null, { slogan: 'S' }]).includes('>S</a>'));
  });

  test('non-array ads do not throw (regression)', () => {
    assert.equal(adsHtml({ slogan: 'S' }), '');
    assert.equal(adsHtml('S'), '');
    assert.equal(adsHtml(null), '');
  });
});

describe('imageGridHtml', () => {
  test('returns empty string for missing / empty / src-less images', () => {
    assert.equal(imageGridHtml(), '');
    assert.equal(imageGridHtml([]), '');
    assert.equal(imageGridHtml([{}, { image1: { link: 'x' } }]), '');
  });

  test('image without link links to its own src', () => {
    const html = imageGridHtml([img(1)]);
    assert.ok(html.includes('<a href="https://example.com/1.png" target="_blank">'));
  });

  test('odd count pads the last row with an empty cell', () => {
    const html = imageGridHtml([img(1), img(2), img(3)]);
    assert.equal(count(html, /<tr>/g), 2);
    assert.equal(count(html, /<td width="50%"><\/td>/g), 1);
    assert.ok(html.includes('alt="Image 3"'));
  });

  test('even count needs no padding', () => {
    const html = imageGridHtml([img(1), img(2)]);
    assert.equal(count(html, /<tr>/g), 1);
    assert.equal(count(html, /<td width="50%"><\/td>/g), 0);
  });

  test('escapes src and link attribute values', () => {
    const html = imageGridHtml([{ image1: { src: 'a" onerror="x', link: '" onclick="x' } }]);
    assert.ok(html.includes('src="a&quot; onerror=&quot;x"'));
    assert.ok(!html.includes('onerror="x"'));
  });

  test('skips null and primitive entries but keeps numbering contiguous (regression)', () => {
    const html = imageGridHtml([img(1), null, 'junk', {}, img(2)]);
    assert.equal(count(html, /alt="Image \d"/g), 2);
    assert.ok(html.includes('alt="Image 2"'));
    assert.ok(!html.includes('alt="Image 3"'));
  });

  test('non-array images return empty string (regression)', () => {
    assert.equal(imageGridHtml({ a: 1 }), '');
    assert.equal(imageGridHtml(null), '');
  });

  test('custom column count lays out rows', () => {
    const html = imageGridHtml([img(1), img(2), img(3), img(4)], 3);
    assert.equal(count(html, /<tr>/g), 2);
    assert.equal(count(html, /<td width="50%"><\/td>/g), 2);
  });

  test('non-positive / non-integer column count falls back to 2 (regression: infinite loop)', () => {
    for (const columns of [0, -1, 1.5, NaN, '2']) {
      const html = imageGridHtml([img(1), img(2), img(3)], columns);
      assert.equal(count(html, /<tr>/g), 2, `columns=${columns}`);
    }
  });
});

describe('hn-parts slots', () => {
  test('footer uses defaults when called without arguments', () => {
    const html = footerHtml();
    for (const key of ['copyright', 'address', 'unsubscribe', 'sponsor']) {
      assert.ok(html.includes(FOOTER_DEFAULTS[key]), key);
    }
    assert.equal(count(html, /<img src="https:\/\/creative-images-upld/g), SOCIAL_LINKS.length);
  });

  test('footer default copyright carries the current year', () => {
    assert.ok(FOOTER_DEFAULTS.copyright.includes(String(new Date().getFullYear())));
  });

  test('footer tolerates null / string params by falling back to defaults', () => {
    assert.ok(footerHtml(null).includes('PO Box 2206'));
    assert.ok(footerHtml('str').includes('*|UNSUB|*'));
  });

  test('head, preheader and main slots render their inputs', () => {
    assert.ok(headHtml({ title: 'X' }).includes('<title>X</title>'));
    assert.ok(preheaderHtml({ preview: 'P' }).includes('>P</span>'));
    const main = mainHtml({ content: 'C', footer: 'F', logoTop: 'TOP', logoBottom: 'BOT' });
    assert.ok(main.includes('id="templatePreheader">TOP'));
    assert.ok(main.includes('id="templateHeader">C'));
    assert.ok(main.includes('id="templateBody">BOT'));
    assert.ok(main.includes('F'));
  });
});

describe('CLI', () => {
  test('--help prints usage and exits 0', () => {
    const result = runCli(['--help'], tmpDir());
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Usage:/);
    assert.match(result.stdout, /--template/);
  });

  test('default data renders content2 into generated/hn.html relative to CWD', () => {
    const dir = tmpDir();
    const result = runCli([], dir);
    assert.equal(result.status, 0, result.stderr);
    const out = fs.readFileSync(path.join(dir, 'generated', 'hn.html'), 'utf8');
    assert.ok(out.includes('class="hnAds"'));
    assert.match(result.stdout, /\[generate-template\] generated:/);
  });

  test('space-separated flags and JSON data (uppercase extension)', () => {
    const dir = tmpDir();
    const data = writeJson(dir, 'd.JSON', { title: 'JSON title', preview: 'p' });
    const result = runCli(['--data', data, '--out', 'spaced.html'], dir);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.readFileSync(path.join(dir, 'spaced.html'), 'utf8').includes('<title>JSON title</title>'));
  });

  test('--content inserts the file and suppresses the fallback block', () => {
    const dir = tmpDir();
    const data = writeJson(dir, 'd.json', { title: 'T' });
    fs.writeFileSync(path.join(dir, 'c.html'), '<p>CONTENT-FILE</p>');
    const result = runCli([`--data=${data}`, '--content=c.html', '--out=o.html'], dir);
    assert.equal(result.status, 0, result.stderr);
    const out = fs.readFileSync(path.join(dir, 'o.html'), 'utf8');
    assert.ok(out.includes('<p>CONTENT-FILE</p>'));
    assert.ok(!out.includes('<h1'));
  });

  test('creates missing output directories', () => {
    const dir = tmpDir();
    const data = writeJson(dir, 'd.json', { title: 'T' });
    const result = runCli([`--data=${data}`, '--out=a/b/c/o.html'], dir);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.existsSync(path.join(dir, 'a', 'b', 'c', 'o.html')));
  });

  test('hn-without-ads default output name and no ads block', () => {
    const dir = tmpDir();
    const result = runCli(['--template=hn-without-ads'], dir);
    assert.equal(result.status, 0, result.stderr);
    const out = fs.readFileSync(path.join(dir, 'generated', 'hn-without-ads.html'), 'utf8');
    assert.ok(!out.includes('class="hnAds"'));
    assert.ok(out.includes('class="hnImageGrid"'));
  });

  test('named-export-only data module is accepted', () => {
    const dir = tmpDir();
    fs.writeFileSync(path.join(dir, 'named.mjs'), 'export const title = "Named";\n');
    const result = runCli(['--data=named.mjs', '--out=o.html'], dir);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.readFileSync(path.join(dir, 'o.html'), 'utf8').includes('<title>Named</title>'));
  });

  test('repo fixtures render (minimal, no-images)', () => {
    const dir = tmpDir();
    for (const name of ['minimal', 'no-images']) {
      const result = runCli([`--data=${path.join(repoRoot, 'Work', 'fixtures', `${name}.json`)}`, `--out=${name}.html`], dir);
      assert.equal(result.status, 0, result.stderr);
    }
    assert.ok(!fs.readFileSync(path.join(dir, 'minimal.html'), 'utf8').includes('class="hnAds"'));
    const noImages = fs.readFileSync(path.join(dir, 'no-images.html'), 'utf8');
    assert.ok(noImages.includes('class="hnAds"'));
    assert.ok(!noImages.includes('class="hnImageGrid"'));
    const minimal = JSON.parse(fs.readFileSync(path.join(repoRoot, 'Work/fixtures/minimal.json'), 'utf8'));
    assert.ok(fs.readFileSync(path.join(dir, 'minimal.html'), 'utf8').includes(`<title>${minimal.title}</title>`));
  });

  test('malformed dataset entries (null image, non-array ads) still generate (regression)', () => {
    const dir = tmpDir();
    const data = writeJson(dir, 'd.json', { title: 'T', ads: { slogan: 'x' }, images: [null, img(1)] });
    const result = runCli([`--data=${data}`, '--out=o.html'], dir);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.readFileSync(path.join(dir, 'o.html'), 'utf8').includes('alt="Image 1"'));
  });

  test('bare --template / --out flags without a value are rejected', () => {
    for (const flag of ['--template', '--out']) {
      const result = runCli([flag], tmpDir());
      assert.equal(result.status, 1, flag);
      assert.match(result.stderr, new RegExp(`${flag} must be a non-empty string`));
    }
  });

  test('unknown --template fails with a clear message', () => {
    const dir = tmpDir();
    const result = runCli(['--template=nope', '--out=o.html'], dir);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /unknown --template "nope" \(supported: hn, hn-without-ads\)/);
    assert.ok(!fs.existsSync(path.join(dir, 'o.html')));
  });

  test('missing --data file fails with ENOENT', () => {
    const result = runCli(['--data=missing.json', '--out=o.html'], tmpDir());
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ENOENT/);
  });

  test('missing --content file fails with ENOENT', () => {
    const dir = tmpDir();
    const data = writeJson(dir, 'd.json', { title: 'T' });
    const result = runCli([`--data=${data}`, '--content=missing.html', '--out=o.html'], dir);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ENOENT/);
  });

  test('invalid JSON data fails', () => {
    const dir = tmpDir();
    writeJson(dir, 'bad.json', '{not json');
    const result = runCli(['--data=bad.json', '--out=o.html'], dir);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /\[generate-template\] failed:/);
  });

  test('empty --out= falls back to the default output path', () => {
    const dir = tmpDir();
    const result = runCli(['--out='], dir);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.existsSync(path.join(dir, 'generated', 'hn.html')));
  });

  test('empty --template= falls back to hn', () => {
    const dir = tmpDir();
    const result = runCli(['--template=', '--out=o.html'], dir);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.readFileSync(path.join(dir, 'o.html'), 'utf8').includes('class="hnAds"'));
  });
});
