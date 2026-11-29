import { expect, it } from 'vitest';
import { createGitFixture } from '../fixtures/gitFixture';
import { GitClient } from '../../src/git/gitClient';
import { buildGraphFacts } from '../../src/model/graphBuilder';
import { createGraphLayout } from '../../src/layout/graphLayout';
import { LayoutState } from '../../src/layout/layoutState';
import { assertRowInvariants } from '../../src/layout/rowLayout';

it('keeps a buried Amend out of unread pages and restores it at its real context in both modes',async()=>{
  const f=createGitFixture();
  try {
    const create=(subject:string,date:string)=>{f.run(['commit','--allow-empty','-m',subject],{GIT_AUTHOR_DATE:date,GIT_COMMITTER_DATE:date});return f.run(['rev-parse','HEAD']).trim();};
    create('base','2025-01-01T00:00:00Z');const old=create('old','2025-01-02T00:00:00Z');
    f.run(['commit','--amend','--allow-empty','-m','new'],{GIT_AUTHOR_DATE:'2025-01-02T01:00:00Z',GIT_COMMITTER_DATE:'2025-01-02T01:00:00Z'});
    const target=f.run(['rev-parse','HEAD']).trim();
    for(let i=3;i<=10;i++)create(`later ${i}`,`2025-01-${String(i).padStart(2,'0')}T00:00:00Z`);
    for(const showReflog of [true,false]){
      const client=new GitClient(),states=[new LayoutState(),new LayoutState()];
      for(const count of [3,6,9,10]){
        const s=await client.readSnapshot(f.root,count,showReflog),before=structuredClone(s);
        const evidence=await client.readBranchProtection(s),facts=buildGraphFacts(s,{showReflog,branchEvidence:evidence});
        if(showReflog)expect(s.commits.some(c=>c.oid===old)).toBe(true);
        expect(s).toEqual(before);expect(facts.nodes.filter(n=>n.kind==='commit')).toHaveLength(count);
        for(const fixed of [false,true]){
          const state=states[Number(fixed)];const opts={visibleCommitCount:count,hasMore:s.hasMore,rowHeight:28,laneWidth:22,protectionReflogs:evidence,
            fixedDefault:fixed?{refName:'refs/heads/main',branch:'main',oid:s.refs.find(r=>r.fullName==='refs/heads/main')!.oid!,source:'manual' as const}:undefined};
          const l=createGraphLayout(facts,{...opts,previousRows:state.layout?state.rows:undefined,previousLanes:state.lanes,previousNodeLanes:state.nodeLanes});
          assertRowInvariants(l.nodes,l.edges);expect(l.edges).toEqual(facts.edges);
          const oldNode=l.nodes.find(n=>n.oid===old),newNode=l.nodes.find(n=>n.oid===target);
          if(count<9||!showReflog){expect(oldNode).toBeUndefined();expect(l.historyRelations).toHaveLength(0);expect(l.operationAnnotationRows).toHaveLength(0);expect(l.historyRelationPaths).toHaveLength(0);}
          else {
            expect(oldNode?.previousRoute).toBe(true);expect(l.historyRelations).toHaveLength(1);expect(l.historyRelationPaths).toHaveLength(1);
            expect(l.operationAnnotationRows![0].row).toBe(newNode!.row!+1);expect(oldNode!.row).toBe(newNode!.row!+2);
            expect(l.nodes.map(n=>[n.id,n.row])).toEqual(createGraphLayout(facts,opts).nodes.map(n=>[n.id,n.row]));
          }
          state.set(l);
        }
      }
    }
  } finally {f.dispose();}
},20000);
