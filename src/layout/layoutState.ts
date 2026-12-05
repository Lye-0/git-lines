import type { GraphLayout } from './layoutTypes.js';

export class LayoutState {
  private current?: GraphLayout;
  private rowMap = new Map<string, number>();
  private laneMap = new Map<string, number>();
  private nodeLaneMap = new Map<string, number>();

  public get layout(): GraphLayout | undefined { return this.current; }
  public get rows(): Map<string, number> { return new Map(this.rowMap); }
  public get lanes(): Map<string, number> { return new Map(this.laneMap); }
  public get nodeLanes(): Map<string, number> { return new Map(this.nodeLaneMap); }

  public set(layout: GraphLayout): void {
    this.current = layout;
    // Operation annotation rows are presentation-only gaps inserted after
    // the structural row layout.  Keep the structural coordinates here so a
    // later page append does not insert the same virtual row a second time.
    // Unread-parent placeholders can move when a page replaces them with commits.
    // Keeping their rows would permanently reserve empty space between pages.
    const rows = new Map(layout.nodes.filter((node) => node.row !== undefined && node.kind !== 'history-boundary').map((node) => [node.id, node.row as number]));
    // Ref-only events are inserted afresh before the first commit on each
    // layout. Remove their rows as well as annotation gaps from cached
    // structural coordinates, including when an event later disappears.
    const virtualRows = [
      ...(layout.operationAnnotationRows ?? []).map((annotation) => annotation.row),
      ...layout.nodes.filter((node) => node.refOnly && node.row !== undefined).map((node) => node.row as number),
    ].sort((a, b) => b - a);
    for (const node of layout.nodes) if (node.refOnly) rows.delete(node.id);
    for (const virtualRow of virtualRows) {
      for (const [nodeId, row] of rows) {
        if (row > virtualRow) rows.set(nodeId, row - 1);
      }
    }
    this.rowMap = rows;
    this.laneMap = new Map(layout.tracks.map((track) => [track.id, track.lane]));
    this.nodeLaneMap = new Map(layout.nodes.filter((node) => node.lane !== undefined).map((node) => [node.id, node.lane as number]));
  }
}
