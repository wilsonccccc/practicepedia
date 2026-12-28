// Reads one file out of a .zip held in memory (stored or deflated entries),
// enough for the OLRC's U.S. Code downloads. No dependencies.

import { inflateRawSync } from 'node:zlib';

/** Names and sizes of the files in a zip. */
export function listZip(buf) {
  const entries = [];
  const eocd = findEocd(buf);
  let p = buf.readUInt32LE(eocd + 16);
  const count = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Bad zip central directory');
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localAt = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    entries.push({ name, method, compSize, size, localAt });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** The bytes of the first entry whose name matches. */
export function readZipEntry(buf, match) {
  const e = listZip(buf).find((x) => (match instanceof RegExp ? match.test(x.name) : x.name === match));
  if (!e) return null;
  const p = e.localAt;
  if (buf.readUInt32LE(p) !== 0x04034b50) throw new Error('Bad zip local header');
  const start = p + 30 + buf.readUInt16LE(p + 26) + buf.readUInt16LE(p + 28);
  const data = buf.subarray(start, start + e.compSize);
  if (e.method === 0) return Buffer.from(data);
  if (e.method === 8) return inflateRawSync(data);
  throw new Error(`Unsupported zip compression method ${e.method}`);
}

function findEocd(buf) {
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  throw new Error('Not a zip file');
}
