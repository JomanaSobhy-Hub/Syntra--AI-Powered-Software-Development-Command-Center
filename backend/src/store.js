// Run persistence: in-memory map plus a debounced atomic write to disk, so a
// server restart does not lose an active demo (a run paused at an approval
// resumes from the same step).
import fs from 'node:fs';
import path from 'node:path';

export class Store {
  constructor(config) {
    this.dir = config.dataDir;
    this.memoryOnly = config.publicDemo;
    this.file = path.join(this.dir, 'runs.json');
    this.records = new Map();
    this.timer = null;
  }

  load() {
    if (this.memoryOnly) return 0;
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const list = JSON.parse(raw);
      for (const rec of Array.isArray(list) ? list : []) {
        if (rec?.run?.id) {
          this.records.set(rec.run.id, {
            run: rec.run,
            cursor: Number.isFinite(rec.cursor) ? rec.cursor : 0,
            updatedAt: rec.updatedAt || Date.now(),
            internal: rec.internal && typeof rec.internal === 'object' ? rec.internal : {},
            looping: false
          });
        }
      }
      return this.records.size;
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn(`[store] could not read ${this.file}: ${err.message}`);
      return 0;
    }
  }

  get(id) {
    return this.records.get(id);
  }

  put(record) {
    record.updatedAt = Date.now();
    this.records.set(record.run.id, record);
    this.schedule();
  }

  all() {
    return [...this.records.values()];
  }

  schedule() {
    if (this.memoryOnly || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, 400);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  flush() {
    if (this.memoryOnly) return;
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const list = this.all().map((r) => ({
        run: r.run,
        cursor: r.cursor,
        updatedAt: r.updatedAt,
        internal: r.internal || {}
      }));
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(list));
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.warn(`[store] write failed: ${err.message}`);
    }
  }
}
