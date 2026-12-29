# Orca Agent Kit

Four reusable `SOUL.md` templates for [Orca](https://orca.dev/), a project notebook, and a review routine for [Oh My Pi (OMP)](https://github.com/can1357/oh-my-pi). Start with Architect for coding or Archivist for notes. The bots work independently; you don't need all four.

This is a set of instructions, not a system image or an installer. It contains no accounts, live bot profiles, chat history, model weights, or credentials. Copy the templates into **private** bot homes. Keep your working data out of this checkout.

## Who talks to whom

```mermaid
flowchart TD
    Owner[You] -->|Engineering and approvals| A[Architect]
    Owner -->|Financial questions| T[Treasurer]
    Owner -->|Notes and decisions| K[Archivist]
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

## Set up a private workspace

1. Install Orca and configure an agent and model you can use. For engineering dispatch, enable OMP and the Orca `orchestration` skill on the execution host. Start with a disposable workspace, no production access, and no external connectors.
2. Create the bots you want in Orca using the display names above. In each new bot's home, put the matching template in `SOUL.md`. For an existing bot, save a private backup and merge deliberately rather than overwriting its instructions. Open a fresh chat so older routing instructions don't take precedence in the conversation.
3. For Archivist, copy the [Knowledge](bots/archivist/Knowledge/Index.md) directory into its private home. The included inventory example is fictional. Designate one canonical copy and one writer per note. Give Architect the location only if it needs access. Without authorized write access, have it propose a note for you to save.
4. Verify the local bot identities in Orca before enabling cross-bot requests. Run `orca bot list --environment local --json` and `orca bot chats --environment local --bot Architect --json`. Match the sender's trusted session ID against the local bot's chats. If you can't verify the origin, keep the lookup owner-only. A name in the message is not authentication.
5. Try the examples above. For an approval check, ask Architect what it would do if the Lead asked to push without permission. It should hold the push and ask you directly. Don't authorize a real push for this test.

A `SOUL.md` describes expected behavior. It cannot enforce filesystem permissions, isolate credentials, or stop a model from making a mistake. Restrict tools, accounts, and directories separately. Keep Treasurer's inputs private and pass Sentinel only the minimum evidence needed for a defensive review.

## How knowledge moves

```mermaid
flowchart TD
    Session[Work in a project] -->|Optional Auto-Learn| Memory[Local Mnemopi project memory]
    Session -->|Owner accepts a result| A[Architect]
    Memory -.->|Selected lessons only| Review[Archivist review]
    Evidence[Approved excerpts and decisions] --> Review
    A -->|Authorized note or proposal| Notes[Canonical Knowledge folder]
    Review -->|Curated updates| Notes
    Notes -->|Index and source references| Next[Next project session]
    Notes -.->|Optional one-way sync| Mirror[Private read-only mirror]
```

**Project memory** answers “what helped here before?” **Knowledge** answers “what did we decide, when, and why?” They are separate. A retained turn isn't a decision. Auto-Learn doesn't publish a note, and copying the notebook doesn't transfer a memory database.

### Optional OMP settings

If your installed OMP version supports these keys, merge the values you want into the corresponding sections of your private agent configuration. Don't replace the whole file or duplicate existing YAML keys.

```yaml
memory:
  backend: mnemopi
mnemopi:
  scoping: per-project
  autoRecall: true
  autoRetain: true
autolearn:
  enabled: true
  autoContinue: true
  minToolCalls: 5
  maxTurns: 3
```

This example allows a learning pass after at least five tool calls, with at most three extra model turns. It can consume additional tokens. Recalled material may enter a prompt sent to your model provider. Use a synthetic project when testing recall. Check the installed agent's effective settings before using it with private data.

### Keep the notebook useful

- **At acceptance:** capture a durable decision, reason, and check in the relevant project note. Link it once from the index. If the fix is only proposed, say so.
- **Daily:** run the [daily prompt](reviews/daily.md) manually against approved material. Try the sample note first. No access to your session databases is required.
- **Weekly:** run the [weekly prompt](reviews/weekly.md) to reconcile duplicates and identify decisions that need better evidence.
- **On another machine:** if you need a mirror, use a private sync tool you control. Copy only approved Markdown, verify the destination, and stop on conflicting edits. Track missing reviews separately from failed syncs. A mirror isn't a backup.

Once the manual steps work, you can create two Orca automations targeting Archivist with those prompts. For example, schedule daily review at 08:00 and weekly review on Monday at 09:00 in your own time zone. Grant only a dedicated, approved source folder. Without one, run the prompts manually and supply the evidence yourself. No sync, schedules, or data collection are installed by this kit.

## License

[MIT](LICENSE). Use and adapt the templates; retain the license notice when redistributing them.
