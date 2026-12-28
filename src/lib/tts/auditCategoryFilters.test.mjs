import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuditCategoryMatcher,validExcludedCategories,normalCategoryKey} from './auditCategoryFilters.js';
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
