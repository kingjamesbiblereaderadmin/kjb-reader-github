import {useCallback,useEffect,useRef,useState} from 'react';
import {loadWordAudio,cutWord,wordClipWav} from '@/lib/tts/auditWordAudioClip';

// Replay only a measured slice of the exact saved take. Keep a single clip
// per audit session; repeated clicks reuse the WAV rather than synthesising
// or downloading the recording again.
export default function useSavedWordReplay(pauseVerse){
  const audioRef=useRef(null),current=useRef(null);
  const [state,setState]=useState(null);
  const release=useCallback(()=>{
    const old=current.current;
    current.current=null;
    old?.controller?.abort();
    audioRef.current?.pause();
    if(old?.url)URL.revokeObjectURL(old.url);
  },[]);
  const stop=useCallback(()=>{release();setState(null);},[release]);
  useEffect(()=>release,[release]);
  const replay=async(unit,key)=>{
    pauseVerse?.();
    if(current.current?.key===key&&current.current.url&&audioRef.current){
      audioRef.current.currentTime=0;
      try{await audioRef.current.play();}catch{/* Manual play remains available. */}
      return;
    }
    release();
    const controller=new AbortController(),job={key,controller};
    current.current=job;setState({key,loading:true});
    try{
      const take=await loadWordAudio(unit,controller.signal);
      if(current.current!==job||controller.signal.aborted)return;
      const clip=wordClipWav(cutWord(take,take.range.start,take.range.end),take.rate);
      const url=URL.createObjectURL(clip);
      job.url=url;
      setState({key,url});
    }catch(error){
      if(current.current===job&&!controller.signal.aborted)setState({key,error:error.message||'The saved word could not be replayed.'});
    }
  };
  return {state,audioRef,replay,stop};
}
