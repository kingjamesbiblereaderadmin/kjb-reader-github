import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveAuditWordPosition,auditWordNeighbours} from './auditWordBrowse.js';
const rows=(...words)=>words.map(word=>({word}));
test('a start cursor includes the requested word and advances to the next eligible word if it is reviewed',()=>{
 assert.equal(resolveAuditWordPosition(rows('city','citizen','clay'),{word:'city',index:0}),0);
 assert.equal(resolveAuditWordPosition(rows('citizen','clay'),{word:'city',index:0}),0);
 assert.equal(resolveAuditWordPosition(rows('city','clay'),{word:'citizen',index:1}),1);
 assert.deepEqual(auditWordNeighbours(rows('citizen','clay'),{word:'city',index:0}),{index:0,present:false,previous:-1,next:0});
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
