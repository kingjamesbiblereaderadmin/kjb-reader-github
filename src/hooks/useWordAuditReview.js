import {useCallback,useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {migrateMarks} from '@/lib/tts/wordAudit';
import {applyReviewEvent,replayReviewEvents} from '@/lib/tts/wordAuditEvents';
import {withAccountReviewTime} from '@/lib/tts/auditReviewTime';

const LEGACY='kjb-word-audit';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
const pendingKey=id=>'kjb-word-audit-pending:'+id;
const importedKey=id=>'kjb-word-audit-imported:'+id;
const eventId=()=>{try{if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();}catch{}return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);};
const newEvent=(word,action,payload={},reviewedAt=new Date().toISOString())=>({id:eventId(),word,action,...payload,...(action==='import'?{}:{reviewedAt})});
const running=new Map();

// A durable local outbox is updated before any asynchronous request. It is
// retried on reconnect or returning to the audit, even if the user navigates
// away before the original save completes.
async function flush(id,notify){
  if(running.has(id))return running.get(id);
  const work=(async()=>{
    while(true){
      const pending=read(pendingKey(id),[]);
      if(!pending.length){notify('Saved to your account');return;}
      notify('Saving '+pending.length+' decision'+(pending.length===1?'':'s')+'…');
      const batch=pending.slice(0,25);
      await base44.entities.WordAuditReview.bulkCreate(batch.map(event=>({owner_id:id,word:event.word,review_json:JSON.stringify(event)})));
      const sent=new Set(batch.map(e=>e.id));
      if(!write(pendingKey(id),read(pendingKey(id),[]).filter(e=>!sent.has(e.id))))throw new Error('Could not update pending queue');
    }
  })().catch(()=>notify('Saved locally · account sync pending. Select Retry sync.')).finally(()=>running.delete(id));
  running.set(id,work);
  return work;
}
async function serverEvents(id){
  const events=[];
  let cursor;
  for(let page=0;page<1000;page++){
    const result=await base44.entities.WordAuditReview.filter({owner_id:id},{sort:'created_date',limit:500,...(cursor?{cursor}:{})});
    const rows=Array.isArray(result)?result:result?.items||[];
    for(const item of rows){try{const event=JSON.parse(item.review_json);if(event?.word===item.word)events.push(withAccountReviewTime(event,item.created_date));}catch{}}
    cursor=result?.next_cursor;
    if(!cursor||!rows.length)return events;
  }
  throw new Error('Review history is too large to load safely.');
}

export default function useWordAuditReview(words){
  const [marks,setMarks]=useState({});
  const [ready,setReady]=useState(false);
  const [syncStatus,setSyncStatus]=useState('Loading account review history…');
  const [retryCount,setRetryCount]=useState(0);
  const owner=useRef('');
  const alive=useRef(true);
  const notify=useCallback(message=>{if(alive.current)setSyncStatus(message);},[]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{
    if(!words.length)return;
    let live=true;
    setReady(false);
    (async()=>{
      try{
        const user=await base44.auth.me();
        if(!user?.id||user.role!=='admin')throw new Error('Admin sign-in required.');
        owner.current=user.id;
        const events=await serverEvents(user.id);
        if(!live)return;
        let pending=read(pendingKey(user.id),[]);
        if(!read(importedKey(user.id),false)){
          const legacy=migrateMarks(read(LEGACY,{}),words);
          const imports=Object.entries(legacy).map(([word,mark])=>newEvent(word,'import',{mark}));
          if(imports.length){
            pending=[...pending,...imports];
            if(!write(pendingKey(user.id),pending))throw new Error('Could not save the migration queue.');
          }
          write(importedKey(user.id),true);
        }
        const {marks:recovered}=replayReviewEvents([...events,...pending]);
        const syncedIds=new Set(events.map(x=>x.id));
        const outstanding=pending.filter(e=>!syncedIds.has(e.id));
        write(pendingKey(user.id),outstanding);
        write('kjb-word-audit-account:'+user.id,recovered);
        setMarks(recovered);setReady(true);
        notify('Review history restored · '+Object.keys(recovered).length+' marked words');
        flush(user.id,notify);
      }catch(error){
        if(!live)return;
        // If offline, leave the existing scoped copy and queued actions intact.
        if(owner.current){
          const cached=read('kjb-word-audit-account:'+owner.current,null);
          if(!cached){setReady(false);notify('Account review history is unavailable and there is no complete local copy. Select Retry sync.');return;}
          const saved=cached;
          const pending=read(pendingKey(owner.current),[]);
          setMarks(pending.reduce((m,e)=>applyReviewEvent(m,e),saved));setReady(true);
          notify('Using local account copy · sync unavailable. Select Retry sync.');
        }else notify('Could not load account review history. Select Retry sync.');
      }
    })();
    return()=>{live=false;};
  },[words,retryCount,notify]);
  useEffect(()=>{
    if(!ready||!owner.current)return;
    write('kjb-word-audit-account:'+owner.current,marks);
  },[marks,ready]);
  useEffect(()=>{
    const online=()=>{if(owner.current)flush(owner.current,notify);};
    window.addEventListener('online',online);
    return()=>window.removeEventListener('online',online);
  },[notify]);

  const recordBatch=decisions=>{
    const id=owner.current;
    if(!ready||!id||!Array.isArray(decisions))return false;
    if(!decisions.length)return true;
    const reviewedAt=new Date().toISOString();
    const events=decisions.map(({word,action,payload})=>newEvent(word,action,payload,reviewedAt));
    const pending=read(pendingKey(id),[]);
    // All approval events enter the durable outbox together. A failed write
    // must not partially approve the current verse or advance the player.
    if(!write(pendingKey(id),[...pending,...events])){
      notify('Local storage is full; decisions not saved. Free space and retry.');
      return false;
    }
    setMarks(prev=>{
      const next=events.reduce((m,event)=>applyReviewEvent(m,event,true),{...prev});
      write('kjb-word-audit-account:'+id,next);
      return next;
    });
    flush(id,notify);
    return true;
  };
  const record=(word,action,payload)=>recordBatch([{word,action,payload}]);
  const retry=()=>{if(owner.current&&ready){flush(owner.current,notify).then(()=>{setRetryCount(x=>x+1);});}else setRetryCount(x=>x+1);};
  return {marks,ready,record,recordBatch,syncStatus,retry};
}
