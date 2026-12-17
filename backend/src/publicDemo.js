import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const idleMs = 20 * 60 * 1000;
const totalRuns = 96;
const activeRuns = 24;
const globalStarts = 120;
const sessionStarts = 8;
const bucketMs = 15 * 60 * 1000;
const processes = new Set(['running', 'awaiting_approval']);

export function createPublicDemo(store, hub, { secure }) {
  const name = secure ? '__Host-syntra-demo' : 'syntra-demo-local';
  const signingKey = randomBytes(32);
  const owners = new Map();
  const starts = new Map();
  let interval = 0;
  let count = 0;
  const sign = (id) => createHmac('sha256', signingKey).update(id).digest('base64url');

  function session(req) {
    const pair = req.headers.cookie?.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${name}=`));
    const match = /^([\w-]{43})\.([\w-]{43})$/.exec(pair?.slice(name.length + 1) || '');
    if (!match || !timingSafeEqual(Buffer.from(sign(match[1])), Buffer.from(match[2]))) return null;
    return match[1];
  }

  function mint(res) {
    const id = randomBytes(32).toString('base64url');
    res.append('Set-Cookie', `${name}=${id}.${sign(id)}; Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`);
    return id;
  }

  function sweep(now = Date.now()) {
    for (const [id] of owners) {
      const record = store.get(id);
      if (!record || (!record.looping && now - record.updatedAt > idleMs)) {
        if (record) record.abandoned = true;
        hub.end(id);
        store.records.delete(id);
        owners.delete(id);
      }
    }
    const window = Math.floor(now / bucketMs);
    if (window !== interval) {
      interval = window;
      starts.clear();
      count = 0;
    }
  }

  setInterval(sweep, 60_000).unref();

  function permitted(id) {
    const used = starts.get(id) || 0;
    if (used >= sessionStarts || count >= globalStarts) return false;
    starts.set(id, used + 1);
    count += 1;
    return true;
  }

  return {
    protect(req, res, next) {
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'POST') {
        const site = req.get('Sec-Fetch-Site');
        if ((site && site !== 'same-origin' && site !== 'none') || !req.is('application/json')) {
          return res.status(403).json({ error: 'Use the demo page to change a run.' });
        }
      }
      req.guest = session(req);
      return next();
    },
    owns(req, id) {
      return !!req.guest && owners.get(id) === req.guest;
    },
    allowStart(req, res, { reset = false } = {}) {
      sweep();
      const records = store.all();
      const active = records.filter((record) => processes.has(record.run.status)).length;
      const alreadyActive = reset && processes.has(store.get(req.params.id)?.run?.status);
      if ((!reset && records.length >= totalRuns) || (!alreadyActive && active >= activeRuns) || count >= globalStarts) {
        res.status(429).json({ error: 'The shared demo is busy. Try again in a few minutes.' });
        return false;
      }
      if (!req.guest) req.guest = mint(res);
      if (!permitted(req.guest)) {
        res.status(429).json({ error: 'This browser reached the demo run limit. Try again in a few minutes.' });
        return false;
      }
      return true;
    },
    claim(req, id) {
      owners.set(id, req.guest);
    },
  };
}
