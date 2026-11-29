import type { GitCommit, HistoryEvent } from '../git/gitTypes.js';

/** Keep evidence available, but do not display an old Amend branch before its
 * rewritten context is on the page. Independent historical routes still own
 * their real ancestors, even when those objects were also amended elsewhere. */
export function deferredAmendHistory(events: HistoryEvent[], commits: Map<string, GitCommit>, reachable: Set<string>, visible: Set<string>): Set<string> {
  const amends = events.filter(event => event.type === 'amend' && event.fromOid);
  if (!amends.length) return new Set();
  const historyFrom = (roots: Iterable<string>): Set<string> => {
    const result = new Set<string>(), pending = [...roots];
    while (pending.length) {
      const oid = pending.pop()!;
      if (result.has(oid) || reachable.has(oid)) continue;
      const commit = commits.get(oid);
      if (!commit) continue;
      result.add(oid); pending.push(...commit.parentOids);
    }
    return result;
  };
  const paths = amends.map(event => ({ event, oids: historyFrom([event.fromOid!]) }));
  const allOld = new Set(paths.flatMap(path => [...path.oids]));
  const independent = events.filter(event => event.type !== 'amend').flatMap(event =>
    [event.fromOid, event.toOid, event.sourceOid, event.targetOid].filter((oid): oid is string => Boolean(oid)));
  independent.push(...[...commits.keys()].filter(oid => !reachable.has(oid) && !allOld.has(oid)));
  const context = new Set([...visible, ...historyFrom([...visible, ...independent])]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const { event, oids } of paths) {
      if (!context.has(event.toOid)) continue;
      for (const oid of oids) if (!context.has(oid)) { context.add(oid); changed = true; }
    }
  }
  return new Set([...allOld].filter(oid => !context.has(oid)));
}
