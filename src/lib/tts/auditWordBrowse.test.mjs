import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveAuditWordPosition,auditWordNeighbours,auditScopedNeighbours,auditOccurrenceNeighbours,auditFilteredPosition,isAuditOutsideFilter,selectAuditNavigationAnchor,auditWordTarget,auditCounterText,auditReadingScope,auditScopedPosition} from './auditWordBrowse.js';
const rows=(...words)=>words.map(word=>({word}));
test('a start cursor includes the requested word and advances to the next eligible word if it is reviewed',()=>{
 assert.equal(resolveAuditWordPosition(rows('city','civil','clay'),{word:'city',index:0}),0);
 assert.equal(resolveAuditWordPosition(rows('civil','clay'),{word:'city',index:0}),0);
 assert.equal(resolveAuditWordPosition(rows('city','clay'),{word:'civil',index:1}),1);
 assert.deepEqual(auditWordNeighbours(rows('civil','clay'),{word:'city',index:0}),{index:0,present:false,previous:-1,next:0});
});
test('previous/next word can cross pages and a completed last word never wraps to the beginning',()=>{
 const list=rows(...Array.from({length:40},(_,i)=>'word'+String(i).padStart(2,'0')));
 assert.deepEqual(auditWordNeighbours(list,{word:'word19',index:19}),{index:19,present:true,previous:18,next:20});
 assert.deepEqual(auditWordNeighbours(list.slice(0,-1),{word:'word39',index:39}),{index:39,present:false,previous:38,next:39});
 assert.equal(resolveAuditWordPosition([],{word:'city',index:4}),0);
});
test('count ordered browsing keeps exact word identity or resumes at its previous index',()=>{
 const list=rows('the','and','city','of');
 assert.equal(resolveAuditWordPosition(list,{word:'city',index:0},false),2);
 assert.equal(resolveAuditWordPosition(rows('the','and','of'),{word:'city',index:2},false),2);
});

test('previous word includes completed words while next still skips reviewed entries',()=>{
 const scope=rows('city','civil','clay','clean'),pending=rows('clay','clean');
 const at=auditScopedNeighbours(scope,pending,'clay',w=>w.word);
 assert.equal(at.previous.word,'civil');assert.equal(at.next.word,'clean');
 const back=auditScopedNeighbours(scope,pending,'civil',w=>w.word);
 assert.equal(back.previous.word,'city');assert.equal(back.next.word,'clay');
 const end=auditScopedNeighbours(scope,[],undefined,w=>w.word);
 assert.equal(end.previous.word,'clean');assert.equal(end.next,undefined);
});
test('previous occurrence includes a reviewed repeat; previous verse jumps to the preceding reference',()=>{
 const refs=['A','A','B','C','C'].map(ref=>({ref}));
 assert.deepEqual(auditOccurrenceNeighbours(refs,[0,1,2,3,4],[4],4),{
   previousOccurrence:3,nextOccurrence:undefined,previousVerse:2,nextVerse:undefined
 });
 assert.deepEqual(auditOccurrenceNeighbours(refs,[0,1,2,3,4],[4],2),{
   previousOccurrence:1,nextOccurrence:4,previousVerse:1,nextVerse:4
 });
});

test('player counter uses filtered occurrence and verse totals, with separate positions for deliberate revisits',()=>{
 const refs=['A','A','B','C','C'].map(ref=>({ref}));
 const scope=[0,1,2,3,4],eligible=[2,4];
 assert.deepEqual(auditFilteredPosition(refs,4,scope,eligible),{outsideFilter:false,occurrence:2,occurrences:2,verse:2,verses:2,originalOccurrence:null,originalOccurrences:null});
 assert.deepEqual(auditFilteredPosition(refs,1,scope,eligible),{outsideFilter:true,occurrence:0,occurrences:2,verse:0,verses:2,originalOccurrence:2,originalOccurrences:5});
 assert.deepEqual(auditFilteredPosition(refs,4,scope,[3,4]),{outsideFilter:false,occurrence:2,occurrences:2,verse:1,verses:1,originalOccurrence:null,originalOccurrences:null});
});

test('ordinary navigation never labels a matching verse as revisiting',()=>{
 const matching=new Set(['GEN:1:20']);
 const inside={outsideFilter:false},outside={outsideFilter:true};
 assert.equal(isAuditOutsideFilter({ref:'GEN:1:20',includeReviewed:false},'GEN:1:20','and',inside,matching),false);
 assert.equal(isAuditOutsideFilter({ref:'GEN:1:20',includeReviewed:true},'GEN:1:20','and',inside,matching),false);
 assert.equal(isAuditOutsideFilter({ref:'GEN:1:19',includeReviewed:true},'GEN:1:19','and',outside,matching),true);
 assert.equal(isAuditOutsideFilter({word:'and',index:0},'GEN:1:19','and',outside,null),true);
 assert.equal(isAuditOutsideFilter({word:'and',index:0},'GEN:1:20','and',inside,null),false);
 assert.equal(isAuditOutsideFilter(null,'GEN:1:19','and',outside,matching),false);
});

