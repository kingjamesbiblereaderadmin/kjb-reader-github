import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BIBLE_BOOKS} from '../bibleData.js';
import {buildWordList} from './wordAudit.js';
const scan=JSON.parse(readFileSync(new URL('./historicalDictionaryScan.json',import.meta.url)));
const localImport=async path=>{
  const code=readFileSync(new URL(path,import.meta.url),'utf8').replace(/'@\/lib\/([^']+)'/g,(_,name)=>JSON.stringify(new URL('../'+name+'.js',import.meta.url).href));
  return import('data:text/javascript,'+encodeURIComponent(code));
};
test('historical scan covers the full saved non-name list, including spoken notes',async()=>{
  const {parsePceText}=await localImport('../biblePceParser.js');
  const {auditNoteUnits}=await localImport('./auditNoteUnits.js');
  const bible=parsePceText(new TextDecoder('windows-1252').decode(readFileSync(new URL('../../../public/pce-bible.txt',import.meta.url))));
  const units=auditNoteUnits(BIBLE_BOOKS,bible);
  const rows=new Map(buildWordList(BIBLE_BOOKS,bible,null,units).map(r=>[r.word,r]));
  assert.equal(Object.keys(scan.words).length,1678);
  const missing=[];
  let counted=0,sections=0;
  for(const [word,entry] of Object.entries(scan.words)){
    const row=rows.get(word);
    if(!row)missing.push(word);
    assert.equal(entry.count,row?.count??0,word);
    assert.equal(entry.sectionCount,row?.refs.filter(v=>v.verse===0).length??0,word);
    counted+=entry.count;sections+=entry.sectionCount;
    if(entry.status==='source_verified'){
      assert.equal(Object.keys(entry.targets).length,row.count,word);
      for(const v of row.refs)assert.ok(entry.targets[v.ref+'#'+v.occurrence],v.ref);
    }else assert.equal(entry.targets,undefined,word+' must not infer an IPA from unverified OCR');
  }
  assert.deepEqual(missing,['windeth']);
  assert.equal(counted,scan.summary.occurrences);
  assert.equal(sections,scan.summary.nonverseOccurrences);
  assert.equal(scan.summary.targetWords,3);
  assert.equal(scan.summary.targetOccurrences,72);
  assert.equal(scan.summary.pendingSource,1674);
});
