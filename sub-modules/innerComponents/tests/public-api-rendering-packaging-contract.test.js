/**
 * Public API, email rendering, and packaging contracts for the published
 * Hacker Noon body components. Builds into an isolated directory so the
 * suite also works on a fresh checkout without changing the local dist/.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import vm from 'vm';
import { execFileSync } from 'child_process';
import body, {
  innerContentComponent,
  previewTextWrapperComponent,
  checkingPreviewText,
} from '../src';

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(
  fs.readFileSync(path.join(root, 'package.json'), 'utf8')
);
const componentNames = [
  'ctaComponent',
  'headlineComponent',
  'innerContentComponent',
  'logoBottomComponent',
  'logoTopComponent',
  'previewTextComponent',
  'previewTextWrapperComponent',
  'sectionComponent',
  'sponsorComponent',
];
const namedExports = [
  'checkingPreviewText',
  'innerContentComponent',
  'previewTextWrapperComponent',
];

const sponsor = Object.freeze({
  href: 'https://example.com/sponsor?a=1&b=2',
  src: 'https://example.com/sponsor.png',
  content: 'Featured sponsor',
});

// Shared rendering routine, serialized below to exercise native ESM in a child process.
function renderAll(api, fixture) {
  return {
    ctaComponent: api.ctaComponent(),
    headlineComponent: api.headlineComponent('Newsletter headline'),
    innerContentComponent: api.innerContentComponent(),
    logoBottomComponent: api.logoBottomComponent(),
    logoTopComponent: api.logoTopComponent(),
    previewTextComponent: api.previewTextComponent({
      content: 'Preview summary',
    }),
    previewTextWrapperComponent: api.previewTextWrapperComponent(
      '<span>Preview summary</span>'
    ),
    sectionComponent: api.sectionComponent('<p>Article body</p>'),
    sponsorComponent: api.sponsorComponent(fixture),
  };
}

const render = (api) => renderAll(api, sponsor);
function withoutComments(html) {
  const opening = '<!--';
  const closing = '-->';
  const parts = [];
  let cursor = 0;
  while (cursor < html.length) {
    const start = html.indexOf(opening, cursor);
    if (start === -1) {
      parts.push(html.slice(cursor));
      break;
    }
    parts.push(html.slice(cursor, start));
    const end = html.indexOf(closing, start + opening.length);
    if (end === -1) {
      throw new Error('Unterminated HTML comment');
    }
    cursor = end + closing.length;
  }
  return parts.join('');
}

function expectCleanHtml(html) {
  expect(typeof html).toBe('string');
  expect(html.trim().length).toBeGreaterThan(0);
  expect(html).not.toMatch(/\b(?:undefined|NaN)\b|\[object Object\]/);
}

// Check that email table structure is properly nested.
function expectBalancedTables(html) {
  const stack = [];
  for (const match of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b[^>]*>/g)) {
    const closing = match[1] === '/';
    const tag = match[2].toLowerCase();
    if (!['table', 'tbody', 'thead', 'tfoot', 'tr', 'td', 'th'].includes(tag))
      continue;
    if (closing) {
      expect(stack.pop()).toBe(tag);
    } else {
      const parent = stack[stack.length - 1];
      if (['td', 'th'].includes(tag)) expect(parent).toBe('tr');
      else if (tag === 'tr')
        expect(['table', 'tbody', 'thead', 'tfoot']).toContain(parent);
      else if (['tbody', 'thead', 'tfoot'].includes(tag))
        expect(parent).toBe('table');
      stack.push(tag);
    }
  }
  expect(stack).toEqual([]);
}

function expectEmailDocument(html) {
  expectCleanHtml(html);
  expect(html).toMatch(/^\s*<!DOCTYPE html>/);
  for (const tag of ['html', 'head', 'body']) {
    expect(
      html.match(new RegExp(`<${tag}(?:\\s[^>]*)?>`, 'gi')) || []
    ).toHaveLength(1);
    expect(html.match(new RegExp(`</${tag}>`, 'gi')) || []).toHaveLength(1);
  }
  expect(html.indexOf('<head')).toBeLessThan(html.indexOf('</head>'));
  expect(html.indexOf('</head>')).toBeLessThan(html.indexOf('<body'));
  expect(html.indexOf('<body')).toBeLessThan(html.indexOf('<table'));
  expect(html.lastIndexOf('</table>')).toBeLessThan(html.indexOf('</body>'));
  expect(html).toMatch(/<meta charset="UTF-8"\s*\/?>/i);
  expect(html).toMatch(
    /<meta name="viewport" content="width=device-width, initial-scale=1"\s*\/?>/i
  );
  expect(html).toMatch(/<table\b[^>]*\bid="bodyTable"/);
  expectBalancedTables(html);
}

function attributes(values) {
  return Object.entries(values)
    .map(([key, value]) => `${key}="${value}"`)
    .join(' ');
}

let temp = null;
let staged = null;
let builds = null;
let layout = null;

beforeAll(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hn-public-contract-'));
  staged = path.join(temp, 'package');
  fs.mkdirSync(staged);
  for (const entry of fs.readdirSync(root)) {
    if (['node_modules', 'dist', 'coverage'].includes(entry)) continue;
    fs.cpSync(path.join(root, entry), path.join(staged, entry), {
      recursive: true,
    });
  }
  fs.symlinkSync(
    path.join(root, 'node_modules'),
    path.join(staged, 'node_modules'),
    'dir'
  );
  execFileSync(
    process.execPath,
    [
      path.join(root, 'node_modules', 'rollup', 'dist', 'bin', 'rollup'),
      '-c',
      '--bundleConfigAsCjs',
    ],
    {
      cwd: staged,
      stdio: 'pipe',
      timeout: 60000,
      env: { ...process.env, NODE_ENV: 'production', BABEL_ENV: 'production' },
    }
  );

  const esmScript = [
    'import { pathToFileURL } from "node:url";',
    'const api = await import(pathToFileURL(process.argv[1]).href);',
    `const renderAll = ${renderAll.toString()};`,
    'process.stdout.write(JSON.stringify({',
    'keys: Object.keys(api).sort(),',
    'components: Object.keys(api.default).sort(),',
    'output: renderAll(api.default, JSON.parse(process.argv[2]))',
    '}));',
  ].join('\n');
  // Use an explicit module extension for compatibility with older Node 22 releases.
  const esmFile = path.join(temp, 'index.esm.mjs');
  fs.copyFileSync(path.resolve(staged, manifest.module), esmFile);
  const esm = JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        esmScript,
        esmFile,
        JSON.stringify(sponsor),
      ],
      { encoding: 'utf8', timeout: 30000 }
    )
  );

  const context = vm.createContext({});
  const browserFile = path.resolve(staged, manifest.browser);
  vm.runInContext(fs.readFileSync(browserFile, 'utf8'), context, {
    filename: browserFile,
  });
  builds = {
    cjs: require(path.resolve(staged, manifest.main)),
    browser: context.newsletterLayoutsBodyPlainJS,
    esm,
  };

  const layoutPath = path.resolve(root, '..', '..', 'scripts', 'hn-parts.js');
  const layoutScript = [
    'import { pathToFileURL } from "node:url";',
    'const m = await import(pathToFileURL(process.argv[1]).href);',
    'process.stdout.write(JSON.stringify({',
    'head: m.headHtml({ title: "Contract newsletter" }),',
    'preheader: m.preheaderHtml({ preview: "Contract preview" }),',
    'main: m.mainHtml({ content: "<!--CONTRACT_CONTENT-->", footer: m.footerHtml(),',
    'logoTop: "<!--CONTRACT_TOP-->", logoBottom: "<!--CONTRACT_BOTTOM-->" }),',
    'html: m.HTML_ATTRIBUTES, body: m.BODY_ATTRIBUTES',
    '}));',
  ].join('\n');
  layout = JSON.parse(
    execFileSync(
      process.execPath,
      ['--input-type=module', '-e', layoutScript, layoutPath],
      {
        encoding: 'utf8',
        timeout: 30000,
      }
    )
  );
}, 90000);

afterAll(() => {
  if (temp) fs.rmSync(temp, { recursive: true, force: true });
});

function composeEmail(content, api = body) {
  const main = layout.main
    .replace('<!--CONTRACT_CONTENT-->', () => content)
    .replace('<!--CONTRACT_TOP-->', () => api.logoTopComponent())
    .replace('<!--CONTRACT_BOTTOM-->', () => api.logoBottomComponent());
  return `<!DOCTYPE html>\n<html ${attributes(layout.html)}>${
    layout.head
  }<body ${attributes(layout.body)}>${layout.preheader}${main}</body></html>`;
}

describe('public API contracts', () => {
  test('exposes exactly the documented default component collection', () => {
    expect(Object.keys(body).sort()).toEqual(componentNames);
    for (const name of componentNames) {
      expect(typeof body[name]).toBe('function');
    }
  });

  test('named exports refer to the same components as the default export', () => {
    const defaults = new Map(Object.entries(body));
    expect(defaults.get('innerContentComponent')).toBe(innerContentComponent);
    expect(defaults.get('previewTextWrapperComponent')).toBe(
      previewTextWrapperComponent
    );
    expect(typeof checkingPreviewText).toBe('function');
    expect(checkingPreviewText('Preview summary')).toBeUndefined();
  });

  test.each(['cjs', 'browser'])(
    '%s build exposes the same public API and rendering',
    (format) => {
      const api = builds[format];
      for (const name of namedExports)
        expect(typeof api[name]).toBe('function');
      expect(Object.keys(api.default).sort()).toEqual(componentNames);
      for (const name of Object.keys(api)) {
        expect(['default', '__esModule', ...namedExports]).toContain(name);
      }
      expect(JSON.stringify(render(api.default))).toBe(
        JSON.stringify(render(body))
      );
      expect(api.innerContentComponent()).toBe(innerContentComponent());
      expect(api.previewTextWrapperComponent('Preview')).toBe(
        previewTextWrapperComponent('Preview')
      );
      expect(() => api.checkingPreviewText('')).toThrow('previewText');
    }
  );

  test('ES module build exposes the same public API and rendering', () => {
    expect(builds.esm.keys).toEqual(['default', ...namedExports].sort());
    expect(builds.esm.components).toEqual(componentNames);
    expect(builds.esm.output).toEqual(render(body));
  });
});

describe('email HTML rendering contracts', () => {
  test.each(componentNames)(
    '%s renders non-empty, deterministic, clean markup',
    (name) => {
      const first = render(body)[name];
      expectCleanHtml(first);
      expect(render(body)[name]).toBe(first);
      expectBalancedTables(first);
      expect(first).not.toMatch(/<(?:!DOCTYPE|html|body|script)\b/i);
      expect(first).not.toMatch(/display\s*:\s*(?:flex|grid)\b/i);
    }
  );

  test('composes a complete table-based newsletter in document order', () => {
    const content = [
      body.sectionComponent(
        `<h1>${body.headlineComponent('First article')}</h1>`
      ),
      body.sponsorComponent(sponsor),
      body.sectionComponent(body.ctaComponent()),
    ].join('\n');
    const html = composeEmail(content);
    expectEmailDocument(html);
    expect(html).toContain('xmlns:v="urn:schemas-microsoft-com:vml"');
    expect(html).toContain('xmlns:o="urn:schemas-microsoft-com:office:office"');
    const positions = [
      'id="templatePreheader"',
      'id="templateHeader"',
      'First article',
      'Featured sponsor',
      'Ready to Claim Your Internet Name',
      'id="templateBody"',
      'id="templateFooter"',
    ].map((marker) => html.indexOf(marker));
    for (const position of positions) expect(position).toBeGreaterThan(-1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(html).toContain('*|UNSUB|*');
  });

  test.each(['innerContentComponent', 'sectionComponent'])(
    '%s provides a full-width presentation table',
    (name) => {
      const html =
        name === 'sectionComponent' ? body[name]('<p>Body</p>') : body[name]();
      const firstTable = html.match(/<table\b[^>]*>/)[0];
      expect(firstTable).toMatch(/\bwidth="100%"/);
      expect(firstTable).toMatch(/\bborder="0"/);
      expect(firstTable).toMatch(/\bcellpadding="0"/);
      expect(firstTable).toMatch(/\bcellspacing="0"/);
    }
  );

  test('sections provide Outlook-specific wrappers and preserve trusted HTML fragments', () => {
    const fragment =
      '<h2>Trusted heading</h2><p>Read <a href="https://example.com">more</a>.</p>';
    const html = body.sectionComponent(fragment);
    expect(html).toContain(fragment);
    expect(html).toContain('<!--[if mso]>');
    expectBalancedTables(withoutComments(html));
  });

  test('preview text remains hidden from the visible email and inside its conditional wrapper', () => {
    const preview = body.previewTextComponent({ content: 'Hidden summary' });
    expect(preview).toMatch(/^<span class="mcnPreviewText"/);
    expect(preview).toContain('display: none;');
    expect(preview).toContain('mso-hide: all;');
    expect(preview).toContain('>Hidden summary</span>');
    const wrapped = previewTextWrapperComponent(preview);
    expect(wrapped.indexOf('<!--[if !gte mso 9]>')).toBe(0);
    expect(wrapped).toContain(preview);
    expect(wrapped.trim().endsWith('<!--<![endif]-->')).toBe(true);
  });

  test('components contain non-empty HTTPS links and images with alt attributes', () => {
    const output = render(body);
    let links = 0;
    let images = 0;
    for (const html of Object.values(output)) {
      for (const match of withoutComments(html).matchAll(
        /<(a|img)\b([^>]*)>/gi
      )) {
        const tag = match[1].toLowerCase();
        const value = match[2].match(
          tag === 'a' ? /\bhref="([^"]*)"/ : /\bsrc="([^"]*)"/
        );
        expect(value).not.toBeNull();
        expect(new URL(value[1]).protocol).toBe('https:');
        if (tag === 'a') links += 1;
        else {
          images += 1;
          expect(match[2]).toMatch(/\balt="[^"]*"/);
        }
      }
    }
    expect(links).toBeGreaterThan(0);
    expect(images).toBeGreaterThan(0);
    const html = output.sponsorComponent;
    expect(html.split(`href="${sponsor.href}"`)).toHaveLength(3);
    expect(html).toContain(`src="${sponsor.src}"`);
    expect(html).toContain(sponsor.content);
  });
});

describe('edge-case input contracts', () => {
  const invalid = [
    ['undefined', undefined],
    ['null', null],
    ['empty string', ''],
    ['whitespace', ' \t\n '],
    ['zero', 0],
    ['number', 42],
    ['NaN', NaN],
    ['boolean', false],
    ['object', {}],
    ['array', []],
  ];

  test.each(invalid)('strict components reject %s input', (_label, value) => {
    expect(() => body.headlineComponent(value)).toThrow(
      '[innerComponents.headlineComponent]'
    );
    expect(() => body.sectionComponent(value)).toThrow(
      '[innerComponents.sectionComponent]'
    );
    expect(() => body.previewTextComponent({ content: value })).toThrow(
      '[innerComponents.previewTextComponent]'
    );
    for (const field of ['href', 'src', 'content']) {
      expect(() =>
        body.sponsorComponent({ ...sponsor, [field]: value })
      ).toThrow(`"${field}"`);
    }
  });

  test('missing arguments and missing required fields fail explicitly', () => {
    for (const name of [
      'headlineComponent',
      'previewTextComponent',
      'previewTextWrapperComponent',
      'sectionComponent',
      'sponsorComponent',
    ]) {
      expect(() => body[name]()).toThrow();
    }
    expect(() => body.previewTextComponent({})).toThrow('"content"');
    expect(() => body.sponsorComponent({})).toThrow('"href"');
    for (const value of [undefined, null, '']) {
      expect(() => previewTextWrapperComponent(value)).toThrow(
        'invalid preview text'
      );
      expect(() => checkingPreviewText(value)).toThrow('previewText');
    }
  });

  test.each([
    ['Unicode', 'Привіт, світе! 日本語 🚀'],
    ['entities', 'Tom &amp; Jerry &lt;3 &#169;'],
    ['mail merge tags', '*|FNAME|* {{first_name}}'],
    ['replacement patterns', '$& $1 $$'],
    ['single character', '0'],
    ['surrounding whitespace', '  padded content  '],
  ])('preserves %s input verbatim', (_label, value) => {
    expect(body.headlineComponent(value)).toBe(value);
    expect(body.sectionComponent(value)).toContain(value);
    expect(body.previewTextComponent({ content: value })).toContain(
      `>${value}</span>`
    );
    expect(previewTextWrapperComponent(value)).toContain(value);
    expect(body.sponsorComponent({ ...sponsor, content: value })).toContain(
      value
    );
    expectEmailDocument(composeEmail(body.sectionComponent(value)));
  });

  test('supports nested sections and long content without losing markup', () => {
    const long = 'Long newsletter paragraph. '.repeat(2000).trim();
    const nested = body.sectionComponent(
      body.sectionComponent(`<p>${long}</p>`)
    );
    expect(nested.split(long)).toHaveLength(2);
    expectEmailDocument(composeEmail(nested));
  });

  test('does not mutate frozen inputs or retain content from previous renders', () => {
    const preview = Object.freeze({ content: 'Previous preview' });
    const before = JSON.stringify(sponsor);
    body.previewTextComponent(preview);
    body.sponsorComponent(sponsor);
    expect(preview).toEqual({ content: 'Previous preview' });
    expect(JSON.stringify(sponsor)).toBe(before);
    const next = body.previewTextComponent({ content: 'Next preview' });
    expect(next).toContain('Next preview');
    expect(next).not.toContain('Previous preview');
  });
});

describe('published package contracts', () => {
  let packed = null;
  beforeAll(() => {
    packed = JSON.parse(
      execFileSync(
        'npm',
        [
          'pack',
          '--dry-run',
          '--json',
          '--ignore-scripts',
          '--offline',
          '--cache',
          path.join(temp, 'npm-cache'),
          '--update-notifier=false',
        ],
        {
          cwd: staged,
          encoding: 'utf8',
          timeout: 30000,
        }
      )
    )[0];
  }, 40000);

  test('declares a public package and existing entry points', () => {
    expect(manifest.name).toBe('atherdon-newsletter-js-layouts-body');
    expect(manifest.private).not.toBe(true);
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/);
    expect(manifest.license).toBe('MIT');
    expect(require.resolve(staged)).toBe(
      fs.realpathSync(path.resolve(staged, manifest.main))
    );
    for (const field of ['main', 'module', 'browser']) {
      expect(typeof manifest[field]).toBe('string');
      const target = path.resolve(staged, manifest[field]);
      expect(target.startsWith(`${staged}${path.sep}`)).toBe(true);
      expect(fs.statSync(target).isFile()).toBe(true);
      expect(fs.statSync(target).size).toBeGreaterThan(0);
    }
  });

  test('npm pack includes every declared build and excludes development sources', () => {
    expect(packed.name).toBe(manifest.name);
    expect(packed.version).toBe(manifest.version);
    const files = packed.files.map((file) => file.path);
    expect(new Set(files).size).toBe(files.length);
    for (const file of [
      'package.json',
      'README.md',
      manifest.main,
      manifest.module,
      manifest.browser,
    ]) {
      expect(files).toContain(file.replace(/^\.\//, ''));
    }
    for (const file of files) {
      expect(file).not.toMatch(/^(?:src|node_modules|coverage|archive)\//);
      expect(file).not.toMatch(
        /(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|\.git)(?:$|\/)/
      );
      expect(path.isAbsolute(file)).toBe(false);
      expect(file.split('/')).not.toContain('..');
      expect(fs.existsSync(path.join(staged, file))).toBe(true);
    }
  });

  test('every declared export target resolves to a packed file', () => {
    const files = new Set(packed.files.map((file) => file.path));
    const targets = [];
    function collect(value) {
      if (value === null || value === undefined) return;
      if (typeof value === 'string') targets.push(value);
      else if (Array.isArray(value)) value.forEach(collect);
      else if (typeof value === 'object') Object.values(value).forEach(collect);
      else throw new Error(`Invalid package export target: ${typeof value}`);
    }
    // This package currently uses the legacy main/module/browser contract.
    collect(
      manifest.exports === undefined
        ? [manifest.main, manifest.module, manifest.browser]
        : manifest.exports
    );
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
      if (manifest.exports !== undefined)
        expect(target.startsWith('./')).toBe(true);
      expect(files.has(target.replace(/^\.\//, ''))).toBe(true);
    }
  });

  test('bundles externalize only declared runtime dependencies', () => {
    const cjs = fs.readFileSync(path.resolve(staged, manifest.main), 'utf8');
    const esm = fs.readFileSync(path.resolve(staged, manifest.module), 'utf8');
    const dependencies = new Set([
      ...Object.keys(manifest.dependencies || {}),
      ...Object.keys(manifest.peerDependencies || {}),
      ...Object.keys(manifest.optionalDependencies || {}),
    ]);
    const imports = [
      ...Array.from(
        cjs.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g),
        (m) => m[1]
      ),
      ...Array.from(
        esm.matchAll(
          /^\s*(?:import|export)\b[^\n]*?\bfrom\s*["']([^"']+)["']/gm
        ),
        (m) => m[1]
      ),
      ...Array.from(
        esm.matchAll(/^\s*import\s*["']([^"']+)["']/gm),
        (m) => m[1]
      ),
    ];
    for (const dependency of imports)
      expect(dependencies.has(dependency)).toBe(true);
    const map = JSON.parse(
      fs.readFileSync(`${path.resolve(staged, manifest.module)}.map`, 'utf8')
    );
    expect(map.version).toBe(3);
    expect(map.file).toBe(path.basename(manifest.module));
    expect(map.sources.length).toBeGreaterThan(0);
  });
});
