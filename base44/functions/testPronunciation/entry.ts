import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { runAuthorizedAuditTrial } from '../../shared/auditTrialEngine.ts';
export default async function(req: Request) {
  const client = createClientFromRequest(req);
  const user = await client.auth.me().catch(()=>null);
  if (user?.role !== 'admin') return Response.json({error:'Forbidden'},{status:403});
  return runAuthorizedAuditTrial(req, client, user.id);
}
