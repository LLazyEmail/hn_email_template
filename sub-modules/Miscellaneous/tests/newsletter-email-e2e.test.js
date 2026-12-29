/**
 * @jest-environment node
 *
 * Builds Miscellaneous in isolation and assembles complete HTML emails with
 * the current newsletter layout from scripts/hn-parts.js.
 * Run from sub-modules/Miscellaneous: npm test
 */
/* global describe, test, expect, beforeAll, afterAll, jest */

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const { config } = require('../src/config');

const packageRoot = path.resolve(__dirname, '..');
const layoutPath = path.resolve(packageRoot, '../../scripts/hn-parts.js');

let tempDir = null;
let layout = null;
let cjs = null;
let browser = null;
let buildDir = null;

/** Run a local Node process and return its standard output. */
function runNode(args, cwd = packageRoot) {
  const result = spawnSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, NODE_ENV: 'production', BABEL_ENV: 'production' },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `Node exited with ${result.status}: ${result.stderr || result.stdout}`
    );
  }
  return result.stdout;
}

/** Collect attributes from all opening tags with the given name. */
function elements(html, name) {
  return (html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || []).map(
    (tag) => {
      const result = {};
      for (const match of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) {
        result[match[1]] = match[2];
      }
      return result;
    }
  );
}

/** Escape plain text for use in generated HTML. */
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Verify that the generated email has properly nested markup.
function assertBalanced(html) {
  const voids = new Set(['br', 'img', 'link', 'meta', 'hr']);
  const stack = [];
  // Tokenize in one pass so comments and CSS are never rewritten as markup.
  const tokens =
    /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<style\b[^>]*>[\s\S]*?<\/style>|<\/?([a-z][\w:-]*)\b[^>]*>/gi;
  for (const match of html.matchAll(tokens)) {
    if (!match[1]) continue;
    const name = match[1].toLowerCase();
    if (voids.has(name) || match[0].endsWith('/>')) continue;
    if (match[0].startsWith('</')) {
      expect({ closing: name, open: stack.pop() }).toEqual({
        closing: name,
        open: name,
      });
    } else {
      stack.push(name);
    }
  }
  expect(stack).toEqual([]);
}

/** Create newsletter data with optional overrides. */
function fixture(overrides = {}) {
  return {
    ...config,
    title: 'Weekly newsletter',
    body: 'Stories from this week.',
    preview: 'Read the latest stories',
    ...overrides,
  };
}

/** Render a complete newsletter email from built components and the HN layout. */
function renderEmail(misc, data) {
  const footer = layout.footerHtml({
    copyright: misc.copyrightsComponent(),
    address: misc.addressComponent(data),
    unsubscribe: misc.unsubscribeComponent(data),
    sponsor: misc.newsletterSponsorshipLinkComponent(data),
  });
  return [
    '<!DOCTYPE html>',
    '<html>',
    layout
      .headHtml({ title: escapeHtml(data.title) })
      .replace('</head>', `${misc.fontsComponent()}\n</head>`),
    '<body>',
    layout.preheaderHtml({ preview: escapeHtml(data.preview) }),
    layout.mainHtml({
      content: `<h1>${escapeHtml(data.title)}</h1><p>${escapeHtml(
        data.body
      )}</p>`,
      footer,
      logoTop: '<p>Hacker Noon</p>',
    }),
    '</body>',
    '</html>',
  ].join('\n');
}

/** Return the footer portion of a rendered email. */
function footerOf(html) {
  const marker = html.indexOf('id="templateFooter"');
  expect(marker).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf('<td', marker));
}

// The consumer pipeline reads JSON, renders first, then writes the output file.
function generateFile(misc, sourceFile, outputFile) {
  const data = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));
  const html = renderEmail(misc, data);
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, html, 'utf8');
  return html;
}

/** Write newsletter input data to a temporary JSON file. */
function inputFile(name, data) {
  const file = path.join(tempDir, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(data), 'utf8');
  return file;
}

/** Assert that generating an email from invalid data reports the expected error. */
function expectGenerationError(misc, data, output, message) {
  expect(() => generateFile(misc, inputFile('invalid', data), output)).toThrow(
    message
  );
}

