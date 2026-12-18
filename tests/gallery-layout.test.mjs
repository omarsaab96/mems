import { test } from "node:test";
import assert from "node:assert/strict";
import { refineGalleryLayout } from "../src/lib/gallery-layout.mjs";
import { masonryLayout } from "../src/lib/media-window.mjs";

test("uncropped thumbnail upgrades preserve every tile position", () => {
  const before = [{ id: "a", aspectRatio: 0.75, thumbnailUrl: "/small-a.jpg" }, { id: "b", aspectRatio: 0.5625, thumbnailUrl: "/small-b.jpg" }];
  const incoming = before.map((item) => ({ ...item, aspectRatio: item.aspectRatio + 0.001, naturalThumbnailUrl: `/uncropped-${item.id}.jpg` }));
  const after = refineGalleryLayout(before, incoming);
  assert.equal(after[0].naturalThumbnailUrl, "/uncropped-a.jpg");
  assert.deepEqual(masonryLayout(after, 600, 180), masonryLayout(before, 600, 180));
});

test("unchanged background responses do not cause a gallery rerender", () => {
  const before = [{ id: "a", aspectRatio: 0.75, thumbnailUrl: "/small.jpg" }];
  assert.equal(refineGalleryLayout(before, [{ ...before[0] }]), before);
});
