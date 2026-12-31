import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {applyReviewEvent} from './wordAuditEvents.js';
import {mergeAuditIpaEstimate} from './phonemeDecode.js';

test('inline Review later label is occurrence-specific, coexists with saved IPA, and survives bulk pass',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'kjb-audit-label-'));
  try{
    const file=join(folder,'fixture.cjs');
    await build({stdin:{contents:"export {previewVerseIpa} from './auditIpaPreview.ts'; export {default as AuditIpaWord} from '../../components/dev/AuditIpaWord.jsx';",resolveDir:fileURLToPath(new URL('.',import.meta.url))},bundle:true,platform:'node',format:'cjs',outfile:file,logLevel:'silent'});
    const {previewVerseIpa,AuditIpaWord}=createRequire(import.meta.url)(file);
    const unit={ref:'GEN:1:1',text:'Love love.'};
    const verse={...unit,occurrence:2,occurrenceCount:2};
    const flag={word:'love',action:'later',verse,later:true};
    let marks=applyReviewEvent({love:{occurrences:{'GEN:1:1#2':{result:'fix',ipa:'lʌv'}}}},flag);
    marks=applyReviewEvent(marks,{word:'love',action:'versePass',verse});
    marks=applyReviewEvent(marks,{word:'love',action:'all'});
    const evidence={metadataAvailable:true,overrides:{'love#2':'lʌv'}};
    let [first,second]=previewVerseIpa(unit,marks,evidence).values();
    assert.equal(first.reviewLater,false);
    assert.equal(second.reviewLater,true);
    assert.equal(second.override.kind,'IPA');
    const annotated=mergeAuditIpaEstimate(second,{ipa:'lʌv'});
    const html=renderToStaticMarkup(React.createElement(AuditIpaWord,{reading:annotated},'love.'));
    assert.match(html,/IPA saved/);
    assert.match(html,/Review later/);
    assert.doesNotMatch(renderToStaticMarkup(React.createElement(AuditIpaWord,{reading:first},'Love')),/Review later/);
    assert.equal([...previewVerseIpa(unit,marks).values()][1].override.provenance,'audit');
    marks=applyReviewEvent(marks,{...flag,later:false});
    second=[...previewVerseIpa(unit,marks,evidence).values()][1];
    assert.equal(second.reviewLater,false);
    assert.equal(second.override.kind,'IPA');
  }finally{await rm(folder,{recursive:true,force:true});}
});