beforeAll(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hn email e2e-'));
  buildDir = path.join(tempDir, 'package');
  fs.mkdirSync(buildDir);
  fs.cpSync(path.join(packageRoot, 'src'), path.join(buildDir, 'src'), {
    recursive: true,
  });
  for (const file of ['package.json', 'rollup.config.js', '.babelrc']) {
    fs.copyFileSync(path.join(packageRoot, file), path.join(buildDir, file));
  }
  fs.symlinkSync(
    path.join(packageRoot, 'node_modules'),
    path.join(buildDir, 'node_modules'),
    'dir'
  );

  const rollup = require.resolve('rollup/dist/bin/rollup', {
    paths: [packageRoot],
  });
  runNode([rollup, '-c', '--bundleConfigAsCjs'], buildDir);

  cjs = createRequire(path.join(buildDir, 'package.json'))(
    './dist/index.cjs.js'
  );
  const context = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(buildDir, 'dist/index.iife.js'), 'utf8'),
    context
  );
  browser = context.newsletterLayoutsMiscPlainJS;

  // The layout module has no dependencies; load it without the private runtime package.
  const localRequire = createRequire(path.join(packageRoot, 'package.json'));
  const transformed = localRequire('@babel/core').transformSync(
    fs.readFileSync(layoutPath, 'utf8'),
    {
      filename: layoutPath,
      configFile: false,
      babelrc: false,
      cwd: packageRoot,
      plugins: [
        localRequire.resolve('@babel/plugin-transform-modules-commonjs'),
      ],
    }
  ).code;
  const loaded = { exports: {} };
  vm.runInThisContext(`(function (exports, module) {\n${transformed}\n})`)(
    loaded.exports,
    loaded
  );
  layout = loaded.exports;
}, 60000);

