---
name: memory-audit
description: "Find duplicate, outdated and contradictory Auto-Learn lessons in this project's OMP memory and retire the ones you approve."
disable-model-invocation: true
---

# Memory audit

Auto-Learn cannot see its earlier lessons when it saves a new one, so rewrites and outdated versions pile up and recall returns them all. This audit covers the memory of the current folder. Another project needs its own run from its own folder.

## 1. Scan

From the project folder, run `bun <skill directory>/scan.js`. It only reads. Similar lessons come out as groups with their full text, the rest as one line each.

## 2. Judge

Give every lesson in every group one verdict:

- **Keep**: the newest lesson whose statements are all still true. Lessons that state different facts about the same topic are all kept.
- **Retire**: a kept lesson says the same thing, or shows that this one is no longer true.
- **Ask**: two lessons disagree, and neither their dates nor a quick look at the file, setting or command they name settles it.

Read the single lines too. When one contradicts a group, open it with `read memory://<id>` and judge it with that group.

When a retired lesson holds a detail that is still true and missing from the kept one, write the kept lesson's full new text with that detail added.

## 3. Show the list

Show a table with one numbered row per group that changes: topic, the lesson to keep, the lessons to retire, why, and the detail added. Put the Ask cases under it as questions. Say that OMP has no command to bring a retired lesson back. Then stop and wait for the user to approve all rows or name the ones to skip.

## 4. Apply the approved rows

1. Add the missing detail with `memory_edit` `update` on the kept id. In a shell, send it as JSON on stdin (`memory_edit -j -` with a quoted heredoc), because lessons are full of backticks and `$`.
2. Retire each old lesson with `memory_edit` `invalidate`, with `replacement_id` set to the kept id.
3. Scan again. The audit is done when every retired id is gone from the output. Report the number of active lessons before and after.
