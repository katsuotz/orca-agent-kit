import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { Tokenizer } from '@huggingface/tokenizers';
import { InferenceSession, Tensor } from 'onnxruntime-node';

function* passages(root) {
  if (!lstatSync(root).isDirectory()) throw Error('Select a real notebook directory');
  const base = realpathSync.native(root);
  for (const folder of ['Projects', 'Solutions']) {
    const dir = join(base, folder);
    if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() || realpathSync.native(dir) !== dir) continue;
    for (const name of readdirSync(dir).sort()) {
      if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*\.md$/iu.test(name)) continue;
      const path = join(dir, name);
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 256 * 1024 || realpathSync.native(path) !== path) continue;
      const lines = readFileSync(path, 'utf8').split(/\r?\n/);
      let body = '', line = 1;
      const entry = () => ({ ref: `${folder}/${name}:${line}`, text: body.trim() });
      for (const [i, text] of lines.entries()) {
        if (!text.trim()) continue;
        if (body && (/^#{1,6}\s/.test(text) || body.length + text.length > 900)) {
          if (!/^#{1,6} [^\n]+\n$/.test(body)) yield entry();
          body = '';
        }
        for (let j = 0; j < text.length; j += 900) {
          if (j) { yield entry(); body = ''; }
          if (!body) line = i + 1;
          body += text.slice(j, j + 900) + '\n';
        }
      }
      if (body) yield entry();
    }
  }
}

async function model(dir, file) {
  const root = new URL(`models/${dir}/`, import.meta.url);
  const json = name => JSON.parse(readFileSync(new URL(name, root), 'utf8'));
  const tokenizer = new Tokenizer(json('tokenizer.json'), json('tokenizer_config.json'));
  const session = await InferenceSession.create(fileURLToPath(new URL(file, root)), {
    executionProviders: ['cpu'], intraOpNumThreads: 4,
  });
  async function run(text, pair) {
    const { ids } = tokenizer.encode(text, pair ? { text_pair: pair } : {});
    if (ids.length > 512) {
      ids[511] = ids.at(-1);
      ids.length = 512;
    }
    const inputs = {};
    for (const name of session.inputNames) {
      const data = name === 'input_ids' ? BigInt64Array.from(ids, BigInt)
        : new BigInt64Array(ids.length).fill(name === 'attention_mask' ? 1n : 0n);
      inputs[name] = new Tensor('int64', data, [1, ids.length]);
    }
    const output = await session.run(inputs);
    if (pair) return output.logits.data[0];
    const { data, dims } = output.last_hidden_state;
    const vector = data.slice(0, dims[2]);
    const norm = Math.hypot(...vector);
    if (!Number.isFinite(norm) || !norm) throw Error('Invalid embedding');
    for (let i = 0; i < vector.length; i++) vector[i] /= norm;
    return vector;
  }
  return { run, close: () => session.release() };
}

export async function search(root, query) {
  const words = query.match(/[\p{L}\p{N}_]+/gu);
  if (!words || query.length > 300) throw Error('Use a short question (1–300 characters)');
  const notes = [...passages(root)];
  if (!notes.length) return [];
  const db = new DatabaseSync(':memory:');
  let encoder, ranker;
  try {
    db.exec('PRAGMA temp_store=MEMORY; CREATE VIRTUAL TABLE notes USING fts5(body)');
    const insert = db.prepare('INSERT INTO notes(rowid,body) VALUES (?,?)');
    encoder = await model('bge', 'model_int8.onnx');
    const target = await encoder.run(query);
    const semantic = [];
    for (const [id, note] of notes.entries()) {
      insert.run(id, note.text);
      const vector = await encoder.run(note.text);
      const score = vector.reduce((sum, v, i) => sum + v * target[i], 0);
      semantic.push({ id, score });
    }
    const terms = [...new Set(words)].map(word => `"${word}"`).join(' OR ');
    const lexical = db.prepare('SELECT rowid AS id FROM notes WHERE notes MATCH ? ORDER BY rank LIMIT 24').all(terms);
    const votes = new Map();
    for (const list of [lexical, semantic.sort((a, b) => b.score - a.score).slice(0, 24)]) {
      list.forEach(({ id }, i) => votes.set(id, (votes.get(id) ?? 0) + 1 / (8 + i)));
    }
    ranker = await model('mmarco', 'model_qint8_avx512_vnni.onnx');
    const ranked = [];
    for (const [id, weight] of [...votes].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
      const { ref, text } = notes[id];
      ranked.push({ ref, score: await ranker.run(query, text) + 5 * weight });
    }
    return [...new Set(ranked.sort((a, b) => b.score - a.score).map(r => r.ref))].slice(0, 3);
  } finally {
    db.close();
    await encoder?.close();
    await ranker?.close();
  }
}

if (import.meta.main) {
  const [, , root, query] = process.argv;
  if (!root || !query) throw Error('Usage: node search.mjs <Knowledge directory> "question"');
  for (const ref of await search(resolve(root), query)) console.log(ref);
}
