import {migrateMarks} from './wordAudit.js';
import {applyReviewEvent,replayReviewEventsAsync} from './wordAuditEvents.js';
import {withAccountReviewTime} from './auditReviewTime.js';
import {createReviewUpgrader,WORD_IDENTITY_VERSION} from './wordAuditLegacy.js';

const LEGACY='kjb-word-audit';
export const pendingKey=id=>'kjb-word-audit-pending:'+id;
export const accountKey=id=>'kjb-word-audit-account:'+id;
export const importedKey=id=>'kjb-word-audit-imported:'+id;

const eventId=()=>{try{if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();}catch{}return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);};
export const newReviewEvent=(word,action,payload={},reviewedAt=new Date().toISOString())=>
  ({id:eventId(),word,action,...payload,tokens:WORD_IDENTITY_VERSION,...(action==='import'?{}:{reviewedAt})});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// The browser side of review persistence. `storage` and `entity` are passed in
// so reloads and new sessions can be tested without a browser.
export function createReviewStore({storage,entity,rpEvents=async()=>[],delay=wait}) {
  const running=new Map();
  const loading=new Map();
  const history=new Map();
  // Everything decided while this page is open, so a reload of the history
  // cannot miss a decision which was saved while pages were downloading.
  const session=new Map();
  const read=(key,fallback)=>{try{return JSON.parse(storage.getItem(key))??fallback;}catch{return fallback;}};
  const write=(key,value)=>{try{storage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
  const drop=key=>{try{storage.removeItem(key);}catch{}};
  const pending=id=>read(pendingKey(id),[]);
  // The account copy can be rebuilt from the server, so it gives way to the
  // unsent queue when storage is full. A stale copy is worse than none.
  const cache=(id,marks)=>{if(!write(accountKey(id),marks))drop(accountKey(id));};
  const queue=(id,events)=>{
    if(write(pendingKey(id),events))return true;
    drop(accountKey(id));
    return write(pendingKey(id),events);
  };

  async function send(id,notify) {
    while(true){
      const waiting=pending(id);
      if(!waiting.length){notify('Saved to your account');return;}
      notify('Saving '+waiting.length+' decision'+(waiting.length===1?'':'s')+'…');
      const batch=waiting.slice(0,25);
      const saved=await entity.bulkCreate(batch.map(event=>({owner_id:id,word:event.word,review_json:JSON.stringify(event)})));
      if(Array.isArray(saved)&&saved.length<batch.length)throw new Error('The account did not confirm every decision.');
      const sent=new Set(batch.map(e=>e.id));
      if(!queue(id,pending(id).filter(e=>!sent.has(e.id))))throw new Error('Could not update pending queue');
    }
  }
  // A durable local outbox is updated before any request. It is retried on
  // reconnect or returning to the audit, even if the user navigated away.
  function flush(id,notify=(/** @type {string} */ _message)=>{}) {
    if(running.has(id))return running.get(id);
    const work=send(id,notify).then(
      ()=>{
        running.delete(id);
        // A decision recorded while the last request was settling.
        if(pending(id).length)return flush(id,notify);
      },
      ()=>{running.delete(id);notify('Saved locally · account sync pending. Select Retry sync.');});
    running.set(id,work);
    return work;
  }

  async function page(query,options) {
    for(let attempt=0;;attempt++){
      try{return await entity.filter(query,options);}
      catch(error){
        const message=String(error?.message||error);
        const limited=error?.status===429||error?.response?.status===429||/rate limit|retry after|429/i.test(message);
        if(attempt>=(limited?8:3))throw error;
        const seconds=Number(message.match(/retry after\s+(\d+(?:\.\d+)?)\s*s/i)?.[1]||0);
        await delay(limited?Math.max(5000,seconds*1000+1000,Math.min(60000,2000*2**attempt)):1000*2**attempt);
      }
    }
  }
  async function serverEvents(id,notify) {
    const checkpoint=history.get(id)||{events:[],cursor:undefined,n:0,done:false};
    history.set(id,checkpoint);
    const events=checkpoint.events;
    if(checkpoint.done)return events;
    let cursor=checkpoint.cursor;
    for(let n=checkpoint.n;n<1000;n++){
      notify('Downloading saved review decisions · page '+(n+1)+' · '+events.length+' events loaded');
      const result=await page({owner_id:id},{sort:'created_date',limit:500,...(cursor?{cursor}:{})});
      const rows=Array.isArray(result)?result:result?.items||[];
      for(const item of rows){try{const event=JSON.parse(item.review_json);if(event?.word===item.word)events.push(withAccountReviewTime(event,item.created_date));}catch{}}
      cursor=result?.next_cursor;
      checkpoint.cursor=cursor;checkpoint.n=n+1;
      if(!cursor||!rows.length){checkpoint.done=true;return events;}
      await delay(350);
    }
    throw new Error('Review history is too large to load safely.');
  }

  async function loadInternal(id,words,notify) {
    // Read the queue before the server too: an earlier save may finish while
    // the history is downloading, leaving its events in neither later copy.
    const before=pending(id);
    const accountEvents=await serverEvents(id,notify);
    notify('Downloading RP recording history · '+accountEvents.length+' account events loaded');
    const events=[...accountEvents,...await rpEvents()];
    let waiting=pending(id);
    if(!read(importedKey(id),false)){
      const legacy=migrateMarks(read(LEGACY,{}),words);
      const imports=Object.entries(legacy).map(([word,mark])=>({...newReviewEvent(word,'import',{mark}),tokens:undefined}));
      if(imports.length){
        waiting=[...waiting,...imports];
        if(!queue(id,waiting))throw new Error('Could not save the migration queue.');
      }
      write(importedKey(id),true);
    }
    const {marks}=await replayReviewEventsAsync([...events,...before,...waiting,...(session.get(id)||[])],createReviewUpgrader(words),(i,total)=>notify('Applying review decisions · '+i+' / '+total));
    const synced=new Set(events.map(x=>x.id));
    queue(id,pending(id).filter(e=>!synced.has(e.id)));
    cache(id,marks);
    history.delete(id);
    return marks;
  }
  function load(id,words,notify=()=>{}){
    if(loading.has(id))return loading.get(id);
    const work=loadInternal(id,words,notify).finally(()=>loading.delete(id));
    loading.set(id,work);
    return work;
  }
  // The last account copy plus anything still queued, or null if there is none.
  function localCopy(id,words) {
    const saved=read(accountKey(id),null);
    if(!saved)return null;
    const upgrade=createReviewUpgrader(words);
    return pending(id).flatMap(upgrade).reduce((marks,event)=>applyReviewEvent(marks,event),saved);
  }
  // All approval events enter the queue together, so a failed write cannot
  // partially approve a verse.
  function record(id,decisions) {
    const reviewedAt=new Date().toISOString();
    const events=decisions.map(({word,action,payload})=>newReviewEvent(word,action,payload,reviewedAt));
    if(!queue(id,[...pending(id),...events]))return null;
    session.set(id,[...(session.get(id)||[]),...events]);
    return events;
  }
  return {load,localCopy,record,flush,cache,pending};
}
