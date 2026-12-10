// A durable, fail-closed hold shared by every recording and release path.
// Only a source-ready publication or admin resume clears record_pause.
// Cached playback never reads it.
export async function recordingHeld(db) {
  const page = await db.entities.TtsStat.filter({ key: 'record_pause' }, { limit: 1 });
  return (page.items || page)[0]?.book === '1';
}

export function heldRecordingResult(extra = {}) {
  return { paused: true, heldUntilPublish: true, complete: false, recorded: 0,
    remaining: 1, remainingBooks: 1, waitingForRecordings: 1, ...extra };
}

// Check between waves, never per word or per verse. In-flight requests may
// finish saving; no new wave or successor starts after the hold is observed.
export function recordingHoldCheck(db) {
  let checkedAt = 0;
  let held = false;
  return async (force = false) => {
    if (force || Date.now() - checkedAt >= 5000) {
      held = await recordingHeld(db);
      checkedAt = Date.now();
    }
    return held;
  };
}