import { test } from "node:test";
import assert from "node:assert/strict";
import { parseByteRange } from "../src/lib/media-range.mjs";

test("whole files, bounded ranges, suffixes and open-ended video seeks", () => {
  assert.equal(parseByteRange(null, 1000), null);
  assert.deepEqual(parseByteRange("bytes=0-99", 1000), { start: 0, end: 99 });
  assert.deepEqual(parseByteRange("bytes=900-", 1000), { start: 900, end: 999 });
  assert.deepEqual(parseByteRange("bytes=-50", 1000), { start: 950, end: 999 });
  assert.deepEqual(parseByteRange("bytes=0-99999", 1000), { start: 0, end: 999 });
  assert.deepEqual(parseByteRange("bytes=-99999", 1000), { start: 0, end: 999 });
});
test("invalid/unsatisfiable ranges don't read the original", () => {
  for (const header of ["bytes=1000-", "bytes=99-20", "bytes=-0", "bytes=", "bytes=-", "bytes=0-1,4-5", "items=0-99", "bytes=NaN-", "bytes=99999999999999999999999-"]) assert.equal(parseByteRange(header, 1000), false, header);
  assert.equal(parseByteRange("bytes=0-", 0), false);
});
