import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { completeJpegPreview, hasCompleteJpegPreview } from "../src/lib/jpeg-preview.mjs";

test("partial progressive previews require a complete whole-image DC scan", async () => {
  const photo = await sharp({ create: { width: 800, height: 1200, channels: 3, background: "#1f7a7a" } }).jpeg({ progressive: true }).toBuffer();
  assert.equal(hasCompleteJpegPreview(photo), true);
  const scan = photo.indexOf(Buffer.from([0xff, 0xda]));
  assert.equal(hasCompleteJpegPreview(photo.subarray(0, scan + 20)), false);
  let firstComplete;
  for (let length = scan + 20; length < photo.length; length++) {
    if (hasCompleteJpegPreview(photo.subarray(0, length))) { firstComplete = photo.subarray(0, length); break; }
  }
  assert.ok(firstComplete);
  const preview = await sharp(completeJpegPreview(firstComplete), { failOn: "none" }).resize({ width: 420 }).toBuffer();
  const metadata = await sharp(preview).metadata();
  assert.equal(metadata.width, 420);
  assert.equal(metadata.height, 630);
});

test("baseline JPEGs and invalid data cannot use the partial progressive shortcut", async () => {
  const baseline = await sharp({ create: { width: 20, height: 30, channels: 3, background: "red" } }).jpeg({ progressive: false }).toBuffer();
  assert.equal(hasCompleteJpegPreview(baseline), false);
  assert.equal(hasCompleteJpegPreview(Buffer.from("invalid")), false);
});
