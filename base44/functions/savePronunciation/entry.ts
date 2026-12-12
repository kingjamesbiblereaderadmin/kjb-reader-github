import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
const root = 'https://api.github.com/repos/kingjamesbiblereaderadmin/kjb-reader-github';
const path = 'base44/shared/listenerOverrides.ts';
export default async function(req: Request) {
  try {
    const user = await createClientFromRequest(req).auth.me().catch(() => null);
    if (user?.role !== 'admin') return Response.json({error:'Forbidden'}, {status:403});
    const {word, respelling, ipa} = await req.json();
    if (typeof word !== 'string' || !/^[a-z][a-z'-]{0,79}$/.test(word) || typeof respelling !== 'string' || !/^[A-Za-z][A-Za-z '’-]{0,119}$/.test(respelling) || typeof ipa !== 'string' || !/^[a-zɐ-ʯˈˌːˑ. ̩̃]{1,120}$/u.test(ipa)) return Response.json({error:'Invalid word, respelling or IPA'}, {status:400});
    const token = Deno.env.get('GITHUB_TOKEN') || Deno.env.get('GITHUB_PAT');
    if (!token) return Response.json({error:'Server GitHub write token is not configured'}, {status:503});
    const headers = {Authorization:'Bearer '+token, Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'};
    const url = root+'/contents/'+path;
    const read = await fetch(url+'?ref=main',{headers});
    if (!read.ok) return Response.json({error:'GitHub read failed: '+read.status},{status:502});
    const file = await read.json();
    const source = new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g,'')), c=>c.charCodeAt(0)));
    const entries = JSON.parse(source.slice(source.indexOf(' = ')+3).trim().replace(/;$/,''));
    entries[word] = {respelling,ipa,review:'approved_browser',ipa_revalidation:'pending_audio'};
    const next = source.slice(0,source.indexOf(' = ')+3)+JSON.stringify(entries,null,2)+';\n';
    const content = btoa(Array.from(new TextEncoder().encode(next),b=>String.fromCharCode(b)).join(''));
    const write = await fetch(url,{method:'PUT',headers,body:JSON.stringify({message:'Approve pronunciation: '+word,content,sha:file.sha,branch:'main'})});
    if (!write.ok) return Response.json({error:'GitHub save failed: '+write.status},{status:write.status===409?409:502});
    const result = await write.json();
    return Response.json({entry:entries[word],commit:result.commit.sha});
  } catch { return Response.json({error:'Pronunciation save failed'},{status:500}); }
}
