import {ipaDeadline} from './ipaDeadline.js';

const MAX_BYTES=1500000;
const validBytes=bytes=>{
  if(!bytes?.byteLength||bytes.byteLength>MAX_BYTES)throw new Error('Recording is empty or exceeds analysis size limit.');
  return bytes;
};
export async function downloadAuditAudio(recording,{signal,notify=()=>{},fetcher=fetch,serverDownload}={}){
  const saved=recording.url.startsWith('https://');
  const github=saved&&new URL(recording.url).hostname==='github.com';
  let directError;
  // GitHub release assets can play in an audio element but do not grant CORS
  // to a script reading MP3 bytes. Use the verified admin endpoint directly.
  if(!github||!serverDownload){
    try{
      const bytes=await ipaDeadline('Saved audio download',12000,signal,async s=>{
        const response=await fetcher(recording.url,{signal:s});
        if(!response.ok){
          const error=new Error('Saved MP3 storage returned HTTP '+response.status+(response.status===429?' (rate limited; retry later).':'.'));
          error.status=response.status;
          throw error;
        }
        if(Number(response.headers.get('content-length'))>MAX_BYTES)throw new Error('Recording exceeds analysis size limit.');
        return response.arrayBuffer();
      });
      return validBytes(bytes);
    }catch(error){
      directError=error;
      if(!saved||!serverDownload||signal?.aborted||error.status===429)throw error;
    }
  }
  notify('Retrieving saved MP3 through the audit server…');
  try{
    const data=await ipaDeadline('Saved recording server download',28000,signal,()=>serverDownload(recording));
    if(data.url!==recording.url||typeof data.audioBase64!=='string')throw new Error('The recording has changed. Reload the verse and retry.');
    if(data.audioBase64.length>Math.ceil(MAX_BYTES/3)*4)throw new Error('Recording exceeds analysis size limit.');
    const binary=atob(data.audioBase64);
    return validBytes(Uint8Array.from(binary,c=>c.charCodeAt(0)).buffer);
  }catch(error){
    if(signal?.aborted)throw error;
    const message=error.response?.data?.error||error.message||'Server download failed.';
    throw new Error('Saved MP3 unavailable: '+message+(directError?.status?' (browser HTTP '+directError.status+').':''));
  }
}
