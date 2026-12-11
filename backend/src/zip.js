// A small ZIP writer built on node:zlib only, so the delivery pack needs no
// npm package and `npm install` stays exactly as it was.
//
// Each entry is deflated when that makes it smaller and stored otherwise; both
// are ordinary ZIP methods that any unzip tool reads. Names are written as
// UTF-8 (general purpose bit 11) and folders come from the path itself, so
// "deploy/RELEASE_PLAN.md" unzips into a deploy/ folder.
import { deflateRawSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// ZIP stores a date as MS-DOS fields: seconds are counted in 2s and the year
// starts at 1980.
function dosStamp(date) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const year = Math.min(2107, Math.max(1980, d.getFullYear()));
  return {
    time: ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f),
    date: (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f)
  };
}

// files: [{ path, data, date? }] -> Buffer holding a complete .zip archive.
export function createZip(files) {
  const entries = [];
  const chunks = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(String(file.path).replace(/\\/g, '/'), 'utf8');
    const raw = Buffer.isBuffer(file.data) ? file.data : Buffer.from(String(file.data ?? ''), 'utf8');
    const crc = crc32(raw);
    let method = 0;
    let body = raw;
    if (raw.length > 0) {
      const deflated = deflateRawSync(raw, { level: 9 });
      if (deflated.length < raw.length) {
        method = 8;
        body = deflated;
      }
    }
    const stamp = dosStamp(file.date);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); // local file header
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(stamp.time, 10);
    local.writeUInt16LE(stamp.date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28); // no extra field

    chunks.push(local, name, body);
    entries.push({ name, method, crc, compressed: body.length, size: raw.length, offset, stamp });
    offset += local.length + name.length + body.length;
  }

  const central = [];
  let centralSize = 0;
  for (const entry of entries) {
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0); // central directory header
    head.writeUInt16LE(20, 4); // version made by (MS-DOS host)
    head.writeUInt16LE(20, 6); // version needed
    head.writeUInt16LE(0x0800, 8); // UTF-8 names
    head.writeUInt16LE(entry.method, 10);
    head.writeUInt16LE(entry.stamp.time, 12);
    head.writeUInt16LE(entry.stamp.date, 14);
    head.writeUInt32LE(entry.crc, 16);
    head.writeUInt32LE(entry.compressed, 20);
    head.writeUInt32LE(entry.size, 24);
    head.writeUInt16LE(entry.name.length, 28);
    head.writeUInt16LE(0, 30); // extra
    head.writeUInt16LE(0, 32); // comment
    head.writeUInt16LE(0, 34); // disk number
    head.writeUInt16LE(0, 36); // internal attributes
    head.writeUInt32LE(0o644 << 16, 38); // external attributes (unix mode)
    head.writeUInt32LE(entry.offset, 42);
    central.push(head, entry.name);
    centralSize += head.length + entry.name.length;
  }

  if (entries.length > 0xffff || offset > 0xffffffff) {
    throw new Error('pack too large for a plain zip');
  }

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); // end of central directory
  end.writeUInt16LE(0, 4); // this disk
  end.writeUInt16LE(0, 6); // disk with the directory
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20); // no comment

  return Buffer.concat([...chunks, ...central, end]);
}
