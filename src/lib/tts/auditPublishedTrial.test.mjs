import test from 'node:test';
import assert from 'node:assert/strict';
import {promotePublishedTrial,canApproveAuditUnit,nextPublishedReviewIndex} from './auditPublishedTrial.js';
const row={ref:'GEN:1:1'},plan={remaining:4},trial={phase:'ready',row,trial:true,trialUrl:'blob:trial',timing:{words:[]}},recording={ref:'GEN:1:1:p999999',url:'https://example.test/recorded.mp3'};
test('exact successful push converts the active trial to saved state and enables whole verse approval',()=>{
 const before={ready:true,unit:row,plan,playback:trial};
 assert.equal(canApproveAuditUnit(before),false);
 const published=promotePublishedTrial(trial,row.ref,trial.trialUrl,recording,trial.timing);
 assert.equal(published.trial,undefined);
 assert.equal(published.recording,recording);assert.equal(published.timing,trial.timing);
 assert.equal(canApproveAuditUnit({...before,playback:published}),true);
 assert.equal(canApproveAuditUnit({...before,playback:published,applying:true}),false);
});
test('a late or unsuccessful publication cannot promote the wrong take',()=>{
 assert.equal(promotePublishedTrial(trial,'GEN:1:2',trial.trialUrl,recording,trial.timing),trial);
 assert.equal(promotePublishedTrial(trial,row.ref,'blob:other',recording,trial.timing),trial);
 assert.equal(promotePublishedTrial(trial,row.ref,trial.trialUrl,{},trial.timing),trial);
 assert.equal(canApproveAuditUnit({ready:true,unit:row,plan,playback:{...trial,phase:'loading'}}),false);
});
test('after pass, advance to the next occurrence; after approve all, skip the rest of the verse',()=>{
 const refs=['A','A','B','C'].map(ref=>({ref}));
 assert.equal(nextPublishedReviewIndex(refs,0,[1,3]),1);
 assert.equal(nextPublishedReviewIndex(refs,0,[1,3],true),3);
 assert.equal(nextPublishedReviewIndex(refs,3,[0,1]),undefined);
});

test('ordinary verse and whole-unit approval advances even with no preceding push',async()=>{
 const {shouldAdvanceAuditReview}=await import('./auditPublishedTrial.js');
 assert.equal(shouldAdvanceAuditReview({wholeVerse:true,published:false}),true);
 assert.equal(shouldAdvanceAuditReview({explicit:true,published:false}),true);
 assert.equal(shouldAdvanceAuditReview({published:true}),true);
 assert.equal(shouldAdvanceAuditReview({wholeVerse:false,explicit:false,published:false}),false);
});
test('after an ordinary whole-verse approval the next unresolved occurrence is in a different verse',async()=>{
 const {applyReviewEvent}=await import('./wordAuditEvents.js');
 const {createAuditReviewMatcher}=await import('./verseIpaReview.js');
 const row={word:'joshua',count:4,refs:[{ref:'JOS:1:1',occurrence:1},{ref:'JOS:1:1',occurrence:2},{ref:'JOS:1:2',occurrence:1},{ref:'JOS:1:3',occurrence:1}]};
 const marks=applyReviewEvent({joshua:{occurrences:{'JOS:1:2#1':{result:'fix',ipa:'dʒɒʃuə'}}}},{word:'joshua',action:'versePass',verse:row.refs[0]});
 const eligible=createAuditReviewMatcher(marks,new Map(),'unmarked',false);
 assert.equal(nextPublishedReviewIndex(row.refs,0,row.refs.map((_,i)=>i).filter(i=>eligible(row,row.refs[i])),true),3);
});
