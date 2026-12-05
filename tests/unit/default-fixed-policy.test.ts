import { describe, expect, it } from 'vitest';
import { resolveDefaultBranch } from '../../src/model/defaultBranchResolver.js';
import { branchCommitOrigins } from '../../src/model/branchProtection.js';
import type { GitCommit, GitRef, ReflogEntry } from '../../src/git/gitTypes.js';
import { createGraphLayout } from '../../src/layout/graphLayout.js';
import type { GraphFactModel } from '../../src/model/graphModel.js';

const ref = (name: string, oid: string): GitRef => ({ fullName: `refs/heads/${name}`, shortName: name, type: 'local', oid });
const head = (remote: string, branch: string): GitRef => ({ fullName: `refs/remotes/${remote}/HEAD`, shortName: `${remote}/HEAD`, type: 'symbolic', targetRef: `refs/remotes/${remote}/${branch}` });
const commit = (oid: string, parents: string[]): GitCommit => ({ oid, parentOids: parents, subject: oid, authorName: 'A', committerName: 'A', authorDate: 1, committerDate: 1 });
const entry = (i: number, old: string, oid: string, subject: string, refName = 'HEAD'): ReflogEntry => ({ refName, selector: `HEAD@{${i}}`, previousOid: old, newOid: oid, subject, timestamp: 1 });

describe('default target resolution', () => {
  it('requires actual remote metadata and resolves origin before other remotes', () => {
    expect(resolveDefaultBranch([ref('main', 'a')])).toBeUndefined();
    expect(resolveDefaultBranch([ref('main', 'a'), ref('trunk', 'b'), head('origin', 'trunk'), head('upstream', 'main')])).toMatchObject({ refName: 'refs/heads/trunk', branch: 'trunk' });
  });
  it('handles ambiguity, remote-only and removed manual targets', () => {
    expect(resolveDefaultBranch([ref('main', 'a'), ref('trunk', 'b'), head('one', 'main'), head('two', 'trunk')])).toBeUndefined();
    const refs: GitRef[] = [head('origin', 'trunk'), { fullName: 'refs/remotes/origin/trunk', shortName: 'origin/trunk', type: 'remote', oid: 'a' }];
    expect(resolveDefaultBranch(refs)).toMatchObject({ refName: 'refs/remotes/origin/trunk', branch: 'trunk' });
    expect(resolveDefaultBranch(refs, 'refs/remotes/origin/trunk')?.branch).toBe('trunk');
    expect(resolveDefaultBranch(refs, 'refs/heads/gone')).toBeUndefined();
  });
});

describe('branch creation evidence', () => {
  it('uses contiguous HEAD checkout/commit records, not ref movement', () => {
    const commits = [commit('a', []), commit('b', ['a']), commit('c', ['b'])];
    const logs = [entry(2, 'a', 'a', 'checkout: moving from main to feature'), entry(1, 'a', 'b', 'commit: first'), entry(0, 'b', 'c', 'merge feature: Fast-forward', 'refs/heads/main')];
    expect(branchCommitOrigins(logs, commits)).toEqual(new Map([['b', 'refs/heads/feature']]));
    expect(branchCommitOrigins([logs[0], { ...logs[1], selector: 'HEAD@{0}' }], commits).size).toBe(0);
    expect(branchCommitOrigins([logs[0], { ...logs[1], previousOid: 'wrong' }], commits).size).toBe(0);
  });
  it('does not carry branch identity through rebase or detached revision checkout', () => {
    const commits = [commit('b', ['a'])];
    expect(branchCommitOrigins([entry(1, 'a', 'a', 'checkout: moving from main to main~1'), entry(0, 'a', 'b', 'commit: detached')], commits).size).toBe(0);
    expect(branchCommitOrigins([entry(2, 'a', 'a', 'checkout: moving from main to feature'), entry(1, 'a', 'a', 'rebase (start)'), entry(0, 'a', 'b', 'commit: unknown')], commits).size).toBe(0);
  });
});

describe('separate fixed placement', () => {
  it.each([28, 30, 38])('retains protected identity, edges and rows while moving a non-default primary off lane zero (%i)', (rowHeight) => {
    const commits = [commit('c', ['a']), commit('b', ['a']), commit('a', [])];
    const refs = [ref('main', 'c'), ref('feature', 'b')];
    const facts: GraphFactModel = { commits, refs, primaryBranch: 'feature', nodes: commits.map((c, i) => ({ id: c.oid, oid: c.oid, kind: 'commit', subject: c.subject, refIds: [], timestamp: 3 - i })), edges: commits.flatMap((c) => c.parentOids.map((p) => ({ id: `${c.oid}:${p}`, type: 'parent', fromNodeId: c.oid, toNodeId: p }))), events: [], workingTrees: [], operations: [], shallowBoundaryOids: [] };
    const options = { visibleCommitCount: 3, hasMore: false, rowHeight };
    const old = createGraphLayout(facts, options);
    const fixed = createGraphLayout(facts, { ...options, fixedDefault: { refName: 'refs/heads/main', branch: 'main', oid: 'c', source: 'manual' } });
    expect(fixed.nodes.find((n) => n.oid === 'c')!.lane).toBe(0);
    expect(fixed.nodes.find((n) => n.oid === 'b')!.lane).toBeGreaterThan(0);
    expect(fixed.nodes.map((n) => [n.id, n.row, n.trackId])).toEqual(old.nodes.map((n) => [n.id, n.row, n.trackId]));
    expect(fixed.edges).toEqual(old.edges);
    expect(fixed.tracks.map((t) => [t.id, t.color, t.refNames])).toEqual(old.tracks.map((t) => [t.id, t.color, t.refNames]));
    expect(createGraphLayout(facts, options)).toEqual(old);
  });
});


