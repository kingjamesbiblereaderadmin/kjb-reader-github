import test from 'node:test';
import assert from 'node:assert/strict';
import {nextReviewQueue,matchingAuditVerses,canPlayAllAuditVerses} from './auditPlaybackQueue.js';
test('audit play-all requires an explicit review decision after every verse including the last',()=>{
 const current={rows:['GEN:1:1','GEN:1:2'],index:0,reviewGate:true,awaitingReview:false};
 assert.equal(nextReviewQueue(current,'next'),null);
 assert.equal(nextReviewQueue(current,'reviewed'),null);
 assert.deepEqual(nextReviewQueue(current,'ended'),{type:'waiting'});
 const waiting={...current,awaitingReview:true};
 assert.equal(nextReviewQueue(waiting,'ended'),null);
 assert.equal(nextReviewQueue(waiting,'next'),null);
 assert.deepEqual(nextReviewQueue(waiting,'reviewed'),{type:'advance',index:1});
 assert.deepEqual(nextReviewQueue({...current,index:1},'ended'),{type:'waiting'});
 assert.deepEqual(nextReviewQueue({...waiting,index:1},'reviewed'),{type:'complete'});
});
test('ordinary recorded-verse player queues still advance automatically',()=>{
 const queue={rows:['a','b'],index:0,reviewGate:false};
 assert.deepEqual(nextReviewQueue(queue,'ended'),{type:'advance',index:1});
 assert.deepEqual(nextReviewQueue(queue,'next'),{type:'advance',index:1});
 assert.deepEqual(nextReviewQueue({...queue,index:1},'ended'),{type:'complete'});
});

test('missing audio waits for an explicit skip instead of stalling or auto-advancing',()=>{
 const queue={rows:['a','b'],index:0,reviewGate:true,awaitingReview:false};
 assert.deepEqual(nextReviewQueue(queue,'unavailable'),{type:'waiting',unavailable:true});
 assert.deepEqual(nextReviewQueue({...queue,awaitingReview:true,unavailable:true},'reviewed'),{type:'advance',index:1});
});

test('play all is offered only for more than one distinct in-scope recording; repeated occurrences do not count as extra verses',()=>{
 const refs=[{ref:'JDE:0:book-full',occurrence:1},{ref:'JDE:1:1',occurrence:1},{ref:'JDE:1:1',occurrence:2}];
 assert.equal(canPlayAllAuditVerses(matchingAuditVerses(refs,new Set(['JDE:1:1']))),false);
 assert.equal(canPlayAllAuditVerses(matchingAuditVerses(refs)),true);
 const onlySecond=matchingAuditVerses(refs,null,r=>r.occurrence===2);
 assert.equal(onlySecond.length,1);assert.equal(onlySecond[0].occurrence,2);
 assert.equal(canPlayAllAuditVerses(onlySecond),false);
});
