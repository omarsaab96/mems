// A complete interleaved DC scan contains the whole progressive JPEG image at
// reduced detail. Never accept an incomplete scan (which would leave blank rows).
function firstScanEnd(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return 0;
  let offset = 2, progressive = false, components = 0;
  while (offset + 3 < bytes.length) {
    if (bytes[offset++] !== 0xff) return 0;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9) return 0;
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) return 0;
    if (marker === 0xc2) { progressive = true; components = bytes[offset + 7]; }
    if (marker === 0xda) {
      const scanComponents = bytes[offset + 2];
      const spectralStart = bytes[offset + 3 + 2 * scanComponents];
      const spectralEnd = bytes[offset + 4 + 2 * scanComponents];
      if (!progressive || scanComponents !== components || spectralStart !== 0 || spectralEnd !== 0) return 0;
      offset += length;
      while (offset + 1 < bytes.length) {
        if (bytes[offset++] !== 0xff) continue;
        const markerStart = offset - 1;
        while (bytes[offset] === 0xff) offset++;
        if (offset >= bytes.length) return 0;
        const next = bytes[offset++];
        if (next === 0 || (next >= 0xd0 && next <= 0xd7)) continue;
        return markerStart;
      }
      return 0;
    }
    offset += length;
  }
  return 0;
}


export function hasCompleteJpegPreview(bytes) { return firstScanEnd(bytes) > 0; }

export function completeJpegPreview(bytes) {
  const end = firstScanEnd(bytes);
  return end ? Buffer.concat([bytes.subarray(0, end), Buffer.from([0xff, 0xd9])]) : null;
}