test('a shared verse navigates to the exact repeated occurrence instead of resetting to the first word',()=>{
 const row={word:'and',refs:[{ref:'A'},{ref:'A'},{ref:'B'}]};
 const other={word:'god',refs:[{ref:'A'}]};
 const cards=[{row,index:0},{row:other,index:0},{row,index:1}];
 assert.equal(selectAuditNavigationAnchor(cards,{ref:'A',word:'and',index:1}),cards[2]);
 assert.equal(selectAuditNavigationAnchor(cards,{ref:'A',word:'god',index:0}),cards[1]);
 assert.equal(selectAuditNavigationAnchor(cards,{ref:'B',word:'and',index:2}),cards[0]);
 const n=auditOccurrenceNeighbours(row.refs,[0,1,2],[1,2],1);
 assert.equal(n.previousOccurrence,0);assert.equal(n.nextOccurrence,2);
 assert.equal(n.previousVerse,undefined);assert.equal(n.nextVerse,2);
});
test('word navigation prefers a matching occurrence in the same verse and preserves the review filter',()=>{
 const refs=['A','A','B','C'].map(ref=>({ref}));
 assert.equal(auditWordTarget(refs,[0,1,2,3],[1,3],'A'),1);
 assert.equal(auditWordTarget(refs,[0,1,2,3],[1,3],'B'),1);
 assert.equal(auditWordTarget(refs,[0,1,2,3],[1,3],'B',true),2);
 assert.equal(auditWordTarget(refs,[0,1,2,3],[1,3],'A',true,1),1);
 assert.equal(auditWordTarget(refs,[0,1,2,3],[],'A'),undefined);
});

test('back and forward never replace filtered denominators with unfiltered ones',()=>{
 const refs=['A','A','B','C'].map(ref=>({ref})),scope=[0,1,2,3],eligible=[1,3];
 const inside=auditFilteredPosition(refs,1,scope,eligible),reviewed=auditFilteredPosition(refs,0,scope,eligible);
 assert.equal(auditCounterText(inside.occurrence,inside.occurrences),'1/2');
 assert.equal(auditCounterText(reviewed.occurrence,reviewed.occurrences),'—/2');
 assert.equal(auditCounterText(reviewed.verse,reviewed.verses),'1/2');
 assert.equal(auditCounterText(0,0),'—/0');
});
test('word browsing restores the last visited eligible occurrence in both directions instead of jumping across all occurrences',()=>{
 const refs=['A','B','C','C'].map(ref=>({ref})),scope=[0,1,2,3],pending=[1,2,3];
 assert.equal(auditWordTarget(refs,scope,pending,'A',false,3),3);
 assert.equal(auditWordTarget(refs,scope,pending,'A',true,3),3);
 assert.equal(auditWordTarget(refs,scope,pending,'A',false,0),1);
 assert.equal(auditWordTarget(refs,scope,pending,'A',true,0),0);
 assert.equal(auditWordTarget(refs,scope,pending,null,true),1);
});
test('selecting a single-word result does not convert the search into a different review filter',()=>{
 assert.deepEqual(auditReadingScope({termCount:1,hasReference:false,sort:'auto',pickedRef:''}),auditReadingScope({termCount:1,hasReference:false,sort:'auto',pickedRef:'GEN:1:1'}));
 assert.equal(auditReadingScope({termCount:1,hasReference:false,sort:'auto'}).readingOrder,false);
 assert.equal(auditReadingScope({termCount:1,hasReference:true,sort:'auto'}).readingOrder,true);
 assert.equal(auditReadingScope({termCount:2,hasReference:false,sort:'auto'}).readingOrder,true);
});


test('stable scope positions do not reset to one as each earlier occurrence is approved',()=>{
 const refs=['A','A','B','C'].map(ref=>({ref})),scope=[0,1,2,3];
 assert.deepEqual(auditScopedPosition(refs,2,scope),{occurrence:3,occurrences:4,verse:2,verses:3});
 assert.equal(auditCounterText(auditScopedPosition(refs,3,scope).occurrence,scope.length),'4/4');
 const n=auditOccurrenceNeighbours(refs,scope,[3],2);
 assert.equal(n.previousOccurrence,1);
 assert.equal(n.nextOccurrence,3);
});
