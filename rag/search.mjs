import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { Tokenizer } from '@huggingface/tokenizers';
import { InferenceSession, Tensor } from 'onnxruntime-node';

function* chunks(lines, start, end, ref) {
  let body = '', line = start;
  const entry = () => ({ ref: `${ref}:${line + 1}`, text: body.trim() });
  for (let i = start; i < end; i++) {
    const text = lines[i].trim();
    if (body && body.length + text.length > 900) { yield entry(); body = ''; }
    for (let j = 0; j < text.length; j += 900) {
      if (j) { yield entry(); body = ''; }
      if (!body) line = i;
      body += text.slice(j, j + 900) + '\n';
    }
  }
  if (body) yield entry();
}

export function* passages(root, { history = false } = {}) {
  if (!lstatSync(root).isDirectory()) throw Error('Select a real notebook directory');
  const base = realpathSync.native(root);
  const today = new Date().toISOString().slice(0, 10);
  for (const folder of ['Projects', 'Solutions']) {
    const dir = join(base, folder);
    if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() || realpathSync.native(dir) !== dir) continue;
    for (const name of readdirSync(dir).sort()) {
      if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*\.md$/iu.test(name)) continue;
      const path = join(dir, name);
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 256 * 1024 || realpathSync.native(path) !== path) continue;
      const lines = readFileSync(path, 'utf8').split(/\r?\n/);
      let start = 0, eligible = true, fence;
      for (let i = 0; i <= lines.length; i++) {
        const text = lines[i] ?? '';
        const delimiter = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(text);
        if (fence) {
          if (delimiter?.[1][0] === fence[0] && delimiter[1].length >= fence.length && !delimiter[2].trim()) fence = undefined;
          start = i + 1;
          continue;
        }
        if (!delimiter && /<!--\s*memory\s*:/i.test(text)) {
          // Malformed or misplaced markers must not expose the paragraph they touch.
          const marker = i === start ? /^\s*<!--\s*memory:\s*([a-z]+)(?:\s+until=(\d{4}-\d{2}-\d{2}))?\s*-->\s*$/i.exec(text) : null;
          const state = marker?.[1].toLowerCase();
          const until = marker?.[2];
          eligible = state === 'active' || (history === true && (state === 'superseded' || state === 'archived'));
          if (eligible && until) {
            const date = new Date(`${until}T00:00:00Z`);
            eligible = until > today && Number.isFinite(+date) && date.toISOString().slice(0, 10) === until;
          }
          start = i + 1;
          continue;
        }
        const heading = /^ {0,3}#{1,6}(?:\s|$)/.test(text);
        if (!delimiter && !heading && text.trim()) continue;
        if (eligible && start < i) yield* chunks(lines, start, i, `${folder}/${name}`);
        if (heading) eligible = true;
        fence = delimiter?.[1];
        start = i + 1;
      }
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

export async function search(root, query, options) {
  const words = query.match(/[\p{L}\p{N}_]+/gu);
  if (!words || query.length > 300) throw Error('Use a short question (1–300 characters)');
  const notes = [...passages(root, options)];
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
      note.similarity = vector.reduce((sum, v, i) => sum + v * target[i], 0);
      semantic.push({ id, score: note.similarity });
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
      const { ref, text, similarity } = notes[id];
      const relevance = await ranker.run(query, text);
      // Fusion orders likely matches; a rank vote alone is not evidence of relevance.
      if (!Number.isFinite(relevance) || (relevance < -3 && similarity < 0.55)) continue;
      ranked.push({ ref, score: relevance + 5 * weight });
    }
    return [...new Set(ranked.sort((a, b) => b.score - a.score).map(r => r.ref))].slice(0, 3);
  } finally {
    db.close();
    await encoder?.close();
    await ranker?.close();
  }
}

if (import.meta.main) {
  const [, , root, query, flag, extra] = process.argv;
  if (!root || !query || (flag !== undefined && flag !== '--history') || extra !== undefined) {
    throw Error('Usage: node search.mjs <Knowledge directory> "question" [--history]');
  }
  for (const ref of await search(resolve(root), query, { history: flag === '--history' })) console.log(ref);
}
