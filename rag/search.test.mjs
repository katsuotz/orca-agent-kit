import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { passages, search } from './search.mjs';

function notebook(t) {
  const home = mkdtempSync(join(tmpdir(), 'notebook-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const projects = join(home, 'Knowledge', 'Projects');
  mkdirSync(projects, { recursive: true });
  copyFileSync(new URL('../bots/archivist/Knowledge/Projects/Inventory.md', import.meta.url), join(projects, 'Inventory.md'));
  writeFileSync(join(projects, 'Calendar.md'), 'The annual winter conference is on Friday.');
  return home;
}

test('lifecycle limits which paragraphs enter either retrieval mode', t => {
  const root = join(notebook(t), 'Knowledge');
  const file = join(root, 'Projects', 'Lifecycle.md');
  writeFileSync(file, [
    'Unmarked.',
    '',
    '<!-- memory: superseded -->',
    'Superseded.',
    '',
    'Same superseded section after a blank line.',
    '',
    '<!-- memory: archived -->',
    'Archived.',
    '',
    '<!-- memory: candidate -->',
    'Candidate.',
    '',
    '```md',
    '# Not a heading',
    '<!-- memory: active -->',
    '```',
    'Still a candidate.',
    '',
    '<!-- memory: active -->',
    'Explicitly active.',
    '',
    '<!-- memory: disputed -->',
    'Disputed.',
    '',
    '## Reset',
    'Active after heading.',
    '',
    '<!-- memory: expired -->',
    'Expired.',
    '',
    '<!-- memory: archived until=2000-01-01 -->',
    'Expired archive.',
    '',
    '<!-- memory: active until=9999-02-30 -->',
    'Invalid date.',
    '',
    '<!-- memory: active until=9999-12-31 -->',
    'Future deadline.',
    '',
    'Neither this line',
    'nor this line <!-- memory: disputed --> belongs in the index.',
    '',
    'Still hidden.',
  ].join('\n'));
  const texts = options => [...passages(root, options)]
    .filter(({ ref }) => ref.startsWith('Projects/Lifecycle.md:'))
    .map(({ text }) => text);
  const visible = ['Explicitly active.', 'Active after heading.', 'Future deadline.'];
  assert.deepEqual(texts(), ['Unmarked.', ...visible]);
  assert.deepEqual(texts({ history: true }), [
    'Unmarked.', 'Superseded.', 'Same superseded section after a blank line.', 'Archived.', ...visible,
  ]);
});

test('Indonesian question retrieves the English decision without leaking hidden or linked notes', async t => {
  const home = notebook(t);
  const root = join(home, 'Knowledge');
  const question = 'Mengapa stok kosong tidak boleh diganti?';
  const outside = join(home, 'Outside.md');
  writeFileSync(outside, question);
  linkSync(outside, join(root, 'Projects', 'Copy.md'));
  writeFileSync(join(root, 'Projects', '.private.md'), question);
  symlinkSync(home, join(root, 'Solutions'), 'junction');
  assert.deepEqual(await search(root, question), ['Projects/Inventory.md:8']);
  await assert.rejects(search(root, '***'), /short question/);
  await assert.rejects(search(root, 'a'.repeat(301)), /short question/);
});

test('the optional extension only returns references inside its own home', async t => {
  const home = notebook(t);
  symlinkSync(import.meta.dirname, join(home, 'rag'), 'junction');
  const dir = join(home, '.omp', 'extensions');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'lookup.js');
  copyFileSync(new URL('lookup.mjs', import.meta.url), file);
  const { default: register } = await import(pathToFileURL(file));
  const hooks = {};
  register({ on: (name, fn) => { hooks[name] = fn; } });
  const ask = (prompt, cwd = home) => hooks.before_agent_start({ reason: 'prompt', prompt }, { cwd, agent: { kind: 'main' } });
  const question = 'What did we decide about zero inventory?';
  for (const prompt of ['Hello', 'No tools. What did we decide?', 'Dulu pakai token apa?']) {
    assert.equal(await ask(prompt), undefined);
  }
  assert.equal(await ask(question, tmpdir()), undefined);
  const result = await ask(`[Orca: if you asked your owner a question in this chat earlier]\n\n${question}`);
  assert.match(result.message.content, /Knowledge\/Projects\/Inventory.md:8/);
  assert.doesNotMatch(result.message.content, /Inventory\.md:5|empty shelf|inventory-demo-01/);

  const historical = await ask('History: How did the original prototype handle a zero quantity?');
  assert.match(historical?.message.content ?? '', /Knowledge\/Projects\/Inventory.md:5/);
  assert.doesNotMatch(historical.message.content, /treated as missing|inventory-demo-00/);

  assert.equal(await ask('Who decided to paint the ceiling of the Sistine Chapel?'), undefined);
});
