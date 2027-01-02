// Independent trial-only runner. Publishing remains disabled until canonical
// history and authenticated request transport are connected.
import { runAuthorizedAuditTrial } from '../base44/shared/auditTrialCore.ts';

const input = JSON.parse(Deno.env.get('KJB_TRIAL_REQUEST') || '{}');
if (input.action === 'smoke') {
  console.log('Independent pronunciation core imported successfully.');
  Deno.exit(0);
}
if (!['try','synthesize','measure','align-reference','align-manual'].includes(input.action)) {
  throw new Error('Only non-publishing trial actions are allowed');
}
const key = Deno.env.get('KJB_AZURE_SPEECH_KEY');
if (!key) throw new Error('KJB_AZURE_SPEECH_KEY is not configured');
if (!Object.hasOwn(input,'previous')) throw new Error('Explicit prior recording snapshot required');
const { previous, ...request } = input;
if (previous !== null && (typeof previous !== 'object' || typeof previous.hash !== 'string')) throw new Error('Invalid prior recording snapshot');
const db = { entities: { TtsClip: { filter: async () => previous ? [previous] : [] } } };
const response = await runAuthorizedAuditTrial(new Request('https://worker.invalid/trial', {
  method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(request)
}), {asServiceRole:db}, 'github-isolated-trial', key);
await Deno.mkdir('audit-worker-result',{recursive:true});
await Deno.writeTextFile('audit-worker-result/result.json', JSON.stringify({status:response.status, isolated:true, result:await response.json()}));
console.log('Trial HTTP status:', response.status);
if (!response.ok) Deno.exit(1);
