import {useCallback,useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {applyReviewEvent} from '@/lib/tts/wordAuditEvents';
import {createReviewStore} from '@/lib/tts/wordAuditSync';

// One store per page, so a save still running from a closed audit is shared.
let shared;
// The reviewed targets for each take come from the batch function: the plan
// behind it is backend-only data and is not served to the browser.
async function rpTargets(){
  const {data}=await base44.functions.invoke('runGroupedRpBatch',{targets:true});
  return new Map(Object.entries(data?.targets||{}).map(([ref,targets])=>[ref,{targets}]));
}
async function rpEvents(){
  const byRef=await rpTargets();
  const events=[];
  let cursor;
  do{
    const page=await base44.entities.GroupedRpBatchResult.filter({key:'grouped-rp-20270101-v1',status:'published'},{sort:'created_date',limit:500,...(cursor?{cursor}:{})});
    const rows=Array.isArray(page)?page:page.items||[];
    for(const row of rows){
      for(const target of byRef.get(row.ref)?.targets||[]){
        if(target.keep)continue;
        events.push({id:'rp:'+row.id+':'+row.recording_hash+':'+target.word+':'+target.occurrence,word:target.word.toLowerCase(),action:'rpPublished',tokens:2,reviewedAt:row.updated_date||row.created_date,verse:{ref:row.ref,occurrence:target.occurrence},ipa:target.ipa});
      }
    }
    cursor=page.next_cursor;
  }while(cursor);
  return events;
}
const reviewStore=()=>shared||=createReviewStore({storage:window.localStorage,entity:base44.entities.WordAuditReview,rpEvents});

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
    (async()=>{
      const store=reviewStore();
      try{
        const user=await base44.auth.me();
        if(!user?.id||user.role!=='admin')throw new Error('Admin sign-in required.');
        owner.current=user.id;
        const recovered=await store.load(user.id,words);
        if(!live)return;
        setMarks(recovered);setReady(true);
        notify('Review history restored · '+Object.keys(recovered).length+' marked words');
        store.flush(user.id,notify);
      }catch{
        if(!live)return;
        // If offline, leave the existing scoped copy and queued actions intact.
        // Without a copy stay unready: an empty history would show every
        // completed review as Not reviewed.
        const saved=owner.current?store.localCopy(owner.current,words):null;
        if(saved){
          setMarks(saved);setReady(true);
          notify('Using local account copy · sync unavailable. Select Retry sync.');
        }else notify('Could not load account review history. Select Retry sync.');
      }
    })();
    return()=>{live=false;};
  },[words,retryCount,notify]);
  useEffect(()=>{
    if(ready&&owner.current)reviewStore().cache(owner.current,marks);
  },[marks,ready]);
  useEffect(()=>{
    const resume=()=>{if(owner.current&&document.visibilityState!=='hidden')reviewStore().flush(owner.current,notify);};
    window.addEventListener('online',resume);
    document.addEventListener('visibilitychange',resume);
    return()=>{window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};
  },[notify]);

  const recordBatch=decisions=>{
    const id=owner.current;
    if(!ready||!id||!Array.isArray(decisions))return false;
    if(!decisions.length)return true;
    const events=reviewStore().record(id,decisions);
    if(!events){
      notify('Local storage is full; decisions not saved. Free space and retry.');
      return false;
    }
    setMarks(prev=>events.reduce((m,event)=>applyReviewEvent(m,event,true),{...prev}));
    reviewStore().flush(id,notify);
    return true;
  };
  const record=(word,action,payload)=>recordBatch([{word,action,payload}]);
  const retry=()=>{if(owner.current&&ready){reviewStore().flush(owner.current,notify).then(()=>{setRetryCount(x=>x+1);});}else setRetryCount(x=>x+1);};
  return {marks,ready,record,recordBatch,syncStatus,retry};
}