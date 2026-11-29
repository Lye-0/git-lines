import { expect, it } from 'vitest';
import type { RepositorySnapshot, GitCommit } from '../../src/git/gitTypes';
import { buildGraphFacts } from '../../src/model/graphBuilder';
import { createGraphLayout } from '../../src/layout/graphLayout';
import { LayoutState } from '../../src/layout/layoutState';
import { assertRowInvariants } from '../../src/layout/rowLayout';

const oid=(c:string)=>c.repeat(40);
const commit=(c:string,parent:string|undefined,date:number):GitCommit=>({oid:oid(c),parentOids:parent?[oid(parent)]:[],subject:c,authorName:'A',committerName:'A',authorDate:date,committerDate:date});
function snapshot(count:number):RepositorySnapshot {
  const live=[commit('d','c',8),commit('c','b',6),commit('b','a',4),commit('a',undefined,1)];
  return {repository:{root:'C:/fixture',gitDir:'C:/fixture/.git',commonGitDir:'C:/fixture/.git',linkedWorktree:false,bare:false,shallow:false},
    commits:[...live.slice(0,count),...live.slice(count),commit('e','a',3)],visibleCommitCount:count,hasMore:count<4,
    refs:[{type:'local',fullName:'refs/heads/main',shortName:'main',oid:oid('d')}],
    workingTrees:[{worktreeId:'wt',path:'C:/fixture',headOid:oid('d'),branch:'main',detached:false,clean:true,staged:0,unstaged:0,untracked:0,conflicted:0}],
    operations:[],reflogs:[],shallowBoundaryOids:[],historyEvents:[{id:'amend',type:'amend',refName:'refs/heads/main',fromOid:oid('e'),toOid:oid('b'),timestamp:5}]};
}

it.each([false,true])('defers old Amend history until its current context is visible (fixed=%s)',fixed=>{
  const state=new LayoutState();
  for(const count of [1,2,3,4]){
    const s=snapshot(count),before=structuredClone(s),facts=buildGraphFacts(s,{showReflog:true});
    const options={visibleCommitCount:count,hasMore:s.hasMore,rowHeight:28,laneWidth:22,fixedDefault:fixed?{branch:'main',refName:'refs/heads/main',oid:oid('d'),source:'manual' as const}:undefined};
    const layout=createGraphLayout(facts,{...options,previousRows:state.layout?state.rows:undefined,previousLanes:state.lanes,previousNodeLanes:state.nodeLanes});
    expect(s).toEqual(before);expect(layout.edges).toEqual(facts.edges);assertRowInvariants(layout.nodes,layout.edges);
    expect(layout.nodes.filter(n=>n.kind==='commit')).toHaveLength(count);
    const old=layout.nodes.find(n=>n.oid===oid('e'));
    if(count<3){expect(old).toBeUndefined();expect(layout.historyRelations).toHaveLength(0);expect(layout.operationAnnotationRows).toHaveLength(0);expect(layout.historyRelationPaths).toHaveLength(0);}
    else {
      expect(old?.previousRoute).toBe(true);expect(layout.historyRelations).toHaveLength(1);expect(layout.historyRelationPaths).toHaveLength(1);
      const target=layout.nodes.find(n=>n.oid===oid('b'))!;const annotation=layout.operationAnnotationRows![0];
      expect(annotation.row).toBe(target.row!+1);expect(old!.row).toBe(annotation.row+1);
      const cold=createGraphLayout(facts,options);expect(layout.nodes.map(n=>[n.id,n.row])).toEqual(cold.nodes.map(n=>[n.id,n.row]));
    }
    state.set(layout);
  }
});

it('does not keep a legacy provisional old row when the amended target enters the page',()=>{
  const facts=buildGraphFacts(snapshot(3));const wt=facts.nodes.find(n=>n.kind==='working-tree')!;
  const previousRows=new Map([[wt.id,0],[`commit:${oid('d')}`,1],[`commit:${oid('e')}`,2],[`commit:${oid('c')}`,3]]);
  const opts={visibleCommitCount:3,hasMore:true};const result=createGraphLayout(facts,{...opts,previousRows});
  expect(result.nodes.map(n=>[n.id,n.row])).toEqual(createGraphLayout(facts,opts).nodes.map(n=>[n.id,n.row]));
});

it('defers a repeated Amend chain together and restores all proven relations',()=>{
  for(const count of [1,3]){
    const s=snapshot(count);s.commits.push(commit('f','a',2));
    s.historyEvents.push({id:'older-amend',type:'amend',refName:'refs/heads/main',fromOid:oid('f'),toOid:oid('e'),timestamp:3});
    const facts=buildGraphFacts(s);
    expect(facts.nodes.some(n=>n.oid===oid('e'))).toBe(count===3);expect(facts.nodes.some(n=>n.oid===oid('f'))).toBe(count===3);
    expect(facts.historyRelations).toHaveLength(count===3?2:0);
  }
});

it('preserves an old object needed by a separate reset context and unrelated history',()=>{
  const s=snapshot(1);s.commits.push(commit('f',undefined,2));
  s.historyEvents.push({id:'reset',type:'reset',refName:'refs/heads/main',fromOid:oid('e'),toOid:oid('d'),timestamp:9});
  const facts=buildGraphFacts(s);expect(facts.nodes.find(n=>n.oid===oid('e'))?.previousRoute).toBe(true);
  expect(facts.nodes.some(n=>n.oid===oid('f'))).toBe(true);expect(facts.historyRelations).toHaveLength(0);
});

it.each([false,true])('preserves visible branch tips and detached HEAD objects used as old Amend sources (detached=%s)',detached=>{
  const s=snapshot(1);s.commits.unshift(s.commits.splice(s.commits.findIndex(c=>c.oid===oid('e')),1)[0]);
  if(detached) s.workingTrees[0]={...s.workingTrees[0],headOid:oid('e'),branch:undefined,detached:true};
  else s.refs.push({type:'local',fullName:'refs/heads/feature',shortName:'feature',oid:oid('e')});
  const facts=buildGraphFacts(s);expect(facts.nodes.find(n=>n.oid===oid('e'))).toMatchObject({kind:'commit',previousRoute:false});
});

it('keeps Reflog OFF free of past commits and Amend markers',()=>{
  const f=buildGraphFacts(snapshot(3),{showReflog:false});expect(f.nodes.some(n=>n.oid===oid('e'))).toBe(false);expect(f.historyRelations).toHaveLength(0);
});

it('retains old ancestors shared by an independent historical route',()=>{
  const s=snapshot(1);s.commits.push(commit('f','e',7));
  const facts=buildGraphFacts(s);expect(facts.nodes.some(n=>n.oid===oid('f'))).toBe(true);
  expect(facts.nodes.some(n=>n.oid===oid('e'))).toBe(true);expect(facts.historyRelations).toHaveLength(0);
});
it('does not fabricate context when the amended target object is missing',()=>{
  const s=snapshot(2);s.commits=s.commits.filter(c=>c.oid!==oid('b'));
  const facts=buildGraphFacts(s);expect(facts.nodes.some(n=>n.oid===oid('e'))).toBe(false);
  expect(facts.historyRelations).toHaveLength(0);
});
