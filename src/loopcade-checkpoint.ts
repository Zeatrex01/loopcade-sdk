// Optional. Create one closure just after starting a recorded run, never per frame.
// Submit only an observed outcome. A missing outcome should remain unmeasured.
export function checkpointForRun() {
  let sent = false;
  return (kind: 'level' | 'upgrade', id: number, ok: 0 | 1): boolean => {
    const kit = window.Loopcade;
    if (sent || !kit?.mark || !kit.run?.active || kit.run.replaying) return false;
    if (kind !== 'level' && kind !== 'upgrade') return false;
    if (!Number.isInteger(id) || id < 1 || id > 99 || (ok !== 0 && ok !== 1)) return false;
    sent = true;
    kit.mark(kind === 'level' ? 'lc_level' : 'lc_upgrade', { id, ok });
    return true;
  };
}
