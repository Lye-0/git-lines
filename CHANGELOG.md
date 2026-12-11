# Changelog

## 1.3.3

- Fix live commits appearing in gray as PREVIOUS or UNREFERENCED while more history is loading.
- Keep Amend annotations and their previous commits with the corresponding rewritten history.

## 1.3.2

- Keep the current default branch route clear when an evidence-backed backward move leaves older commits on a merged side route, in both layout modes.
- Prevent repeated history loading from accumulating empty rows beneath Working Tree when ref movement events are displayed.
- Preserve commit ancestry and branch origins while routing the earlier branch history separately.

## 1.3.1

- Defer Amend-only PREVIOUS history until the corresponding rewritten context is loaded, preventing premature rows and misplaced Amend annotations.
- Recalculate legacy provisional row positions when the amended target enters the page, so incremental and fresh layouts agree in both modes.
- Preserve repeated Amend chains, independent historical routes, other operation contexts, and current refs without changing Git parent relationships or expanding history reads.

## 1.3.0

- Show branch refs and tags after sidebar commit messages, prioritizing badges as messages shorten.
- Switch sidebar ref names to laptop, cloud, and tag icons when space is limited; group extra refs as +N and keep full names in tooltips.
- Keep ref names until a long message would have less than an 80px preview, and delay sidebar horizontal scrolling by reducing the minimum message area from 120px to 96px.
- Fix reversed commit ordering and looping parent connections when additional history promotes reflog-only ancestors into the current DAG.
- Recalculate cached timeline rows only when they violate structural relationships, preserving normal pagination stability in both layout modes.
- Update Japanese, English, and Marketplace README descriptions for sidebar refs.

## 1.2.1

- Limit the filter field to 270px and prevent sudden width changes at wider toolbar breakpoints.
- Adapt editor and bottom-panel headers in stages: hide the repository path, then the full Git Lines name, then the icon before shrinking the filter field.
- Keep the Git Lines name intact instead of truncating it with an ellipsis, and preserve the sidebar toolbar layout.

## 1.2.0

- Add a filter menu integrated with the search field, with synchronized branch, row type, and worktree selections while preserving free-text search.
- Add branch candidate search, independent lists showing up to five options with thin scrollbars, and one-click filter clearing.
- Preserve filters during refresh and history loading, and reset them when switching repositories.
- Replace Load more text with a compact commit-and-plus icon and a loading indicator.
- Limit filter focus to the input and dismiss the graph legend on outside clicks, scrolling, or Escape.

## 1.1.3

- Remove the default Webview side padding so the graph fills the available width in all view locations.
- Center commit metadata vertically in compact Linked Worktree rows.
- Align file counts, additions, and deletions toward the right edge on wide views.

## 1.1.2

- Resize the extension icon to 1024 × 1024 pixels to meet the Marketplace upload limit.

## 1.1.1

- Keep selected commit and operation details open during automatic graph refresh in all views, and refresh their information.
- Clear details when the selected item disappears or the repository changes, and ignore late responses for an old selection.
- Replace the leading Linked Worktree icon and text with a compact two-line badge that fits within the row.

## 1.1.0

- Add saved graph settings beside the help button, including Standard and Default Fixed lane modes, Reflog, and Density.
- Keep the selected default branch leftmost in Default Fixed mode while preserving evidence-backed branch identities and independent source histories.
- Show receiving-branch continuation and source-branch intake for proven fast-forward merges without changing commit parents or current refs.
- Retain proven branch flow with Reflog off, while hiding operation marks, annotation rows, historical-only commits, and ghost refs.
- Improve branch routing and clear stale operation selections when their display is hidden or refreshed.
- Update Japanese, English, and Marketplace documentation to explain the current display behavior.

## 1.0.3

- Add Japanese and English README language links, with Japanese as the GitHub default.
- Use a dedicated English README for Marketplace, linking to both GitHub language versions.
- Show the Star on GitHub button only in the Marketplace README.

## 1.0.2

- Fix vertical graph alignment in Compact mode across editor, bottom-panel, and sidebar views.
- Keep nodes, connecting edges, and operation markers aligned while preserving Comfortable mode positioning.

## 1.0.1

- Improve automatic graph refresh after commits, branch changes, staging, and Git operation state changes, including linked worktrees.
- Refresh Working Tree changes using the built-in VS Code Git extension's state notifications.
- Coalesce rapid change notifications and prevent read-only status checks from triggering redundant refreshes.

## 1.0.0

- Add a dedicated sidebar view with narrower lanes, node-aligned messages, and click-to-open detail popovers.
- Default editor and bottom-panel views to Compact density and refresh the density selector design.
- Speed up history loading with validated caches, parallel Reflog reads, and a reused Git object reader.
- Improve long-distance parent routing, pagination boundaries, metadata alignment, and toolbar sizing while preserving Git parent relationships.

## 0.1.0

Initial release of Git Lines.

- Read-only Git DAG with stable branch lanes, Working Tree state, and commit details.
- Reflog history and evidence-based overlays for supported Git operations, including amend, cherry-pick, revert, reset, branch movement, and rebase.
- In-progress operation information, detached HEAD, linked worktrees, and complex merge topologies.
- Open the graph in an editor tab or the bottom panel from the Git Lines status bar item or Command Palette.
- Reflog visibility, display density, incremental history loading, and refresh controls.
