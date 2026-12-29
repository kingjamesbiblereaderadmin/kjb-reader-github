import test from 'node:test';
import assert from 'node:assert/strict';
import {auditRecordingIdentity} from './auditRecordingIdentity.js';
test('stored voice distinguishes standard Ryan and Dragon HD, and missing data is unknown',()=>{
 assert.equal(auditRecordingIdentity({voice:'en-GB-RyanNeural'}).label,'Ryan Neural (UK)');
 assert.equal(auditRecordingIdentity({voice:'en-GB-Ryan:DragonHDLatestNeural'}).label,'Ryan Dragon HD (UK)');
 assert.equal(auditRecordingIdentity({voice:'another-voice'}).label,'another-voice');
 assert.deepEqual(auditRecordingIdentity({}),{label:'Voice unknown',voice:null,savedAt:null});
 const time='2026-12-29T04:50:00.000Z';
 assert.equal(auditRecordingIdentity({createdAt:time}).savedAt.toISOString(),time);
 assert.equal(auditRecordingIdentity({createdAt:'unknown'}).savedAt,null);
});
