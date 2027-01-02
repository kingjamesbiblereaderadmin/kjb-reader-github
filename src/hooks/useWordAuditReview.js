import {useCallback,useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {applyReviewEvent} from '@/lib/tts/wordAuditEvents';
import {createReviewStore} from '@/lib/tts/wordAuditSync';

// One store per page, so a save still running from a closed audit is shared.
let shared;
// The reviewed targets for each take come from the batch function: the plan
// behind it is backend-only data and is not served to the browser.
async function rpTargets(refs){
  const {data}=await base44.functions.invoke('getWordAuditRpTargets',{refs});
  return new Map(Object.entries(data?.targets||{}).map(([ref,targets])=>[ref,{targets}]));
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function bounded(fn){let timer;try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Review history request timed out')),90000);})]);}finally{clearTimeout(timer);}}
async function retryRead(fn){for(let i=0;;i++){try{return await bounded(fn);}catch(e){if(i>=7||!/429|rate limit|retry after/i.test(String(e?.message||e)))throw e;await pause(Math.max(5000,1000*(1+Number(String(e.message).match(/retry after\s+(\d+)/i)?.[1]||0)),Math.min(60000,2000*2**i)));}}}
async function rpEvents(){
  const events=[];
  let cursor;
  do{
    const page=await retryRead(()=>base44.entities.GroupedRpBatchResult.filter({key:'grouped-rp-20270101-v1',status:'published'},{sort:'created_date',limit:500,...(cursor?{cursor}:{})}));
    const rows=Array.isArray(page)?page:page.items||[];
    const byRef=await retryRead(()=>rpTargets(rows.map(row=>row.ref)));
    for(const row of rows){
      for(const target of byRef.get(row.ref)?.targets||[]){
        if(target.keep)continue;
        events.push({id:'rp:'+row.id+':'+row.recording_hash+':'+target.word+':'+target.occurrence,word:target.word.toLowerCase(),action:'rpPublished',tokens:2,reviewedAt:row.updated_date||row.created_date,verse:{ref:row.ref,occurrence:target.occurrence},ipa:target.ipa});
      }
    }
    const next=page.next_cursor;
    if(next&&next===cursor)throw new Error('RP history pagination repeated its cursor');
    cursor=next;
    if(cursor)await pause(500);
  }while(cursor);
  return events;
}
const reviewStore=()=>shared||=createReviewStore({storage:window.localStorage,entity:base44.entities.WordAuditReview,rpEvents});

export default function useWordAuditReview(words){
  const [marks,setMarks]=useState({});
  const [ready,setReady]=useState(false);
  const [syncStatus,setSyncStatus]=useState('Loading account review history…');
  const [retryCount,setRetryCount]=useState(0);
  const refreshing=useRef(false);
  const owner=useRef('');
  const saveNotify=useCallback(message=>{if(alive.current&&!refreshing.current)setSyncStatus(message);},[]);
  const alive=useRef(true);
  const notify=useCallback(message=>{if(alive.current)setSyncStatus(message);},[]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{
    if(!words.length)return;
    let live=true;
    refreshing.current=true;
    (async()=>{
      const store=reviewStore();
      try{
        const user=await bounded(()=>base44.auth.me());
        if(!user?.id||user.role!=='admin')throw new Error('Admin sign-in required.');
        owner.current=user.id;
        refreshing.current=true;
        const cached=store.localCopy(user.id,words);
        if(live&&cached){setMarks(cached);setReady(true);notify('Showing saved account copy · refreshing review history…');}
        else notify('Downloading account and RP review history…');
        const recovered=await store.load(user.id,words,notify);
        if(!live)return;
        refreshing.current=false;
        setMarks(recovered);setReady(true);
        notify('Review history restored · '+Object.keys(recovered).length+' marked words');
        store.flush(user.id,saveNotify);
      }catch(error){
        if(!live)return;
        refreshing.current=false;
        // If offline, leave the existing scoped copy and queued actions intact.
        // Without a copy stay unready: an empty history would show every
        // completed review as Not reviewed.
        const saved=owner.current?store.localCopy(owner.current,words):null;
        if(saved){
          refreshing.current=true;
          setMarks(saved);setReady(true);
          notify('Read-only saved account copy · '+String(error?.message||error).slice(0,160)+'. Select Retry sync.');
        }else notify('Could not load account review history: '+String(error?.message||error).slice(0,180)+'. Select Retry sync.');
      }
    })();
    return()=>{live=false;};
  },[words,retryCount,notify,saveNotify]);
  useEffect(()=>{
    if(ready&&owner.current)reviewStore().cache(owner.current,marks);
  },[marks,ready]);
  useEffect(()=>{
    const resume=()=>{if(owner.current&&document.visibilityState!=='hidden')reviewStore().flush(owner.current,saveNotify);};
    window.addEventListener('online',resume);
    document.addEventListener('visibilitychange',resume);
    return()=>{window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};
  },[saveNotify]);

  const recordBatch=decisions=>{
    const id=owner.current;
    if(refreshing.current){notify('Review history is refreshing; wait before saving decisions.');return false;}
    if(!ready||!id||!Array.isArray(decisions))return false;
    if(!decisions.length)return true;
    const events=reviewStore().record(id,decisions);
    if(!events){
      notify('Local storage is full; decisions not saved. Free space and retry.');
      return false;
    }
    setMarks(prev=>events.reduce((m,event)=>applyReviewEvent(m,event,true),{...prev}));
    reviewStore().flush(id,saveNotify);
    return true;
  };
  const record=(word,action,payload)=>recordBatch([{word,action,payload}]);
  const retry=()=>{if(owner.current&&ready){reviewStore().flush(owner.current,saveNotify).then(()=>{setRetryCount(x=>x+1);});}else setRetryCount(x=>x+1);};
  return {marks,ready,record,recordBatch,syncStatus,retry};
}