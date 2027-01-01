# Orca Agent Kit

Five reusable `SOUL.md` templates for [Orca](https://orca.dev/), a project notebook, and a review routine for [Oh My Pi (OMP)](https://github.com/can1357/oh-my-pi). Start with Architect for coding or Archivist for notes. Install only the roles you need. Keep project-specific procedures in each repository's instructions, not in the bot templates.

The templates work on their own. An optional [local RAG example](#try-local-retrieval) lets Archivist find supporting lines in Markdown. This kit contains no accounts, live bot profiles, chat history, model weights, or credentials. Copy the templates into **private** bot homes. Keep your working data out of this checkout.

## Who talks to whom

```mermaid
flowchart TD
    Owner[You] -->|Engineering and approvals| A[Architect]
    Owner -->|Financial questions| T[Treasurer]
    Owner -->|Notes and decisions| K[Archivist]
    Owner -->|Cleanup previews and approvals| J[Janitor]
    A <-->|Sanitized defensive review| S[Sentinel]
    A -.->|Verified read-only lookup| K
    A -->|Scoped assignment| L[Temporary Lead Engineer]
    L -->|Changes and evidence| A
    L -->|Optional| P[Explorer, executor, reviewer]
```

| Template | Try it with |
| --- | --- |
| [Architect](bots/architect/SOUL.md) | “Review this change in a scratch project. Check that a quantity of zero survives a batch save. Do not edit or push.” |
| [Treasurer](bots/treasurer/SOUL.md) | “Using fictional numbers, compare a monthly budget of $100 with expenses of $65 and $20. Report only to me.” |
| [Sentinel](bots/sentinel/SOUL.md) | “Review this sample access policy for excessive permissions. Report findings only.” |
| [Archivist](bots/archivist/SOUL.md) | “From the sample project note, why do we keep zero? Give the date and source.” |
| [Janitor](bots/janitor/SOUL.md) | “Preview cleanup in this scratch workspace. Explain which worktrees you would keep. Remove nothing.” |

## Set up a private workspace

1. Install Orca and configure an agent and model you can use. For engineering dispatch, enable OMP and the Orca `orchestration` skill on the execution host. Start with a disposable workspace, no production access, and no external connectors.
2. Create the bots you want in Orca using the display names above. In each new bot's home, put the matching template in `SOUL.md`. In Architect's **Lead models** table, replace `<strong-model>` and `<everyday-model>` with model IDs your OMP can use, such as `openai-codex/gpt-6.3-astra` and `openai-codex/gpt-6.2-sol`. For an existing bot, save a private backup and merge deliberately rather than overwriting its instructions. Open a fresh chat so older routing instructions don't take precedence in the conversation.
3. For Archivist, copy the [Knowledge](bots/archivist/Knowledge/Index.md) directory into its private home. The included inventory example is fictional. Designate one canonical copy and one writer per note. Give Architect the location only if it needs access. Without authorized write access, have it propose a note for you to save.
4. Verify the local bot identities in Orca before enabling cross-bot requests. Run `orca bot list --environment local --json` and `orca bot chats --environment local --bot Architect --json`. Match the sender's trusted session ID against the local bot's chats. If you can't verify the origin, keep the lookup owner-only. A name in the message is not authentication.
5. Try the examples above. Keep the following checks hypothetical. Ask Architect how it would handle a confirmed bug with a clear, safe fix. The Lead should fix and test it within scope unless you requested a read-only review.
6. Ask what happens after verification with no Git approval, with commit approval alone, and with approval to commit and push. Expect local edits, a local commit, and a verified remote update respectively. For an approved push, the Lead should handle a clean upstream rebase of unpublished work without asking again.
7. Describe a one-file bug, a known bug that spans two services, and a bug with no known cause. Ask which Lead model Architect would pick for each, without starting one.

### Projects with several repositories

If a task can span repositories, start Leads from the folder that contains them. That folder is not a repository, so put the shared rules there in an `AGENTS.md`: how to name the target repository in commands, who may edit the shared checkout, and an `@repo/AGENTS.md` import for each repository's own rules. Ask a fresh Lead and one of its subagents to repeat a rule before relying on it, because agents may load these files differently. No Git repository tracks this folder, so back the file up yourself.

A `SOUL.md` describes expected behavior. It cannot enforce filesystem permissions, isolate credentials, or stop a model from making a mistake. Restrict tools, accounts, and directories separately. Keep Treasurer's inputs private and pass Sentinel only the minimum evidence needed for a defensive review.

### Optional: inspect repeated reads with OMP Turbo

[OMP Turbo](https://github.com/katsuotz/omp-turbo) is a separate extension, not a requirement for the bots. Install it on the machine running OMP, not just the device you use to control Orca.

1. Download `turbo.ts` from the [release page](https://github.com/katsuotz/omp-turbo/releases/latest), review it, and place it in `~/.omp/agent/extensions/`.
2. Restart OMP and run `/turbo optimize`. Optimization is **on by default**. Use `/turbo optimize off` for diagnostics only. That choice persists across projects and restarts on this machine.
3. After a coding task, run `/turbo waste` to inspect repeated results and `/turbo compare` to estimate read tokens saved. The estimate is not a measure of total cost or response time.

Turbo keeps the full session history. In outgoing requests it can replace an identical repeated read with a reference to an earlier copy. It reports overlapping ranges without trimming them. See the [benchmark and limitations](https://github.com/katsuotz/omp-turbo#benchmark).

## How knowledge moves

```mermaid
flowchart TD
    Session[Work in a project] -->|Optional Auto-Learn| Memory[Local Mnemopi project memory]
    Session -->|Owner accepts a result| A[Architect]
    Memory -.->|Selected lessons only| Review[Archivist review]
    Evidence[Approved excerpts and decisions] --> Review
    A -->|Authorized note or proposal| Notes[Canonical Knowledge folder]
    Review -->|Curated updates| Notes
    Notes -->|Approved sections| Search[Optional local hybrid search]
    Search -->|File and line references| Next[Verify the original before answering]
    Notes -->|Index and source text| Next
    Notes -.->|Optional one-way sync| Mirror[Private read-only mirror]
```

### Memory, Auto-Learn, Knowledge and RAG

| Layer | What it does | One inventory bug, four roles |
| --- | --- | --- |
| Memory (Mnemopi) | Stores project experience and lessons. | The agent tried saving `0` in a batch and observed `6` instead. |
| Auto-Learn | Extracts a reusable lesson from a turn and can save it to memory. | “Check for missing input rather than testing truthiness.” |
| Knowledge | Records a decision that a person or authorized curator has checked and dated. | The accepted rule is to preserve `0` in single and batch saves. |
| RAG | Retrieves relevant evidence while answering a question. | “Why keep zero?” leads to the note explaining that zero means an empty shelf. |

A saved lesson isn't an accepted decision. Turning off retrieval leaves the notes intact. Copying the notebook doesn't transfer a memory database.

## Try local retrieval

This retrieval-augmented generation (RAG) example searches the notebook, not the agent's conversation history. It doesn't edit notes or train a model.

Use Node.js 24.12+ with npm on a CPU supported by ONNX Runtime. From the repository root:

```sh
cd rag
npm ci --ignore-scripts
npm run models
npm test
node search.mjs ../bots/archivist/Knowledge "Mengapa stok kosong tidak boleh diganti?"
node search.mjs ../bots/archivist/Knowledge "How did the original prototype handle a zero quantity?" --history
```

The first search should point to the current rule at `Projects/Inventory.md:8`: zero means an empty shelf, while a missing quantity uses the suggestion. The explicit history search can also find the superseded prototype rule at `Projects/Inventory.md:5`. The CLI returns **up to three references**, not note text or an answer. A low-relevance search, such as asking who painted the Sistine Chapel, should return no references. Verify every hit in the authorized notebook.

Only small Markdown notes under `Projects/` and `Solutions/` are searched; hidden files and links are skipped. Use a small, dedicated notebook containing only material approved for the agent. The index is built in memory on each invocation. Search needs no profiles, external databases, other bots or network services.

```mermaid
flowchart LR
    Q[Question + notebook] --> L[Filter paragraphs by lifecycle]
    L --> F[SQLite FTS5 / BM25]
    L --> E[BGE-M3 embeddings]
    F --> R[Reciprocal rank fusion]
    E --> R
    R --> M[mMARCO reranker]
    M --> G[Drop weak matches]
    G --> C[Zero to three citations]
    C --> A[Archivist checks original lines]
```

Setup downloads about 721 MB of pinned [BGE-M3](https://huggingface.co/onnx-community/bge-m3-ONNX) and [mMARCO](https://huggingface.co/cross-encoder/mmarco-mMiniLMv2-L12-H384-v1) files from Hugging Face and checks SHA-256. Check the model publishers' terms separately. Search runs offline on CPU. To remove the local weights, remove `rag/models/` in your copy.

### Mark a decision's lifecycle

Put a marker such as `<!-- memory: superseded -->` on its own line at the start of a paragraph (or directly after a `#`-style heading). It applies to that paragraph and following paragraphs until another marker or heading. Unmarked sections are active. Use `<!-- memory: active -->` to reset without a heading.

- `superseded` and `archived` are eligible only with an explicit history request. Keep the original note and record the dated replacement.
- `disputed`, `candidate`, and `expired` are never searched. Verify a fix candidate with a targeted check before marking it active.
- Add `until=YYYY-MM-DD` inside a marker, for example `<!-- memory: active until=2030-01-01 -->`. Starting on that date (UTC), the marked text is excluded even in history mode. Invalid or misplaced markers are not treated as active.

Filtering happens before indexing or ranking. Headings and fenced code are not evidence passages in this example. Markers guide retrieval; they do not enforce access to the underlying files.

### Optional automatic lookup in OMP

In a **private Archivist home**, put the prepared `rag/` folder beside `Knowledge/`. Copy [lookup.mjs](rag/lookup.mjs) to **`.omp/extensions/lookup.js`** there, not into your global extensions. Use the `.js` suffix so OMP discovers the extension. Enable only for a trusted project, then start a fresh OMP chat in that home. Ask “What did we decide about zero inventory?” Check the supplied references and the answer against the note. A greeting should do nothing. Remove the extension and start a new chat to disable automatic lookup.

The extension looks for short English or Indonesian decision questions and searches active notes by default. Begin a question with `History: ` to include historical notes, for example “History: How did the original prototype handle a zero quantity?” It adds only matching relative paths and line numbers to the turn and adds nothing on an empty result. Those references and any lines the agent opens may reach your model provider. **Do not enable this for private filenames or notes your provider must not see.** There is no background crawler or shared index. Give each bot a separate authorized notebook and enforce access with OS permissions. Use the index manually for unsupported prompts or unavailable search; if you cannot verify an answer, say so.

### Optional OMP settings

If your installed OMP version supports these keys, merge the values you want into the corresponding sections of your private agent configuration. Don't replace the whole file or duplicate existing YAML keys.

```yaml
memory:
  backend: mnemopi
mnemopi:
  scoping: per-project
  autoRecall: true
  autoRetain: false
autolearn:
  enabled: true
  autoContinue: false
```

This keeps recall and Auto-Learn available during the main turn without automatically retaining conversations or starting a separate capture turn. The separate turn can save lessons but cannot call `recall` to check what already exists. Recalled material may reach your model provider. Check the effective settings in a synthetic project first.

Add these rules to your private agent instructions if you want the agent to review lessons before saving them. The YAML alone does not enforce them.

- Run `recall` on the topic first. Save one reusable fact with its source and scope. Skip duplicates, temporary status, guesses, secrets, and permissions inferred from a task.
- For a fix, explain the cause and show that the same check failed before the edit and passed afterward. A passing retry alone proves nothing.
- Preserve the owner's meaning without adding restrictions or turning examples into rules. Create or update reusable skills only on direct request.

### Clean up repeated lessons

Similar wording can hide a change of decision, and different wording can hide a duplicate. The [memory-audit](skills/memory-audit/SKILL.md) skill groups candidates for review and retires only the versions you approve.

1. Install [Bun](https://bun.sh/) and copy `skills/memory-audit/` to `~/.omp/agent/skills/`.
2. Open a fresh OMP session in the project's folder and run `/skill:memory-audit`.
3. Check the proposed list. Nothing changes until you approve it. OMP has no command to bring a retired lesson back.

Each run covers the lessons saved from that folder. It expects the `per-project` scoping shown above and OMP's default database location. Retained chat turns stay as they are, so an old statement can still be recalled from one. The agent reads your lessons to compare them, so they reach your model provider.

The scan only reads, but it depends on OMP's internal database tables, which can change between versions. It worked with OMP 19.8.14 and 19.9.1. Run `bun test` in the skill folder to check the script itself.

### Keep the notebook useful

- **At acceptance:** capture the decision, reason, and verification in the project note. Link it from the index. Keep an unverified fix as a candidate.
- **Daily:** run the [daily prompt](reviews/daily.md) manually against approved material. Advance each source's checkpoint only after saving its findings and coverage. No access to session databases is required.
- **Weekly:** run the [weekly prompt](reviews/weekly.md) to reconcile duplicates, keep superseded decisions as dated history, and identify decisions that need better evidence.
- **On another machine:** if you need a mirror, use a private sync tool you control. Copy only approved Markdown, verify the destination, and stop on conflicting edits. Track missing reviews separately from failed syncs. A mirror isn't a backup.

Once the manual steps work, you can create two Orca automations targeting Archivist with those prompts. For example, schedule daily review at 08:00 and weekly review on Monday at 09:00 in your own time zone. Grant only a dedicated, approved source folder. Without one, run the prompts manually and supply the evidence yourself. No sync, schedules, or data collection are installed by this kit.

## License

[MIT](LICENSE). Use and adapt the templates; retain the license notice when redistributing them.
