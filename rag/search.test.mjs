import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { copyFileSync, linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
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

async function extension(home) {
  const dir = join(home, '.omp', 'extensions');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'lookup.js');
  copyFileSync(new URL('lookup.mjs', import.meta.url), file);
  const { default: register } = await import(pathToFileURL(file));
  const hooks = {};
  register({ on: (name, fn) => { hooks[name] = fn; } });
  const user = { role: 'user', content: 'Example owner question', timestamp: 1 };
  const context = (messages = [user]) => hooks.context({ messages })?.messages ?? messages;
  const prepare = (prompt, cwd = home) =>
    hooks.before_agent_start({ reason: 'prompt', prompt }, { cwd, agent: { kind: 'main' } });
  const ask = async (...args) => {
    assert.equal(await prepare(...args), undefined, 'lookup must not persist a conversation message');
    return context()[1]?.content;
  };
  return { hooks, prepare, ask, context, user };
}

test('the optional extension searches its own notebook and includes history only on request', async t => {
  const home = notebook(t);
  symlinkSync(import.meta.dirname, join(home, 'rag'), 'junction');
  const { ask } = await extension(home);
  const question = 'What did we decide about zero inventory?';
  for (const prompt of ['Hello', 'No tools. What did we decide?', 'Dulu pakai token apa?']) {
    assert.equal(await ask(prompt), undefined);
  }
  assert.equal(await ask(question, tmpdir()), undefined);
  const result = await ask(`[Orca: if you asked your owner a question in this chat earlier]\n\n${question}`);
  assert.match(result, /Knowledge\/Projects\/Inventory.md:8/);
  assert.doesNotMatch(result, /Inventory\.md:5|empty shelf|inventory-demo-01/);

  const historical = await ask('History: How did the original prototype handle a zero quantity?');
  assert.match(historical, /Knowledge\/Projects\/Inventory.md:5/);
  assert.doesNotMatch(historical, /treated as missing|inventory-demo-00/);

  assert.match(await ask('Who decided to paint the ceiling of the Sistine Chapel?'), /no matching references/);
});

test('lookup context is reused once per request and cleared across turns', async t => {
  const callbacks = [];
  const execFile = childProcess.execFile;
  childProcess.execFile = () => assert.fail('expected the promisified lookup');
  childProcess.execFile[promisify.custom] = () => new Promise((resolve, reject) => {
    callbacks.push((error, stdout) => error ? reject(error) : resolve({ stdout }));
  });
  syncBuiltinESMExports();
  t.after(() => { childProcess.execFile = execFile; syncBuiltinESMExports(); });
  const { hooks, prepare, ask, context, user } = await extension(notebook(t));
  const question = 'What did we decide about zero inventory?';
  const old = { role: 'custom', customType: 'notebook-references', content: 'Projects/Stale.md:1' };
  const assistant = { role: 'assistant', content: [] };

  const first = prepare(question);
  callbacks.shift()(null, 'Projects/Inventory.md:8\nProjects/Inventory.md:8\n');
  await first;
  const input = [old, user, assistant];
  const current = context(input);
  assert.deepEqual(input, [old, user, assistant]);
  assert.deepEqual([current[0], current[2]], [user, assistant]);
  assert.deepEqual(current[1].content.match(/Knowledge\/Projects\/Inventory\.md:8/g), ['Knowledge/Projects/Inventory.md:8']);
  assert.deepEqual(context(current), current);
  assert.equal(callbacks.length, 0);

  const next = prepare(question);
  assert.deepEqual(context(current), [user, assistant]);
  assert.equal(await ask('Hello'), undefined);
  callbacks.shift()(null, 'Projects/Inventory.md:5\n');
  await next;
  assert.deepEqual(context(current), [user, assistant]);

  for (const reset of ['agent_end', 'session_switch', 'session_clear']) {
    const active = prepare(question);
    callbacks.shift()(null, 'Projects/Inventory.md:8\n');
    await active;
    assert.match(context()[1].content, /Inventory\.md:8/);
    hooks[reset]();
    assert.deepEqual(context(current), [user, assistant]);
  }

  for (const [error, expected] of [
    [Object.assign(new Error('private detail'), { code: 1 }), /^Local lookup failed\./],
    [Object.assign(new Error('private detail'), { killed: true, signal: 'SIGTERM' }), /^Local lookup timed out\./],
  ]) {
    const attempt = ask(question);
    callbacks.shift()(error, 'Projects/Inventory.md:8\n');
    const result = await attempt;
    assert.match(result, expected);
    assert.doesNotMatch(result, /private detail|Inventory\.md/);
  }
});
