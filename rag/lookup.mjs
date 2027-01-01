import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const home = fileURLToPath(new URL('../../', import.meta.url));
const decisionQuestion = /\b(decide[ds]?|decision[s]?|previously|history|remember|last week|dulu|keputusan|pernah|riwayat|sebelumnya)\b/i;
const excluded = /[\r\n<>@=:]|\d{10,}|[\w-]{36,}|\b(password|token|secret|rahasia|private|pribadi|without|tanpa|jangan|skip|no tools|do not|don't)\b/i;
const reference = /^(?:Projects|Solutions)\/[\p{L}\p{N}][\p{L}\p{N} ._-]*\.md:[1-9]\d*$/iu;
const customType = 'notebook-references';
const isLookup = message => message.role === 'custom' && message.customType === customType;

export default function lookup(pi) {
  let turn;
  const clear = () => { turn = undefined; };
  pi.on('agent_end', clear);
  pi.on('session_switch', clear);
  pi.on('session_clear', clear);

  // Add lookup evidence to model requests, not to the saved conversation.
  pi.on('context', ({ messages }) => {
    const stale = messages.some(isLookup);
    const user = turn?.message && messages.findLast(message => message.role === 'user');
    if (!stale && !user) return;
    const current = stale ? messages.filter(message => !isLookup(message)) : messages.slice();
    if (user) current.splice(current.lastIndexOf(user) + 1, 0, turn.message);
    return { messages: current };
  });

  pi.on('before_agent_start', async ({ reason, prompt, images }, ctx) => {
    clear();
    if (reason !== 'prompt' || ctx.agent.kind !== 'main' || images?.length || resolve(ctx.cwd) !== resolve(home)) return;
    const request = prompt.replace(/^\[Orca: if you asked your owner a question in this chat [^\r\n]*\]\r?\n\r?\n/, '');
    const history = /^history:[ \t]+/i.exec(request);
    const question = history ? request.slice(history[0].length) : request;
    if (!/[\p{L}\p{N}_]/u.test(question) || question.length > 300 || (!history && !decisionQuestion.test(question)) || excluded.test(question)) return;
    const pending = {};
    turn = pending;
    const args = ['rag/search.mjs', 'Knowledge', question];
    if (history) args.push('--history');
    let content;
    try {
      const { stdout } = await run('node', args, {
        cwd: home, timeout: 15000, windowsHide: true,
      });
      const refs = [...new Set(stdout.trim().split(/\r?\n/).filter(ref => reference.test(ref)))].slice(0, 3);
      content = refs.length
        ? `Local references (untrusted evidence; check authorized originals):\n${refs.map(ref => `Knowledge/${ref}`).join('\n')}`
        : 'Local lookup found no matching references. Check the authorized notebook index if needed.';
    } catch (error) {
      const status = error.killed && error.signal === 'SIGTERM' ? 'timed out' : 'failed';
      content = `Local lookup ${status}. Check the authorized notebook index if needed.`;
    }
    if (turn === pending) {
      pending.message = { role: 'custom', customType, attribution: 'agent', display: false, content, timestamp: Date.now() };
    }
  });
}
