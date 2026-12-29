import test from 'node:test';
import assert from 'node:assert/strict';
import {combinedReviewCorrections,combinedUnitEdits,combinedRequest,matchesCombinedTrial,changedVerse,groupReviewCards} from './auditCombinedReview.js';
const card=(word,ref,occurrence=1)=>({row:{word,refs:[{ref,occurrence}]},index:0});
test('combine entered readings for the main and temporary occurrences of one verse only',()=>{
 const cards=[card('paul','PHM:1:1'),card('timothy','PHM:1:1'),card('paul','PHM:1:2'),card('a','PHM:1:1')];
 const pa='paul|PHM:1:1#1',ti='timothy|PHM:1:1#1',other='paul|PHM:1:2#1';
 const result=combinedReviewCorrections(cards,'PHM:1:1',{[pa]:'pɔːl',[other]:'pæl'},{[ti]:'TIM-uh-thee'},{[pa]:'ipa',[ti]:'direct',[other]:'ipa'});
 assert.deepEqual(result,[{word:'paul',occurrence:1,ipa:'pɔːl'},{word:'timothy',occurrence:1,directRespell:'TIM-uh-thee'}]);
 assert.deepEqual(combinedRequest(result),{corrections:result});
 assert.deepEqual(combinedRequest([]),{regenerate:true});
 assert.equal(combinedReviewCorrections(cards.slice(0,1),'PHM:1:1',{[pa]:'pɔːl'},{[ti]:'TIM-uh-thee'},{[pa]:'ipa',[ti]:'direct'}).length,1);
});
test('temporary cards close when moving to another reference, but not on same-verse replay',()=>{
 assert.equal(changedVerse('PHM:1:1','PHM:1:2'),true);
 assert.equal(changedVerse('PHM:1:2','PHM:1:1'),true);
 assert.equal(changedVerse('PHM:1:1','PHM:1:1'),false);
 assert.equal(changedVerse(null,'PHM:1:1'),false);
});

test('temporary words share their main review panel, independent of other words or verses',()=>{
 const main={...card('paul','PHM:1:1'),key:'paul'};
 const extra={...card('timothy','PHM:1:1'),key:'temporary',extra:true,temporaryScope:'paul|PHM:1:1'};
 const other={...card('titus','TIT:1:1'),key:'titus'};
 const groups=groupReviewCards([main,other,extra]);
 assert.equal(groups.length,2);
 assert.deepEqual(groups[0].cards,[main,extra]);
 assert.deepEqual(groups[1].cards,[other]);
 assert.deepEqual(groupReviewCards([extra,main])[0].cards,[main,extra]);
 assert.deepEqual(groupReviewCards([extra])[0].cards,[extra]);
 const shared=groupReviewCards([main,extra],main.row.refs[0]);
 assert.equal(shared.length,1);
 assert.deepEqual(shared[0].cards,[main,extra]);
});

test('all matching units group distinct words and added occurrences in one canonically ordered verse panel',()=>{
 const a={...card('paul','PHM:1:1'),key:'a'};
 const b={...card('timothy','PHM:1:1'),key:'b'};
 const extra={...card('prisoner','PHM:1:1'),key:'extra',extra:true,temporaryScope:'unit|PHM:1:1'};
 const next={...card('paul','PHM:1:2'),key:'c'};
 const groups=groupReviewCards([a,extra,b,next],null,true);
 assert.deepEqual(groups.map(g=>g.key),['unit|PHM:1:1','unit|PHM:1:2']);
 assert.deepEqual(groups[0].cards,[a,b,extra]);
});

test('the combined panel includes every exact reference draft even with its editor closed, and preserves repeats',()=>{
 const unit={ref:'PHM:1:1',text:'Paul and Timothy, Paul.'};
 const p1='paul|PHM:1:1#1',p2='paul|PHM:1:1#2',t='timothy|PHM:1:1#1',other='paul|PHM:1:2#1';
 const modes={[p1]:'ipa',[p2]:'original',[t]:'direct',[other]:'ipa'};
 const drafts={[p1]:'pɔːl',[other]:'pæl'},respells={[t]:'TIM-uh-thee'};
 const plan=combinedUnitEdits(unit,drafts,respells,modes);
 assert.equal(plan.blocked,false);
 assert.deepEqual(plan.corrections,[{word:'paul',occurrence:1,ipa:'pɔːl'},{word:'paul',occurrence:2,original:true},{word:'timothy',occurrence:1,directRespell:'TIM-uh-thee'}]);
 const trial={requestKey:JSON.stringify(combinedRequest(plan.corrections))};
 assert.equal(matchesCombinedTrial(trial,plan),true);
 const changed=combinedUnitEdits(unit,drafts,{[t]:'TIM'},modes);
 assert.equal(matchesCombinedTrial(trial,changed),false);
 const incomplete=combinedUnitEdits(unit,drafts,{[t]:''},modes);
 assert.equal(incomplete.blocked,true);assert.equal(incomplete.issues[0].key,t);
 assert.equal(matchesCombinedTrial({requestKey:JSON.stringify(combinedRequest(incomplete.corrections))},incomplete),false);
 const preferred=combinedUnitEdits(unit,drafts,{[t]:''},modes,{word:'timothy',occurrence:1,directRespell:'TIM-uh-thee'});
 assert.equal(matchesCombinedTrial(trial,preferred),true);
});
test('invalid IPA and nonexistent occurrences block the combined action rather than being silently omitted',()=>{
 const unit={ref:'GEN:1:1',text:'Bow and lead.'};
 const a='bow|GEN:1:1#1',b='lead|GEN:1:1#2';
 const plan=combinedUnitEdits(unit,{[a]:'INVALID'}, {},{[a]:'ipa',[b]:'original'});
 assert.equal(plan.blocked,true);assert.equal(plan.issues.length,2);assert.equal(plan.corrections.length,0);
});
