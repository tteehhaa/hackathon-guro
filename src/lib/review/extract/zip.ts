import { inflateRawSync } from "node:zlib";

export function readZipEntry(buf: Buffer, name: string): Buffer {
  let eocd = -1;
  const start = Math.max(0, buf.length - 65557);
  for (let index = buf.length - 22; index >= start; index -= 1) {
    if (buf.readUInt32LE(index) === 0x06054b50) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0) throw new Error("zip");
  const count = buf.readUInt16LE(eocd + 10);
  let cursor = buf.readUInt32LE(eocd + 16);
  for (let index = 0; index < count; index += 1) {
    if (buf.readUInt32LE(cursor) !== 0x02014b50) throw new Error("zip");
    const method = buf.readUInt16LE(cursor + 10);
    const compSize = buf.readUInt32LE(cursor + 20);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localOff = buf.readUInt32LE(cursor + 42);
    const entryName = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
    if (entryName === name) return inflateLocal(buf, localOff, method, compSize);
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error("missing");
}

function inflateLocal(buf: Buffer, localOff: number, method: number, compSize: number) {
  if (buf.readUInt32LE(localOff) !== 0x04034b50) throw new Error("local");
  const nameLen = buf.readUInt16LE(localOff + 26);
  const extraLen = buf.readUInt16LE(localOff + 28);
  const dataStart = localOff + 30 + nameLen + extraLen;
  const data = buf.subarray(dataStart, dataStart + compSize);
  if (method === 0) return Buffer.from(data);
  if (method === 8) return inflateRawSync(data, { maxOutputLength: 5_000_000 });
  throw new Error("method");
}
