// Read only the exact public narration take selected from TtsClip. Restrict
// both the original storage URL and every redirect (no general-purpose proxy).
const MAX_BYTES=1500000;
const trusted=(url,redirect=false)=>{
  if(url.protocol!=='https:'||url.username||url.password||url.port)return false;
  if(url.hostname==='github.com')return /^\/kingjamesbiblereaderadmin\/kjb-reader-github\/releases\/download\//i.test(url.pathname);
  if(url.hostname==='base44.app')return /^\/api\/apps\/[a-z0-9]+\/files\/mp\/public\//i.test(url.pathname);
  if(url.hostname==='media.base44.com')return true;
  return redirect&&url.hostname==='release-assets.githubusercontent.com';
};

export async function readAuditMp3(storedUrl,fetcher=fetch){
  const signal=AbortSignal.timeout(18000);
  let url=new URL(storedUrl);
  for(let i=0;i<5;i++){
    if(!trusted(url,i>0))throw new Error('Saved MP3 storage host is not supported for audit download.');
    const response=await fetcher(url.href,{redirect:'manual',signal});
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get('location');
      await response.body?.cancel().catch(()=>{});
      if(!location)throw new Error('Saved MP3 storage returned an invalid redirect.');
      url=new URL(location,url);
      continue;
    }
    if(!response.ok){
      await response.body?.cancel().catch(()=>{});
      throw new Error('Saved MP3 storage returned HTTP '+response.status+(response.status===429?' (rate limited; retry later).':'.'));
    }
    const type=response.headers.get('content-type')||'';
    if(!/^(audio\/|application\/(octet-stream|binary))/i.test(type)){
      await response.body?.cancel().catch(()=>{});
      throw new Error('Saved MP3 storage did not return an audio file.');
    }
    if(Number(response.headers.get('content-length'))>MAX_BYTES){
      await response.body?.cancel().catch(()=>{});
      throw new Error('Recording exceeds analysis size limit.');
    }
    if(!response.body)throw new Error('Saved MP3 storage returned an empty file.');
    const reader=response.body.getReader();
    let size=0,binary='';
    try{
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>MAX_BYTES)throw new Error('Recording exceeds analysis size limit.');
        for(let offset=0;offset<value.length;offset+=8192)binary+=String.fromCharCode(...value.subarray(offset,offset+8192));
      }
    }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
    if(!size)throw new Error('Saved MP3 storage returned an empty file.');
    return btoa(binary);
  }
  throw new Error('Saved MP3 storage returned too many redirects.');
}
