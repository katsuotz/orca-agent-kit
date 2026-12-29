# Inventory demo

## Earlier prototype: replace zero with the suggestion
<!-- memory: superseded -->
**Fictional example · 2026-01-05 · Superseded on 2026-01-12.** In the prototype, an explicit zero was treated as missing: the suggestion of 6 was saved instead. Source: synthetic prototype case `inventory-demo-00`.

## Current rule: keep an explicit zero
**Fictional example · 2026-01-12 · Accepted.** Keep an explicit zero in both single-row and batch saves. Zero means the shelf is empty; replacing it with a suggestion records stock that doesn't exist. Use the suggested quantity only when input is missing. In synthetic acceptance case `inventory-demo-01`, entering 0 saved 0 in both paths; omitting it saved the suggestion of 6. This decision supersedes the prototype rule above.
