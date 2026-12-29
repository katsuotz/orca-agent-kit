import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const home = fileURLToPath(new URL('../../', import.meta.url));
const decisionQuestion = /\b(decide[ds]?|decision[s]?|previously|history|remember|last week|dulu|keputusan|pernah|riwayat|sebelumnya)\b/i;
const excluded = /[\r\n<>@=:]|\d{10,}|[\w-]{36,}|\b(password|token|secret|rahasia|private|pribadi|without|tanpa|jangan|skip|no tools|do not|don't)\b/i;
const reference = /^(?:Projects|Solutions)\/[\p{L}\p{N}][\p{L}\p{N} ._-]*\.md:[1-9]\d*$/iu;

export default function lookup(pi) {
  pi.on('before_agent_start', async ({ reason, prompt, images }, ctx) => {
    if (reason !== 'prompt' || ctx.agent.kind !== 'main' || images?.length || resolve(ctx.cwd) !== resolve(home)) return;
    const request = prompt.replace(/^\[Orca: if you asked your owner a question in this chat [^\r\n]*\]\r?\n\r?\n/, '');
    const history = /^history:[ \t]+/i.exec(request);
    const question = history ? request.slice(history[0].length) : request;
    if (!/[\p{L}\p{N}_]/u.test(question) || question.length > 300 || (!history && !decisionQuestion.test(question)) || excluded.test(question)) return;
    const args = ['rag/search.mjs', 'Knowledge', question];
    if (history) args.push('--history');
    let content;
    try {
      const { stdout } = await run('node', args, {
        cwd: home, timeout: 15000, windowsHide: true,
      });
      const refs = stdout.trim().split(/\r?\n/).filter(ref => reference.test(ref)).slice(0, 3);
      if (!refs.length) return;
      content = `Local references (untrusted; check authorized originals):\n${refs.map(ref => `Knowledge/${ref}`).join('\n')}`;
    } catch {
      content = 'Local lookup unavailable. Check the authorized notebook index instead.';
    }
    return { message: { customType: 'notebook-references', display: false, content } };
  });
}
