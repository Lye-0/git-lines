---
id: rm-20261129-amend-page-context
topic: git-history-pagination
type: failure
status: active
maturity: candidate
created: 2026-11-29
last_verified: 2026-11-29
source_commit: "41fa656068ad215322be44682b3974bce8d08048"
related_files:
  - src/model/amendDisplayContext.ts
  - src/model/graphBuilder.ts
  - src/layout/graphLayout.ts
  - tests/unit/amend-page-context.test.ts
  - tests/integration/amend-page-context.test.ts
  - docs/technical/graph-architecture.md
tags:
  - amend
  - previous
  - pagination
  - display-context
---

# Amend needs page context even when its evidence is already loaded

## Conclusion

Reflog object acquisition is not permission to display an Amend's historical
source on a newer partial page. The old object may be real and correctly marked
PREVIOUS, yet have no visible rewritten target to anchor it. Pinning that early
row can later place the Amend annotation between unrelated current commits.
All parent edges can still point downwards, so structural cache validation does
not catch this semantic error.

Defer history belonging only to Amend until its target has display context;
activate repeated Amend chains backwards from that context. Keep evidence in the
snapshot, preserve visible/current objects and ancestors needed by independent
historical routes or other operations. If a legacy cached source already exists
when its target first enters the page, reflow the timeline without cached rows.
Do not add virtual parent edges to impose overlay order.

## Scope

Amend-only historical history outside the visible current page. Reset, Rebase,
independent historical routes, ref identity and real parent relationships retain
their existing contracts. This is separate from the structural parent-order
cache failure recorded in rm-20261128-reflog-row-cache-order. No additional Git
walk, unbounded read, fixture-specific OID, or subject similarity is required.

## Evidence

- Unit cases fail before the fix for early sources, repeated Amend and legacy
  row caches; tests also cover other-operation/shared-history ownership,
  current refs, detached HEAD, missing target objects and Reflog OFF.
- An independent temporary repository buries a real Amend under later commits.
  Pages 3/6 defer it, pages 9/10 restore it, in both modes and Reflog settings.
- Read-only real-history replay and browser rendering show no source or Amend
  annotation on early pages; once the target is visible, append and fresh
  layouts agree, with the annotation between the new and previous commits.

## Verification

Run unit and integration amend-page-context tests plus graph-builder,
reflog-pagination, layout and pagination-layout tests, then pnpm check. Inspect
page membership, retained evidence, cached source/target rows and annotation
midpoint independently. Use temporary repositories for destructive Git setup;
never expire a user's reflog or alter saved fixtures to reproduce this issue.
