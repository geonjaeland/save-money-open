import { deflateSync } from "fflate";
import { Buffer } from "buffer/";

export const deflateRawSync = (b: Uint8Array) => Buffer.from(deflateSync(b));
export function crc32(b: Uint8Array) {
  let c = ~0;
  for (const x of b) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
