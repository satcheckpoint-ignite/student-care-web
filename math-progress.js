// Changes are sent immediately. Coalesce edits made during a request so an
// earlier response can never overwrite the latest snapshot in the same tab.
export function mathProgress(db, id, initialRevision, snapshot, notify) {
  let revision = initialRevision, saving = false, queued = false;
  let disconnected = false, stopped = false;
  async function save() {
    if (stopped) return;
    if (saving) { queued = true; return; }
    saving = true;
    try {
      const { data, error } = await db.rpc('checkpoint_math_progress', {
        p_slot_id: id, p_revision: revision, p_snapshot: snapshot(),
      });
      if (error || !data) throw error;
      if (data.status === 'saved') {
        revision = data.revision;
        if (disconnected) notify('saved');
        disconnected = false;
      } else {
        stopped = true;
        notify(data.status);
      }
    } catch {
      disconnected = true;
      notify('offline');
    } finally {
      saving = false;
      if (queued) { queued = false; void save(); }
    }
  }
  return { save, get revision() { return revision; } };
}

// Use the server clock and the frozen draft, even if the device wakes up
// minutes later. The scheduled job can finish the same set independently.
export async function finishMathTimer(db, id) {
  const { data, error } = await db.rpc('checkpoint_math_progress', {
    p_slot_id: id, p_revision: null, p_snapshot: null,
  });
  if (error || !data) throw error;
  return data.status;
}
