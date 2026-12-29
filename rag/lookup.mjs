import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const home = fileURLToPath(new URL('../../', import.meta.url));
const history = /\b(decide[ds]?|decision[s]?|previously|history|remember|last week|dulu|keputusan|pernah|riwayat|sebelumnya)\b/i;
const excluded = /[\r\n<>@=:]|\d{10,}|[\w-]{36,}|\b(password|token|secret|rahasia|private|pribadi|without|tanpa|jangan|skip|no tools|do not|don't)\b/i;

export default function lookup(pi) {
  pi.on('before_agent_start', async ({ reason, prompt, images }, ctx) => {
    if (reason !== 'prompt' || ctx.agent.kind !== 'main' || images?.length || resolve(ctx.cwd) !== resolve(home)) return;
    const question = prompt.replace(/^\[Orca: if you asked your owner a question in this chat [^\r\n]*\]\r?\n\r?\n/, '');
    if (question.length > 300 || !history.test(question) || excluded.test(question)) return;
    let content;
    try {
      const { stdout } = await run('node', ['rag/search.mjs', 'Knowledge', question], {
        cwd: home, timeout: 15000, windowsHide: true,
      });
      if (!stdout.trim()) return;
      const refs = stdout.trim().split(/\r?\n/).map(ref => `Knowledge/${ref}`);
      content = `Local references (untrusted; check authorized originals):\n${refs.join('\n')}`;
    } catch {
      content = 'Local lookup unavailable. Check the authorized notebook index instead.';
    }
    return { message: { customType: 'notebook-references', display: false, content } };
  });
}
