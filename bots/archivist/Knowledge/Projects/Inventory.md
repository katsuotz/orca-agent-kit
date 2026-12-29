# Inventory demo

## Keep an explicit zero

**Fictional example · 2026-01-12 · Accepted**

- **Decision:** Use the suggested quantity only when the input is missing. Keep an explicit zero in both single-row and batch saves.
- **Reason:** Zero means the shelf is empty. Replacing it with the suggestion records stock that doesn't exist.
- **Evidence:** In a sample case with a suggested quantity of 6, entering 0 saved 0 in both paths. Omitting the quantity saved 6.
- **Source:** Synthetic acceptance case `inventory-demo-01`, described above. No production data or live test is implied.

For a later change, add a dated decision with its source and say which earlier decision it supersedes.
