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
