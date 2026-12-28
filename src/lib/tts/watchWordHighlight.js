import {speakingWordAt} from './wordClock.js';

// Only the active word is painted, directly from the actual media clock.
// Repaint immediately on seeks, playback/resume and rate changes; do not
// run an animation loop while the sound is paused or has ended.
export default function watchWordHighlight(audio,clock,paint,{requestFrame=requestAnimationFrame,cancelFrame=cancelAnimationFrame}={}){
  let frame=0, previous=null, disposed=false;
  const update=()=>{
    if(disposed)return;
    const index=audio.ended||audio.readyState===0?-1:speakingWordAt(clock,audio.currentTime,audio.playbackRate,audio.paused?0:0.08);
    if(index!==previous){previous=index;paint(index);}
  };
  const stop=()=>{if(frame)cancelFrame(frame);frame=0;};
  const tick=()=>{
    frame=0;
    update();
    if(!disposed&&!audio.paused&&!audio.ended)frame=requestFrame(tick);
  };
  const sync=()=>{
    stop();
    update();
    if(!audio.paused&&!audio.ended)frame=requestFrame(tick);
  };
  const events=['playing','play','pause','seeked','seeking','ratechange','loadedmetadata','ended','emptied','waiting','timeupdate'];
  for(const event of events)audio.addEventListener(event,sync);
  sync();
  return ()=>{
    disposed=true;
    stop();
    for(const event of events)audio.removeEventListener(event,sync);
    paint(-1);
  };
}
