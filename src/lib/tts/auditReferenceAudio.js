// Convert only the retained trial bytes. No TTS request and no new recording.
export async function referenceWavForTrial(audio){
  const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Context)throw new Error('This browser cannot decode MP3 audio. Use manual alignment.');
  const bytes=Uint8Array.from(atob(audio),c=>c.charCodeAt(0));
  const context=new Context();
  try{
    const decoded=await context.decodeAudioData(bytes.buffer);
    if(!decoded.length||decoded.duration>30)throw new Error('Reference alignment supports recordings up to 30 seconds. Use manual alignment for this recording.');
    const frames=Math.floor(decoded.duration*16000);
    if(frames<1)throw new Error('Recording is empty.');
    const rendered=await (async()=>{
      const offline=new OfflineAudioContext(1,frames,16000);
      const source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start(0);
      return offline.startRendering();
    })();
    const pcm=rendered.getChannelData(0),wav=new Uint8Array(44+frames*2),view=new DataView(wav.buffer);
    const tag=(offset,value)=>{for(let i=0;i<value.length;i++)wav[offset+i]=value.charCodeAt(i);};
    tag(0,'RIFF');view.setUint32(4,wav.length-8,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);
    view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,16000,true);view.setUint32(28,32000,true);
    view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,frames*2,true);
    for(let i=0;i<frames;i++){const x=Math.min(1,Math.max(-1,pcm[i]));view.setInt16(44+i*2,Math.round(x*(x<0?32768:32767)),true);}
    let binary='';for(let i=0;i<wav.length;i+=8192)binary+=String.fromCharCode(...wav.subarray(i,i+8192));
    return btoa(binary);
  }finally{await context.close().catch(()=>{});}
}
