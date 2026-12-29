import test from 'node:test';
import assert from 'node:assert/strict';
import {auditRecordingIdentity,auditRecordingReviewStatus} from './auditRecordingIdentity.js';
test('stored voice distinguishes standard Ryan and Dragon HD, and missing data is unknown',()=>{
 assert.equal(auditRecordingIdentity({voice:'en-GB-RyanNeural'}).label,'Ryan Neural (UK)');
 assert.equal(auditRecordingIdentity({voice:'en-GB-Ryan:DragonHDLatestNeural'}).label,'Ryan Dragon HD (UK)');
 assert.equal(auditRecordingIdentity({voice:'another-voice'}).label,'another-voice');
 assert.deepEqual(auditRecordingIdentity({}),{label:'Voice unknown',voice:null,savedAt:null});
 const time='2026-12-29T04:50:00.000Z';
 assert.equal(auditRecordingIdentity({createdAt:time}).savedAt.toISOString(),time);
 assert.equal(auditRecordingIdentity({createdAt:'unknown'}).savedAt,null);
});
test('All words shows exact occurrence status alongside recording identity, not in Not reviewed',()=>{
 const base={show:'all',ready:true,word:'chamois',occurrence:1,occurrenceCount:2};
 assert.deepEqual(auditRecordingReviewStatus({...base,decision:'pass'}),{label:'chamois #1: Passed',className:'audit-count-pass'});
 assert.deepEqual(auditRecordingReviewStatus({...base,occurrence:2,decision:'fix'}),{label:'chamois #2: Fixed',className:'audit-count-fix'});
 assert.equal(auditRecordingReviewStatus({...base,occurrence:2}).label,'chamois #2: Not reviewed');
 assert.equal(auditRecordingReviewStatus({...base,ready:false}).label,'chamois #1: Review status loading');
 assert.equal(auditRecordingReviewStatus({...base,show:'unmarked',decision:'pass'}),null);
 assert.equal(auditRecordingReviewStatus({...base,word:null}),null);
});
