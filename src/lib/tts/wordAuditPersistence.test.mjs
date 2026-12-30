import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWordList,verseMark,unitReviewProgress,planUnitApproval,isPendingOccurrence} from './wordAudit.js';
import {replayReviewEvents} from './wordAuditEvents.js';
import {createReviewUpgrader,POSSESSIVE_SPLIT_AT} from './wordAuditLegacy.js';
import {createReviewStore,pendingKey,accountKey} from './wordAuditSync.js';
import {collectAuditUnits,createAuditReviewMatcher} from './verseIpaReview.js';

const books=[{abbr:'EXO',apiName:'Exodus',shortName:'Exodus',chapters:1}];
const words=buildWordList(books,{Exodus:{1:[
  {verse:1,text:'Aaron’s rod; and Aaron said, Love, love.'},
  {verse:2,text:'Aaron’s sons.'}
]}});
const units=collectAuditUnits(words,books),unit=units[0];
const at=(ref,occurrence)=>({ref,book:'Exodus',chapter:1,verse:Number(ref.split(':')[2]),occurrence});
const one=(word,occurrence,result,ipa='')=>({word,action:'occurrence',payload:{verse:at('EXO:1:1',occurrence),result,ipa}});
const result=(marks,word,ref='EXO:1:1',n=1)=>verseMark(marks[word],ref,n)?.result;

function browser({quota=Infinity}={}){
  const data=new Map();
  return {data,
    getItem:k=>data.get(k)??null,
    removeItem:k=>data.delete(k),
    setItem(k,v){
      const used=[...data].reduce((n,[key,value])=>n+(key===k?0:value.length),0);
      if(used+v.length>quota)throw new Error('QuotaExceededError');
      data.set(k,v);
    }};
}
// The account: append-only rows served in small pages, as the backend does.
function account(){
  const api={rows:[],online:true,onPage:null,clock:Date.parse('2026-12-29T00:00:00Z'),
    async bulkCreate(items){
      if(!api.online)throw new Error('offline');
      const saved=items.map(item=>({...item,created_date:new Date(api.clock++).toISOString()}));
      api.rows.push(...saved);
      return saved;
    },
    async filter(query,{cursor}={}){
      if(!api.online)throw new Error('offline');
      const from=cursor||0,items=api.rows.filter(r=>r.owner_id===query.owner_id).slice(from,from+2);
      await api.onPage?.(from);
      return {items,next_cursor:items.length===2?from+2:null};
    }};
  return api;
}
const session=(storage,entity)=>createReviewStore({storage,entity,delay:async()=>{}});

test('every kind of decision survives closing the browser and a new device',async()=>{
  const server=account(),storage=browser(),first=session(storage,server);
  await first.load('u',words);
  first.record('u',[
    one('love',1,'fix','ˈlʌv'),
    one('love',2,'fix','direct:luv'),
    one("aaron's",1,'fix','original:'),
    one('aaron',1,'pass'),
    {word:'rod',action:'versePass',payload:{verse:at('EXO:1:1')}},
    {word:'sons',action:'all',payload:{}}
  ]);
  await first.flush('u');
  assert.equal(server.rows.length,6);
  assert.equal(first.pending('u').length,0);
  for(const reopened of [session(storage,server),session(browser(),server)]){
    const marks=await reopened.load('u',words);
    assert.deepEqual([1,2].map(n=>verseMark(marks.love,'EXO:1:1',n).ipa),['ˈlʌv','direct:luv']);
    assert.equal(verseMark(marks["aaron's"],'EXO:1:1').ipa,'original:');
    assert.equal(result(marks,'aaron'),'pass');
    assert.equal(result(marks,'rod'),'pass');
    assert.equal(result(marks,'sons','EXO:1:2'),'pass');
    assert.deepEqual([unitReviewProgress(unit,marks).remaining],[2]);
  }
});

test('mixed approvals in one verse stay per occurrence, then approve-all keeps the fix',async()=>{
  const server=account(),store=session(browser(),server);
  await store.load('u',words);
  store.record('u',[one('love',2,'fix','direct:luv')]);
  await store.flush('u');
  let marks=await store.load('u',words);
  assert.equal(result(marks,'love','EXO:1:1',1),undefined);
  const love=words.find(w=>w.word==='love');
  assert.deepEqual(love.refs.map((_,i)=>isPendingOccurrence(marks,love,i)),[true,false]);
  const match=createAuditReviewMatcher(marks,new Map(),'unmarked',true);
  assert.deepEqual(love.refs.map(v=>match(love,v)),[true,false]);
  store.record('u',planUnitApproval(words,unit,marks).events);
  await store.flush('u');
  marks=await session(browser(),server).load('u',words);
  assert.equal(unitReviewProgress(unit,marks).remaining,0);
  assert.equal(result(marks,'love','EXO:1:1',2),'fix');
});

test('a save that fails is kept and sent by the next session',async()=>{
  const server=account(),storage=browser(),messages=[];
  const first=session(storage,server);
  await first.load('u',words);
  server.online=false;
  first.record('u',[one('rod',1,'pass')]);
  await first.flush('u',m=>messages.push(m));
  assert.match(messages.at(-1),/sync pending/);
  assert.equal(result(first.localCopy('u',words),'rod'),'pass');
  server.online=true;
  const next=session(storage,server);
  assert.equal(result(await next.load('u',words),'rod'),'pass');
  await next.flush('u');
  assert.equal(server.rows.length,1);
  assert.equal(next.pending('u').length,0);
});

