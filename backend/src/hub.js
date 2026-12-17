// Server-Sent Events fan-out. Every message carries the full run snapshot, so
// the client only ever replaces its state.
export class Hub {
  constructor({ heartbeatMs = 15000 } = {}) {
    this.byRun = new Map();
    this.timer = setInterval(() => this.heartbeat(), heartbeatMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  add(runId, res) {
    if (!this.byRun.has(runId)) this.byRun.set(runId, new Set());
    this.byRun.get(runId).add(res);
  }

  remove(runId, res) {
    const set = this.byRun.get(runId);
    if (!set) return;
    set.delete(res);
    if (!set.size) this.byRun.delete(runId);
  }

  end(runId) {
    for (const res of this.byRun.get(runId) || []) res.end();
    this.byRun.delete(runId);
  }

  clients(runId) {
    return this.byRun.get(runId)?.size || 0;
  }

  send(res, type, run) {
    if (res.writableLength > 256 * 1024) { res.destroy(); return; }
    res.write(`data: ${JSON.stringify({ type, run })}\n\n`);
  }

  broadcast(runId, type, run) {
    const set = this.byRun.get(runId);
    if (!set) return;
    for (const res of [...set]) {
      try {
        this.send(res, type, run);
      } catch {
        set.delete(res);
      }
    }
  }

  heartbeat() {
    for (const set of this.byRun.values()) {
      for (const res of [...set]) {
        try {
          if (res.writableLength > 256 * 1024) res.destroy();
          else res.write(': ping\n\n');
        } catch {
          set.delete(res);
        }
      }
    }
  }
}
