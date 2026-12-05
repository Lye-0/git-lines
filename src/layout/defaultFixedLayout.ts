import type { GraphFactModel, GraphNode, GraphTrack } from '../model/graphModel.js';
import type { DefaultBranchTarget } from '../model/defaultBranchResolver.js';
import type { ReflogEntry } from '../git/gitTypes.js';
import { branchCommitOrigins } from '../model/branchProtection.js';
import { branchPaletteColor, preferredBranchPaletteIndex, LIVE_BRANCH_PALETTE } from '../utils/color.js';
import type { computeLaneLayout } from './laneLayout.js';

type LaneResult = ReturnType<typeof computeLaneLayout>;

/** A separate placement policy. Legacy output is immutable and never receives
 * these lanes as its previous-layout state. Source-branch commits stay off 0. */
export function defaultFixedLayout(legacy: LaneResult, facts: GraphFactModel, target: DefaultBranchTarget, reflogs: ReflogEntry[], fixed = true): LaneResult {
  const tracks = legacy.tracks.map((t) => ({ ...t }));
  const defaultTrack = tracks.find((t) => t.refNames.includes(target.refName));
  if (!defaultTrack) return legacy;
  const origins = branchCommitOrigins(reflogs, facts.commits);
  const forOrigin = (ref: string): GraphTrack => {
    const existing = tracks.find((t) => t.refNames.includes(ref) || t.id === `protected:${ref}`);
    if (existing) return existing;
    const family = ref.slice('refs/heads/'.length);
    let color = branchPaletteColor(preferredBranchPaletteIndex(family));
    for (let i = 0; i < LIVE_BRANCH_PALETTE.length && tracks.some((t) => t.color === color); i++) color = branchPaletteColor(i);
    const track: GraphTrack = { id: `protected:${ref}`, label: family, family, kind: 'local', lane: 1, color, refNames: [] };
    tracks.push(track); return track;
  };
  // A proven backward move may leave commits on a later merged side path.
  // Keep the current default first-parent spine on lane zero and give the
  // abandoned interval a separate route without changing its origin or DAG.
  const commitsByOid = new Map(facts.commits.map((commit) => [commit.oid, commit]));
  const spine = new Set<string>();
  let cursor: string | undefined = target.oid;
  while (cursor && !spine.has(cursor)) {
    spine.add(cursor);
    cursor = commitsByOid.get(cursor)?.parentOids[0];
  }
  const displaced = new Map<string, string>();
  for (const entry of reflogs) {
    if (entry.refName !== target.refName || !entry.previousOid || !/^(?:branch: Reset to |reset: moving to )/i.test(entry.subject)) continue;
    const interval: string[] = [];
    let current: string | undefined = entry.previousOid;
    const seen = new Set<string>();
    while (current && current !== entry.newOid && !seen.has(current)) {
      seen.add(current);
      interval.push(current);
      current = commitsByOid.get(current)?.parentOids[0];
    }
    if (current !== entry.newOid || !commitsByOid.has(entry.newOid)) continue;
    for (const oid of interval) if (!spine.has(oid) && origins.get(oid) === target.refName) displaced.set(oid, entry.previousOid);
  }
  const displacedTrack = (tip: string): GraphTrack => {
    const id = `displaced:${target.refName}:${tip}`;
    const existing = tracks.find((track) => track.id === id);
    if (existing) return existing;
    const track: GraphTrack = { ...defaultTrack, id, refNames: [], lane: fixed ? 1 : Math.max(0, ...tracks.map((item) => item.lane)) + 1, segments: undefined };
    tracks.push(track);
    return track;
  };
  const nodes = legacy.nodes.map((n) => {
    const origin = n.oid && (n.kind === 'commit' || n.kind === 'reflog-commit') ? origins.get(n.oid) : undefined;
    const oldTip = n.oid && displaced.get(n.oid);
    if (n.trackId === defaultTrack.id && oldTip) {
      const track = displacedTrack(oldTip);
      return { ...n, trackId: track.id, lane: track.lane };
    }
    // Preserve all existing non-default route identities. Only separate
    // commits the legacy policy absorbed into the default route.
    if (fixed && n.trackId === defaultTrack.id && origin && origin !== `refs/heads/${target.branch}` && origin !== target.refName) {
      const track = forOrigin(origin);
      return { ...n, trackId: track.id, lane: track.lane };
    }
    return { ...n };
  });
  if (!fixed) {
    if (nodes.every((n, i) => n.trackId === legacy.nodes[i].trackId)) return legacy;
    for (const track of tracks.filter((item) => item.id.startsWith('displaced:'))) {
      const route = nodes.filter((node) => node.trackId === track.id && node.row !== undefined);
      if (route.length) track.segments = [{ startRow: Math.min(...route.map((node) => node.row!)), endRow: Math.max(...route.map((node) => node.row!)), lane: track.lane }];
    }
    return { nodes, tracks, lanes: new Map(tracks.map((track) => [track.id, track.lane])) };
  }
  if (nodes.every((n, i) => n.trackId === legacy.nodes[i].trackId && (n.trackId === defaultTrack.id ? n.lane === 0 : (n.lane ?? 0) > 0))) return legacy;

  type Group = { key: string; trackId: string; preferred: number; nodes: GraphNode[]; start: number; end: number; lane?: number };
  const groups = new Map<string, Group>();
  const groupByNode = new Map<string, Group>();
  for (const n of nodes) {
    const key = `${n.trackId}:${n.lane}`;
    const g = groups.get(key) ?? { key, trackId: n.trackId ?? '', preferred: n.lane ?? 1, nodes: [], start: n.row ?? 0, end: n.row ?? 0 };
    g.nodes.push(n); g.start = Math.min(g.start, n.row ?? 0); g.end = Math.max(g.end, n.row ?? 0);
    groups.set(key, g); groupByNode.set(n.id, g);
  }
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  for (const edge of facts.edges) {
    const a = groupByNode.get(edge.fromNodeId), b = groupByNode.get(edge.toNodeId);
    const source = nodeById.get(edge.fromNodeId), dest = nodeById.get(edge.toNodeId);
    if (!a || !b || !source || !dest) continue;
    for (const g of [a, b]) { g.start = Math.min(g.start, source.row ?? 0, dest.row ?? 0); g.end = Math.max(g.end, source.row ?? 0, dest.row ?? 0); }
  }
  const occupied = new Map<number, Group[]>();
  for (const g of [...groups.values()].sort((a, b) => a.start - b.start || a.preferred - b.preferred || a.key.localeCompare(b.key))) {
    let lane = g.trackId === defaultTrack.id ? 0 : Math.max(1, g.preferred);
    if (lane !== 0) {
      while ((occupied.get(lane) ?? []).some((other) => other.trackId !== g.trackId && other.end >= g.start && g.end >= other.start)) lane++;
      occupied.set(lane, [...(occupied.get(lane) ?? []), g]);
    }
    g.lane = lane; for (const n of g.nodes) n.lane = lane;
  }
  for (const track of tracks) {
    const segments = [...groups.values()].filter((g) => g.trackId === track.id).map((g) => ({ startRow: g.start, endRow: g.end, lane: g.lane! }));
    track.segments = segments;
    track.lane = track.id === defaultTrack.id ? 0 : segments[0]?.lane ?? Math.max(1, track.lane);
  }
  return { nodes, tracks, lanes: new Map(tracks.map((t) => [t.id, t.lane])) };
}
