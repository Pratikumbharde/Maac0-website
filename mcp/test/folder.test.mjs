// The local folder reader: the real TaskPilot demo folder plus a temporary folder full of things it must not read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readProjectFolder, manifestToDraft, looksSecret } from '../src/folder.js';

const TASKPILOT = 'D:\\New folder (2)\\taskpilot-demo';
const hasTaskpilot = await fs.stat(TASKPILOT).then(() => true, () => false);

test('reads the TaskPilot demo folder (its maac0.json) into a draft product', { skip: !hasTaskpilot && 'taskpilot-demo folder not present' }, async () => {
  const r = await readProjectFolder(TASKPILOT);
  const hasManifest = await fs.stat(path.join(TASKPILOT, 'maac0.json')).then(() => true, () => false);
  assert.equal(r.source, hasManifest ? 'manifest' : 'folder');
  assert.equal(r.product.name, 'TaskPilot');
  assert.equal(r.product.slug, 'taskpilot');
  assert.equal(r.product.tagline, 'Plan projects, assign tasks and see progress at a glance.');
  assert.match(r.product.description, /TaskPilot/);
  assert.match(r.images.logo, /taskpilot-logo(-512)?\.png$/);
  assert.match(r.images.coverImage, /taskpilot-cover\.webp$/);
  assert.ok(path.isAbsolute(r.images.logo) && r.images.logo.startsWith(TASKPILOT));
  const types = r.sections.map((s) => s.type);
  assert.deepEqual(types.slice(0, 3), ['featuresGrid', 'workflow', 'faq']);
  assert.equal(r.sections[0].name, 'Features (from website)');
  assert.equal(r.sections[0].data.items.length, 6);
  assert.equal(r.sections[0].data.items[0].title, 'Boards & lists');
  assert.equal(r.sections[1].data.steps.length, 3);
  assert.equal(r.sections[2].data.items.length, 3);
  if (hasManifest) {
    assert.equal(r.product.websiteUrl, 'https://taskpilot-demo.vercel.app');
    assert.equal(r.product.maturity, 'beta');
    assert.equal(types[3], 'cta');
    assert.ok(r.snippets.manifest.includes('"manifestVersion"'));
  }
  assert.ok(r.snippets.readme.startsWith('# TaskPilot'));
  assert.equal(r.snippets.indexHtml.file, 'index.html');
  assert.ok(r.imageCandidates.length >= 5);
  assert.ok(!r.filesRead.some((f) => f.startsWith('.git')));
});

test('reads features, steps and FAQ from index.html when there is no maac0.json', { skip: !hasTaskpilot && 'taskpilot-demo folder not present' }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'maac0-html-'));
  try {
    await fs.copyFile(path.join(TASKPILOT, 'index.html'), path.join(dir, 'index.html'));
    const r = await readProjectFolder(dir);
    assert.equal(r.source, 'folder');
    assert.equal(r.product.name, 'TaskPilot');
    assert.deepEqual(r.sections.map((s) => s.type), ['featuresGrid', 'workflow', 'faq']);
    assert.equal(r.sections[0].data.items.length, 6);
    assert.equal(r.sections[2].data.items[0].question, 'Is TaskPilot a real product?');
    assert.ok(r.warnings.some((w) => /No website address was found\. That is fine/.test(w)));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('uses maac0.json, never opens secrets, skips node_modules', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'maac0-folder-'));
  const SECRET = 'SECRET_VALUE_should_never_be_read_42';
  await fs.writeFile(path.join(dir, '.env'), `API_KEY=${SECRET}\n`);
  await fs.writeFile(path.join(dir, '.env.local'), `X=${SECRET}\n`);
  await fs.writeFile(path.join(dir, 'secrets.json'), JSON.stringify({ k: SECRET }));
  await fs.writeFile(path.join(dir, 'server.key'), SECRET);
  await fs.mkdir(path.join(dir, 'node_modules', 'pkg'), { recursive: true });
  await fs.writeFile(path.join(dir, 'node_modules', 'pkg', 'index.html'), `<title>${SECRET}</title>`);
  await fs.mkdir(path.join(dir, '.git'));
  await fs.writeFile(path.join(dir, '.git', 'config'), SECRET);
  await fs.mkdir(path.join(dir, 'public', 'img'), { recursive: true });
  await fs.writeFile(path.join(dir, 'public', 'img', 'app-logo.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  await fs.writeFile(path.join(dir, 'package.json'), JSON.stringify({ name: 'foo-app', description: 'Foo from package', homepage: 'https://foo.example.com', keywords: ['foo', 'bar'] }));
  await fs.writeFile(
    path.join(dir, 'maac0.json'),
    JSON.stringify({
      name: 'Foo',
      tagline: 'Foo things, fast.',
      description: 'Foo helps teams foo.',
      maturity: 'beta',
      category: 'Productivity',
      logo: 'public/img/app-logo.png',
      coverImage: 'https://foo.example.com/cover.png',
      features: { heading: 'Why Foo', items: [{ icon: '★', title: 'Fast', description: 'Very fast.' }] },
      steps: [{ title: 'Sign up', description: 'Make an account.' }],
      faq: [{ question: 'Free?', answer: 'Yes.' }],
      banner: { heading: 'Try Foo', body: 'Today.' },
      cta: { primary: { label: 'Start', url: 'https://foo.example.com/start' } },
    }),
  );
  try {
    const r = await readProjectFolder(dir);
    const all = JSON.stringify(r);
    assert.ok(!all.includes(SECRET), 'a secret file was read');
    assert.ok(!all.includes('.env'), 'a .env file was even listed');
    assert.equal(r.source, 'manifest');
    assert.equal(r.product.name, 'Foo');
    assert.equal(r.product.slug, 'foo');
    assert.equal(r.product.maturity, 'beta');
    assert.equal(r.product.websiteUrl, 'https://foo.example.com'); // from package.json homepage
    assert.deepEqual(r.product.tags, ['foo', 'bar']);
    assert.equal(r.images.logo, path.join(await fs.realpath(dir), 'public', 'img', 'app-logo.png'));
    assert.equal(r.images.coverImage, 'https://foo.example.com/cover.png');
    assert.deepEqual(r.sections.map((s) => s.type), ['featuresGrid', 'workflow', 'faq', 'cta']);
    assert.equal(r.sections[3].data.primaryCta.url, 'https://foo.example.com/start');
    assert.equal(r.sections[0].data.heading, 'Why Foo');
    assert.deepEqual(r.filesRead.sort(), ['maac0.json', 'package.json']);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('refuses files, missing folders and whole drives', async () => {
  await assert.rejects(readProjectFolder('Z:\\definitely\\missing\\folder'), /was not found/);
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'maac0-f-'));
  const file = path.join(tmp, 'a.txt');
  await fs.writeFile(file, 'x');
  await assert.rejects(readProjectFolder(file), /is a file, not a folder/);
  await assert.rejects(readProjectFolder(path.parse(tmp).root), /whole drive/);
  await fs.rm(tmp, { recursive: true, force: true });
});

test('manifest mapping drops invalid values with a warning', () => {
  const d = manifestToDraft({ name: 'X', maturity: 'gold', tags: ['a', 3, ''] });
  assert.equal(d.product.maturity, undefined);
  assert.deepEqual(d.product.tags, ['a']);
  assert.match(d.warnings[0], /maturity "gold"/);
  assert.equal(looksSecret('.env.production'), true);
  assert.equal(looksSecret('id_rsa'), true);
  assert.equal(looksSecret('service-account.json'), true);
  assert.equal(looksSecret('index.html'), false);
});
