import { secrets } from 'base44:runtime';
import { runAuthorizedAuditTrial as runCore } from './auditTrialCore.ts';

export async function runAuthorizedAuditTrial(req: Request, client: any, actorId: string) {
  return runCore(req, client, actorId, secrets.get('Azure') || '');
}