describe('fixed default after a backward branch move', () => {
  it.each([[true, true], [true, false], [false, true], [false, false]])('keeps the current main spine clear (fixed=%s, reflog=%s)', (fixedMode, showReflog) => {
    const commits = [commit('head', ['merge']), commit('merge', ['base', 'feature']), commit('feature', ['old2']), commit('old2', ['old1']), commit('old1', ['base']), commit('base', [])];
    const refs = [ref('main', 'head'), ref('feature', 'feature')];
    const facts: GraphFactModel = { commits, refs, primaryBranch: 'main', nodes: commits.map((c, i) => ({ id: c.oid, oid: c.oid, kind: 'commit', subject: c.subject, refIds: [], timestamp: 6 - i })), edges: commits.flatMap((c) => c.parentOids.map((p) => ({ id: `${c.oid}:${p}`, type: 'parent', fromNodeId: c.oid, toNodeId: p }))), events: [], workingTrees: [], operations: [], shallowBoundaryOids: [], refMovementRelations: showReflog ? [{ id: 'move', kind: 'branch-move', refName: 'refs/heads/main', fromOid: 'old2', toOid: 'base', timestamp: 1, evidence: 'reflog' }] : [] };
    const reflogs = [entry(2, 'base', 'old1', 'commit: first', 'refs/heads/main'), entry(1, 'old1', 'old2', 'commit: second', 'refs/heads/main'), entry(0, 'old2', 'base', 'branch: Reset to base', 'refs/heads/main')];
    const target = { refName: 'refs/heads/main', branch: 'main', oid: 'head', source: 'manual' as const };
    const fixed = createGraphLayout(facts, { visibleCommitCount: commits.length, hasMore: false, protectionReflogs: reflogs, ...(fixedMode ? { fixedDefault: target } : { standardDefault: target }) });
    const lane = (oid: string) => fixed.nodes.find((n) => n.oid === oid)!.lane!;
    expect([lane('head'), lane('merge'), lane('base')]).toEqual([0, 0, 0]);
    expect(lane('old1')).toBeGreaterThan(0);
    expect(lane('old2')).toBe(lane('old1'));
    expect(lane('feature')).toBeGreaterThan(0);
    expect(fixed.edges).toEqual(facts.edges);
    const path = fixed.edgePaths!.find((edge) => edge.id === 'merge:base')!.d;
    const coords = path.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    expect(Math.max(...coords.filter((_, index) => index % 2 === 0))).toBeLessThanOrEqual(30);
  });
  it.each(['no move', 'unrelated target', 'unknown origin'])('does not move commits without complete evidence: %s', (kind) => {
    const commits = [commit('head', ['merge']), commit('merge', ['base', 'feature']), commit('feature', ['old']), commit('old', ['base']), commit('base', [])];
    const facts: GraphFactModel = { commits, refs: [ref('main', 'head'), ref('feature', 'feature')], primaryBranch: 'main', nodes: commits.map((c, i) => ({ id: c.oid, oid: c.oid, kind: 'commit', refIds: [], timestamp: 5 - i })), edges: commits.flatMap((c) => c.parentOids.map((p) => ({ id: `${c.oid}:${p}`, type: 'parent', fromNodeId: c.oid, toNodeId: p }))), events: [], workingTrees: [], operations: [], shallowBoundaryOids: [] };
    const logs = kind === 'no move' ? [] : [entry(0, 'old', kind === 'unrelated target' ? 'feature' : 'base', 'branch: Reset to base', 'refs/heads/main')];
    if (kind !== 'unknown origin') logs.push(entry(1, 'base', 'old', 'commit: old', 'refs/heads/main'));
    const layout = createGraphLayout(facts, { visibleCommitCount: 5, hasMore: false, protectionReflogs: logs, fixedDefault: { refName: 'refs/heads/main', branch: 'main', oid: 'head', source: 'manual' } });
    expect(layout.tracks.some((track) => track.id.startsWith('displaced:'))).toBe(false);
  });

});
