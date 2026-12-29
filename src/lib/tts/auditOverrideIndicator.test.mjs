import test from 'node:test';
import assert from 'node:assert/strict';
import {auditOverrideIndicator,recordedWordReading} from './auditOverrideIndicator.js';
test('stored override labels exact occurrences without mistaking dictionary or audit references for recorded metadata',()=>{
 const evidence={metadataAvailable:true,overrides:{'jude#2':'direct:Jood'}};
 assert.equal(auditOverrideIndicator('jude',1,null,evidence),null);
 const actual=auditOverrideIndicator('jude',2,null,evidence);
 assert.equal(actual.provenance,'recorded');assert.equal(actual.kind,'Respell');assert.equal(actual.value,'Jood');
 const audit=auditOverrideIndicator('jude',1,{result:'fix',ipa:'dʒuːd'},evidence);
 assert.equal(audit.provenance,'audit');
 const trial=auditOverrideIndicator('jude',2,null,evidence,[{word:'jude',occurrence:2,reading:'original:'}]);
 assert.equal(trial.provenance,'trial');assert.equal(trial.kind,'Original');
});

test('word editor distinguishes true saved original, respell, IPA, default and unavailable metadata',()=>{
 const evidence={metadataAvailable:true,overrides:{'paul#1':'original:','paul#2':'direct:Pawl','paul#3':'pɔːl'}};
 assert.equal(recordedWordReading('paul',1,evidence).kind,'Original');
 assert.deepEqual(recordedWordReading('paul',2,evidence),{kind:'Respell',value:'Pawl',confirmed:true});
 assert.deepEqual(recordedWordReading('paul',3,evidence),{kind:'IPA',value:'pɔːl',confirmed:true});
 assert.equal(recordedWordReading('paul',4,evidence).kind,'Default');
 assert.equal(recordedWordReading('paul',2,{metadataAvailable:false,overrides:evidence.overrides}).kind,'Unknown');
 assert.equal(recordedWordReading('paul',2,{metadataAvailable:true,overrides:{'paul#2':'original:'}}).kind,'Original');
});
