import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuditCategoryMatcher,validExcludedCategories,normalCategoryKey,auditExcludedUnitRefs,auditScopeWithoutExcludedUnits,auditRowsWithoutExcludedUnits} from './auditCategoryFilters.js';
const match=createAuditCategoryMatcher({names:['christ','jehovah-nissi','seth'],candidates:['angel'],contextual:['bow','lead']});
const word=(word,count=10)=>({word,count});
test('ordinary includes one-letter and contextual words, not name inventories',()=>{
  assert.equal(match(word('a'),'ordinary'),true);
  assert.equal(match(word('bow'),'ordinary'),true);
  assert.equal(match(word('seth'),'ordinary'),false);
  assert.equal(match(word('angel'),'ordinary'),false);
});
test('multiple overlapping exclusions take precedence over inclusion',()=>{
  assert.equal(match(word('bow'),'ordinary',['contextual','rare']),false);
  assert.equal(match(word('table',3),'ordinary',['contextual','rare']),false);
  assert.equal(match(word('table',4),'ordinary',['contextual','rare']),true);
  assert.equal(match(word('seth'),'names',['names']),false);
});
test('name normalization and hyphenated exclusions',()=>{
  assert.equal(match(word('Christ’s'),'names'),true);
  assert.equal(match(word('jehovah-nissi'),'names'),true);
  assert.equal(match(word('jehovah-nissi'),'all',['hyphenated']),false);
  assert.equal(normalCategoryKey('Christ’s'),'christ');
});
test('custom list respects exclusions and saved filters are sanitized',()=>{
  assert.equal(match(word('bow'),'custom',['contextual'],new Set(['bow'])),false);
  assert.equal(match(word('table'),'custom',[],new Set(['table'])),true);
  assert.deepEqual(validExcludedCategories(['names','names','all','custom','rare','invalid']),['names','rare']);
  assert.deepEqual(validExcludedCategories(null),[]);
});

test('combined archaic category uses the Bible inventory, not a naive suffix match',async()=>{
  const {readFileSync}=await import('node:fs');
  const source=JSON.parse(readFileSync(new URL('./auditCategories.json',import.meta.url)));
  const matches=createAuditCategoryMatcher(source);
  for(const term of ['denieth','doeth','sittest','diddest','hadst','hath','thou','musick','bdellium'])assert.equal(matches(word(term),'archaic'),true,term);
  for(const term of ['best','rest','priest','teeth','seth','nazareth','greatest','twentieth'])assert.equal(matches(word(term),'archaic'),false,term);
  assert.equal(matches(word('denieth'),'all',['archaic']),false);
});

test('excluded categories remove entire verses and spoken sections, even for unrelated ordinary search words',()=>{
 const title={ref:'GEN:0:book-full'},a={ref:'GEN:1:1'},b={ref:'GEN:1:2'},c={ref:'GEN:1:chapter'};
 const words=[
  {word:'seth',count:2,refs:[title,a]},
  {word:'angel',count:1,refs:[c]},
  {word:'bow',count:3,refs:[a,b,c]},
  {word:'table',count:2,refs:[a,b]}
 ];
 const excluded=auditExcludedUnitRefs(words,['names','candidates'],match);
 assert.deepEqual([...excluded].sort(),[title.ref,a.ref,c.ref].sort());
 const scope=auditScopeWithoutExcludedUnits([title,a,b,c],null,excluded);
 assert.deepEqual([...scope],[b.ref]);
 assert.deepEqual([...auditScopeWithoutExcludedUnits([title,a,b,c],new Set([a.ref]),excluded)],[]);
 assert.equal(auditScopeWithoutExcludedUnits([title,a,b,c],null,new Set()),null);
 const projected=auditRowsWithoutExcludedUnits(words,excluded);
 assert.deepEqual(projected.map(row=>[row.word,row.count,row.refs.map(v=>v.ref)]),[['bow',1,[b.ref]],['table',1,[b.ref]]]);
 assert.equal(words[2].refs.length,3);
 assert.equal(words[2].count,3);
});
test('empty or fully blocked reference scopes never fall back to all verses',()=>{
 const units=[{ref:'A'},{ref:'B'}];
 assert.deepEqual([...auditScopeWithoutExcludedUnits(units,null,new Set(['A','B']))],[]);
 assert.deepEqual([...auditScopeWithoutExcludedUnits(units,new Set(),new Set(['A']))],[]);
});

test('multi-word search and review history cannot reintroduce an excluded verse',async()=>{
 const {auditWordSearchRefs,auditReviewRefs,auditFilteredTotals}=await import('./verseIpaReview.js');
 const {savedReviewRows,auditProgress}=await import('./wordAuditHistory.js');
 const a={ref:'GEN:1:1',book:'Genesis',chapter:1,verse:1,occurrence:1,text:'Seth bow table'};
 const b={ref:'GEN:1:2',book:'Genesis',chapter:1,verse:2,occurrence:1,text:'Bow table'};
 const words=[{word:'seth',count:1,refs:[a]},{word:'bow',count:2,refs:[a,b]},{word:'table',count:2,refs:[a,b]}];
 const excluded=auditExcludedUnitRefs(words,['names'],match);
 const allowed=auditScopeWithoutExcludedUnits([a,b],null,excluded);
 const categoryWords=words.filter(row=>match(row,'all',['names']));
 const scope=auditWordSearchRefs(categoryWords,['bow','table'],true,allowed);
 const reviews=auditReviewRefs(categoryWords,scope,()=>true,['bow','table']);
 assert.deepEqual([...reviews],[b.ref]);
 assert.deepEqual(auditFilteredTotals(categoryWords,reviews,()=>true),{words:2,occurrences:2,recordings:1});
 const marks={seth:{allPassed:true},bow:{allPassed:true},table:{allPassed:true}};
 const projected=auditRowsWithoutExcludedUnits(categoryWords,excluded);
 assert.equal(auditProgress(projected,marks).occurrences,2);
 assert.ok(savedReviewRows(projected,marks).every(row=>row.refs.every(v=>v.ref===b.ref)));
 assert.equal(auditProgress(words,marks).occurrences,5);
});


