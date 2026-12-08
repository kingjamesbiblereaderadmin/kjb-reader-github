// The recorder's access check, shared by every backend function the GitHub
// Actions run drives.
//
// The repository carries two tokens of its own (KJB_CRON_TOKEN, and the older
// GITHUB_CRON_TOKEN name), so recording, note backfill and pack rebuilds keep
// running while the app's own scheduler is blocked, and the bulk token never
// has to be copied into the repository.
export function hasBulkToken(req: Request) {
  const given = req.headers.get('x-kjb-bulk-token') || '';
  if (!given) return false;
  const expected = Deno.env.get('TTS_BULK_TOKEN') || '';
  if (expected && given === expected) return true;
  const cronToken = Deno.env.get('KJB_CRON_TOKEN') || Deno.env.get('GITHUB_CRON_TOKEN') || '';
  return Boolean(cronToken && given === cronToken);
}