test('a save finishing while the history downloads is not lost from view',async()=>{
  const server=account(),storage=browser();
  const queued={id:'q',word:'rod',action:'occurrence',verse:at('EXO:1:1',1),result:'pass',tokens:2,reviewedAt:'2026-12-29T01:00:00Z'};
  storage.setItem(pendingKey('u'),JSON.stringify([queued]));
  // Another save drains the queue after the server has already answered.
  server.onPage=()=>storage.setItem(pendingKey('u'),'[]');
  assert.equal(result(await session(storage,server).load('u',words),'rod'),'pass');
});

test('a decision recorded and sent during a reload is not lost from view',async()=>{
  const server=account(),store=session(browser(),server);
  await store.load('u',words);
  server.onPage=async()=>{server.onPage=null;store.record('u',[one('rod',1,'pass')]);await store.flush('u');};
  assert.equal(result(await store.load('u',words),'rod'),'pass');
});

test('a decision recorded as the last save settles is still sent',async()=>{
  const server=account(),store=session(browser(),server);
  await store.load('u',words);
  store.record('u',[one('rod',1,'pass')]);
  const work=store.flush('u',message=>{
    if(message==='Saved to your account'&&server.rows.length===1)store.record('u',[one('said',1,'pass')]);
  });
  await work;
  assert.equal(server.rows.length,2);
  assert.equal(store.pending('u').length,0);
});

test('a decision synced late does not override a newer one',()=>{
  const event=(id,value,reviewedAt)=>({id,word:'rod',action:'occurrence',verse:at('EXO:1:1',1),result:value,tokens:2,reviewedAt});
  const {marks}=replayReviewEvents([event('new','fix','2026-12-29T02:00:00Z'),event('late','pass','2026-12-29T01:00:00Z')]);
  assert.equal(result(marks,'rod'),'fix');
});

test('a full browser drops the rebuildable copy before refusing a decision',async()=>{
  const server=account(),storage=browser({quota:700}),store=session(storage,server);
  await store.load('u',words);
  server.online=false;
  storage.setItem(accountKey('u'),'x'.repeat(600));
  assert.ok(store.record('u',[one('rod',1,'pass')]));
  assert.equal(storage.getItem(accountKey('u')),null);
  assert.equal(store.localCopy('u',words),null,'no copy means unready, not an empty history');
  assert.equal(store.record('u',Array(20).fill(one('said',1,'pass'))),null);
  assert.equal(store.pending('u').length,1,'a refused batch is not partly queued');
});

test('a briefly busy backend is retried',async()=>{
  const server=account(),filter=server.filter;
  let failures=2;
  server.filter=async(...args)=>{if(failures-->0)throw new Error('429');return filter(...args);};
  assert.deepEqual(await session(browser(),server).load('u',words),{});
});

const old=new Date(POSSESSIVE_SPLIT_AT-1000).toISOString();
const current=new Date(POSSESSIVE_SPLIT_AT+1000).toISOString();
const saved=(action,extra,reviewedAt=old)=>({id:action+reviewedAt,word:'aaron',action,reviewedAt,...extra});
const replay=(...events)=>replayReviewEvents(events,createReviewUpgrader(words)).marks;

test('approvals saved before possessives became separate words are restored',()=>{
  const passed=replay(saved('versePass',{verse:at('EXO:1:1')}));
  assert.equal(result(passed,"aaron's"),'pass');
  assert.equal(result(passed,'aaron'),'pass');
  assert.equal(result(passed,"aaron's",'EXO:1:2'),undefined,'other verses are untouched');
  // "Aaron's" was occurrence 1 of the root and "Aaron" occurrence 2.
  const first=replay(saved('occurrence',{verse:at('EXO:1:1',1),result:'fix',ipa:'direct:Airon'}));
  assert.equal(verseMark(first["aaron's"],'EXO:1:1').ipa,'direct:Airon');
  assert.equal(result(first,'aaron'),undefined);
  const second=replay(saved('occurrence',{verse:at('EXO:1:1',2),result:'pass'}));
  assert.equal(result(second,'aaron'),'pass');
  assert.equal(result(second,"aaron's"),undefined);
  assert.equal(result(replay(saved('all',{})),"aaron's",'EXO:1:2'),'pass');
  const imported=replay({id:'i',word:'aaron',action:'import',mark:{allPassed:false,verses:{'EXO:1:2':{result:'pass'}}}});
  assert.equal(result(imported,"aaron's",'EXO:1:2'),'pass');
});

test('current decisions are never widened to another word',()=>{
  for(const event of [saved('versePass',{verse:at('EXO:1:1')},current),saved('versePass',{verse:at('EXO:1:1'),tokens:2})]){
    const marks=replay(event);
    assert.equal(result(marks,'aaron'),'pass');
    assert.equal(result(marks,"aaron's"),undefined);
  }
  // A tab still on the old rule names a word which is not printed in that verse.
  assert.equal(result(replay(saved('versePass',{verse:at('EXO:1:2')},current)),"aaron's",'EXO:1:2'),'pass');
});