test('an exception allows exactly that word in one category but not another overlapping category',()=>{
 const words=[{word:'bow',count:2,refs:[{ref:'A'}]},{word:'lead',count:2,refs:[{ref:'B'}]}];
 const exceptions={contextual:new Set(['bow'])};
 const matcher=(row,include,exclude)=>match(row,include,exclude,new Set(),exceptions);
 assert.deepEqual([...auditExcludedUnitRefs(words,['contextual'],matcher)],['B']);
 assert.deepEqual([...auditExcludedUnitRefs(words,['contextual','rare'],matcher)],['A','B']);
});

test('PCE name categories reject ordinary words and preserve actual name homographs',async()=>{
  const {readFileSync}=await import('node:fs');
  const {buildWordList}=await import('./wordAudit.js');
  const {auditRowsForCategory}=await import('./auditCategoryFilters.js');
  const source=JSON.parse(readFileSync(new URL('./auditCategories.json',import.meta.url)));
  const classify=createAuditCategoryMatcher(source);
  const occurrenceMatch=(row,category,exclude=[],list=new Set(),v)=>classify(row,category,exclude,list,{},v);
  for(const word of ['are','he','his','good','first','shew','doth','ephah','mammon','names','god','lord','spirit','father','chapter','musician']){
    assert.equal(classify({word,count:10},'names'),false,word);
    assert.equal(classify({word,count:10},'candidates'),false,word);
    assert.equal(classify({word,count:10},'ordinary'),true,word);
  }
  const units=[
    {ref:'GEN:1:1',book:'Genesis',chapter:1,verse:1,text:'God created the heaven and the earth.'},
    {ref:'GEN:13:5',book:'Genesis',chapter:13,verse:5,text:'And Lot cast a lot.'},
    {ref:'GEN:13:6',book:'Genesis',chapter:13,verse:6,text:'They cast the lot.'},
    {ref:'GEN:41:45',book:'Genesis',chapter:41,verse:45,text:'The priest of On.'},
    {ref:'GEN:32:19',book:'Genesis',chapter:32,verse:19,text:'On this manner shall ye speak.'},
    {ref:'GEN:1:chapter',book:'Genesis',chapter:1,verse:0,text:'Chapter 1'},
    {ref:'2SA:13:28',book:'2 Samuel',chapter:13,verse:28,text:'Mark ye now.'},
    {ref:'ACT:12:12',book:'Acts',chapter:12,verse:12,text:'John, whose surname was Mark.'},
  ];
  const rows=buildWordList([],{},null,units);
  const row=rows.find(r=>r.word==='lot');
  const nameLot=auditRowsForCategory(rows,'candidates',occurrenceMatch).find(r=>r.word==='lot');
  const ordinaryLot=auditRowsForCategory(rows,'ordinary',occurrenceMatch).find(r=>r.word==='lot');
  assert.deepEqual(nameLot.refs.map(v=>[v.ref,v.occurrence]),[['GEN:13:5',1]]);
  assert.deepEqual(ordinaryLot.refs.map(v=>[v.ref,v.occurrence]),[['GEN:13:5',2],['GEN:13:6',1]]);
  assert.equal(row.count,3);
  const excluded=auditExcludedUnitRefs(rows,['names','candidates'],occurrenceMatch);
  assert.deepEqual([...excluded].sort(),['ACT:12:12','GEN:13:5','GEN:41:45'].sort());
});

test('category preview projection preserves canonical occurrence numbers and unit mask respects category exceptions',async()=>{
  const {readFileSync}=await import('node:fs');
  const source=JSON.parse(readFileSync(new URL('./auditCategories.json',import.meta.url)));
  const classify=createAuditCategoryMatcher(source);
  const words=[{word:'lot',count:2,refs:[{ref:'A',text:'Lot',start:0,end:3,occurrence:1},{ref:'B',text:'lot',start:0,end:3,occurrence:1}]}];
  const matcher=(row,include,exclude=[],list=new Set(),v)=>classify(row,include,exclude,list,{candidates:new Set(['lot'])},v);
  assert.deepEqual([...auditExcludedUnitRefs(words,['candidates'],matcher)],[]);
});

test('dedicated heteronym and syllable variant category includes requested words without sweeping every short word',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=JSON.parse(readFileSync(new URL('./auditCategories.json',import.meta.url)));
 const matches=createAuditCategoryMatcher(source);
 for(const term of ['liveth','cursed','blessed','accursed','learned','aged','bow','wind','wound','read','lead','livest','leadeth','readest','winged','present','saith','neither','either','increase'])assert.equal(matches(word(term),'heteronyms'),true,term);
 for(const term of ['a','the','and','mark','i','table','house','houses','prayer','prayers','hour','fire','our','power','desolate','excuse','incense','perfect','separate','subject','torment'])assert.equal(matches(word(term),'heteronyms'),false,term);
 assert.deepEqual(validExcludedCategories(['heteronyms']),['heteronyms']);
});
