import test from 'node:test';
import assert from 'node:assert/strict';
import {auditOverrideIndicator} from './auditOverrideIndicator.js';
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
