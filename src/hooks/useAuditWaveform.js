import {useEffect,useState} from 'react';
import {waveformPeaks} from '@/lib/tts/auditWaveform';
export default function useAuditWaveform(encoded){
  const [state,setState]=useState({peaks:[],duration:0,loading:true,error:''});
  useEffect(()=>{
    let live=true,context;
    setState({peaks:[],duration:0,loading:true,error:''});
    (async()=>{
      try{
        const AudioContext=window.AudioContext||window.webkitAudioContext;
        if(!AudioContext||!encoded)throw new Error('Audio decoding is unavailable.');
        context=new AudioContext();
        const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
        const decoded=await context.decodeAudioData(bytes.buffer);
        const peaks=waveformPeaks(decoded);
        if(live)setState({peaks,duration:decoded.duration,loading:false,error:''});
      }catch(e){if(live)setState({peaks:[],duration:0,loading:false,error:'Waveform could not be decoded on this device. Audio playback and numeric editing are still available.'});}
      finally{if(context&&context.state!=='closed')await context.close().catch(()=>{});}
    })();
    return ()=>{live=false;if(context&&context.state!=='closed')context.close().catch(()=>{});};
  },[encoded]);
  return state;
}