afterAll(() => {
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('end-to-end newsletter email generation', () => {
  test('generates a complete UTF-8 email from JSON into a nested output directory', () => {
    const input = inputFile('default', fixture());
    const output = path.join(
      tempDir,
      'generated',
      'nested output',
      'email.html'
    );
    generateFile(cjs, input, output);
    const html = fs.readFileSync(output, 'utf8');

    expect(html.startsWith('<!DOCTYPE html>\n<html>')).toBe(true);
    expect(html.endsWith('</body>\n</html>')).toBe(true);
    for (const tag of ['html', 'head', 'body', 'title']) {
      expect(elements(html, tag)).toHaveLength(1);
    }
    expect(html).toContain('<title>Weekly newsletter</title>');
    expect(html).toContain('<p>Stories from this week.</p>');
    expect(html).toContain('Read the latest stories');
    expect(elements(html, 'meta')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ charset: 'UTF-8' }),
        expect.objectContaining({ name: 'viewport' }),
      ])
    );
    assertBalanced(html);
  });

  test('orders the article and footer sections and keeps font links in the head', () => {
    const html = renderEmail(cjs, fixture());
    const positions = [
      'id="bodyTable"',
      'id="templatePreheader"',
      'id="templateHeader"',
      'id="templateBody"',
      'id="templateFooter"',
    ].map((marker) => html.indexOf(marker));

    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));

    const head = html.slice(html.indexOf('<head>'), html.indexOf('</head>'));
    const links = elements(head, 'link');
    expect(links).toHaveLength(2);
    expect(links[0]).toEqual(links[1]);
    expect(links[0].rel).toBe('stylesheet');
    expect(new URL(links[0].href).protocol).toBe('https:');
    expect(elements(html.slice(html.indexOf('<body>')), 'link')).toEqual([]);

    const footer = footerOf(html);
    const order = [
      'Copyright ©',
      'Our mailing address is:',
      '>unsubscribe<',
      'Click Here To Sponsor A Newsletter by Hacker Noon',
    ].map((text) =>
      footer.replace(/>\s+/g, '>').replace(/\s+</g, '<').indexOf(text)
    );
    expect(order.every((position) => position >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  test('produces identical email markup from CommonJS, browser, and ES module builds', () => {
    const data = fixture();
    const loader = path.join(tempDir, 'esm-render.mjs');
    fs.writeFileSync(
      loader,
      [
        'const { default: misc } = await import(process.argv[2]);',
        'const data = JSON.parse(process.argv[3]);',
        'process.stdout.write(JSON.stringify({',
        '  copyrightsComponent: misc.copyrightsComponent(),',
        '  addressComponent: misc.addressComponent(data),',
        '  unsubscribeComponent: misc.unsubscribeComponent(data),',
        '  newsletterSponsorshipLinkComponent: misc.newsletterSponsorshipLinkComponent(data),',
        '  fontsComponent: misc.fontsComponent(),',
        '}));',
      ].join('\n')
    );
    const samples = JSON.parse(
      runNode([
        loader,
        pathToFileURL(path.join(buildDir, 'dist/index.es.js')).href,
        JSON.stringify(data),
      ])
    );
    const esm = Object.fromEntries(
      Object.entries(samples).map(([key, value]) => [key, () => value])
    );

    expect(Object.keys(cjs).sort()).toEqual(Object.keys(samples).sort());
    expect(Object.keys(browser).sort()).toEqual(Object.keys(cjs).sort());
    const html = renderEmail(cjs, data);
    expect(renderEmail(browser, data)).toBe(html);
    expect(renderEmail(esm, data)).toBe(html);
  });

  test('uses email-safe tables, inline styles, and images with alternative text', () => {
    const html = renderEmail(cjs, fixture());
    const tables = elements(html, 'table');

    expect(tables.length).toBeGreaterThanOrEqual(3);
    for (const table of tables) expect(table.width).toBeDefined();
    expect(html).not.toMatch(
      /<(script|iframe|form|object|embed|video|audio)\b/i
    );
    expect(html).not.toMatch(/display\s*:\s*(inline-)?(flex|grid)\b/i);
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    expect(html).not.toMatch(/javascript\s*:/i);

    const images = elements(html, 'img');
    expect(images).toHaveLength(layout.SOCIAL_LINKS.length);
    for (const image of images) {
      expect(image.alt).toBeTruthy();
      expect(Number(image.width)).toBeGreaterThan(0);
      expect(Number(image.height)).toBeGreaterThan(0);
      expect(image.src).toMatch(/^https:\/\//);
    }

    const links = elements(footerOf(html), 'a');
    const unsubscribe = links.find((link) => link.href === config.unsubscribe);
    const sponsor = links.find((link) => link.href === config.contact);
    for (const link of [unsubscribe, sponsor]) {
      expect(link).toBeDefined();
      expect(link.style).toContain('mso-line-height-rule: exactly');
      expect(link.style).toContain('text-decoration: underline');
    }
    expect(sponsor.target).toBe('_blank');
  });

  test.each([
    ['Mailchimp merge tag', '*|UNSUB|*'],
    ['double-brace merge tag', '{{unsubscribe_url}}'],
    [
      'query string and fragment',
      'https://example.com/unsubscribe?id=123&token=a%2Bb&lang=uk#confirm',
    ],
    ['mailto link', 'mailto:editor@example.com?subject=Unsubscribe'],
  ])('preserves unsubscribe links using %s', (_name, unsubscribe) => {
    const html = renderEmail(
      cjs,
      fixture({ unsubscribe, contact: 'https://sponsor.example.com/?a=1&b=2' })
    );
    const links = elements(footerOf(html), 'a').map((link) => link.href);
    expect(links).toContain(unsubscribe);
    expect(links).toContain('https://sponsor.example.com/?a=1&b=2');
    assertBalanced(html);
  });

  test('round-trips Unicode and preformatted address markup through a file', () => {
    const data = fixture({
      title: 'Новини <&> "сьогодні"',
      body: "Reader's digest",
      preview: 'Щотижневий огляд 📰',
      mailingAddress: 'Київ, Україна 🇺🇦<br>Floor 2 &amp; 3',
    });
    const output = path.join(tempDir, 'unicode.html');
    generateFile(cjs, inputFile('unicode', data), output);
    const html = fs.readFileSync(output, 'utf8');

    expect(html).toContain('Київ, Україна 🇺🇦<br>Floor 2 &amp; 3');
    expect(html).not.toContain('&amp;amp;');
    expect(html).toContain(
      '<title>Новини &lt;&amp;&gt; &quot;сьогодні&quot;</title>'
    );
    expect(html).toContain('Reader&#39;s digest');
    expect(html).toContain('Щотижневий огляд 📰');
    assertBalanced(html);
  });

  test('keeps the footer when the article and preview are empty', () => {
    const html = renderEmail(
      cjs,
      fixture({ title: '', body: '', preview: '' })
    );
    expect(html).toContain('<title></title>');
    expect(html).toContain('<h1></h1><p></p>');
    expect(footerOf(html)).toContain(config.mailingAddress);
    expect(html).not.toMatch(/>\s*(undefined|null|\[object Object\])\s*</);
    assertBalanced(html);
  });

  test('renders independent frozen inputs without leaking data between issues', () => {
    const first = Object.freeze(
      fixture({ unsubscribe: 'https://example.com/first' })
    );
    const second = Object.freeze(
      fixture({
        mailingAddress: 'Second address',
        unsubscribe: 'https://example.com/second',
      })
    );
    const firstEmail = renderEmail(cjs, first);
    const secondEmail = renderEmail(cjs, second);

    expect(renderEmail(cjs, first)).toBe(firstEmail);
    expect(firstEmail).toContain('https://example.com/first');
    expect(firstEmail).not.toContain('https://example.com/second');
    expect(secondEmail).toContain('Second address');
    expect(secondEmail).not.toContain('https://example.com/first');
    expect(secondEmail).not.toContain(config.mailingAddress);
  });

  test('replaces a previously generated longer email completely', () => {
    const output = path.join(tempDir, 'overwrite.html');
    generateFile(
      cjs,
      inputFile('long', fixture({ body: 'Long story. '.repeat(500) })),
      output
    );
    const short = fixture({ body: 'Short story.' });
    generateFile(cjs, inputFile('short', short), output);

    expect(fs.readFileSync(output, 'utf8')).toBe(renderEmail(cjs, short));
  });

  test.each([
    ['mailingAddress', 'addressComponent'],
    ['unsubscribe', 'unsubscribeComponent'],
    ['contact', 'newsletterSponsorshipLinkComponent'],
  ])(
    'rejects invalid %s without creating output directories',
    (field, component) => {
      const output = path.join(tempDir, `invalid-${field}`, 'email.html');
      const missing = fixture();
      delete missing[field];
      expect(() =>
        generateFile(cjs, inputFile('missing', missing), output)
      ).toThrow(
        `[Miscellaneous.${component}] Missing required param "${field}".`
      );

      for (const value of [null, '', ' \n\t ', 0, false, [], {}]) {
        expectGenerationError(
          browser,
          fixture({ [field]: value }),
          output,
          `[Miscellaneous.${component}]`
        );
      }
      expect(fs.existsSync(path.dirname(output))).toBe(false);
    }
  );

  test('preserves existing output after invalid data and succeeds on retry', () => {
    const output = path.join(tempDir, 'recovery.html');
    const input = inputFile('recovery', fixture());
    const previous = generateFile(cjs, input, output);

    fs.writeFileSync(input, '{"title": ', 'utf8');
    expect(() => generateFile(cjs, input, output)).toThrow(SyntaxError);
    expect(fs.readFileSync(output, 'utf8')).toBe(previous);

    inputFile('recovery', fixture({ unsubscribe: '' }));
    let error = null;
    try {
      generateFile(cjs, input, output);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('MiscValidationError');
    expect(fs.readFileSync(output, 'utf8')).toBe(previous);

    inputFile('recovery', fixture({ title: 'Recovered' }));
    expect(generateFile(cjs, input, output)).toContain(
      '<title>Recovered</title>'
    );
  });

  test('updates the copyright year when a new year starts', () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date(2026, 11, 31, 23, 59, 59));
      expect(renderEmail(cjs, fixture())).toContain(
        'Copyright © 2026 Hacker Noon. All rights reserved.'
      );

      jest.setSystemTime(new Date(2027, 0, 1, 0, 0, 1));
      const after = renderEmail(cjs, fixture());
      expect(after).toContain(
        'Copyright © 2027 Hacker Noon. All rights reserved.'
      );
      expect(after).not.toContain('Copyright © 2026');
    } finally {
      jest.useRealTimers();
    }
  });
});
