import { test } from "node:test";
import assert from "node:assert/strict";
import { mediaPreviewSource } from "../src/lib/media-preview-source.mjs";

test("masonry uses only uncropped previews for photos and videos", () => {
  for (const type of ["photo", "video"]) {
    const media = { type, url: "/original", thumbnailUrl: "/thumbnails/cropped.jpg", naturalThumbnailUrl: "/previews/uncropped.jpg" };
    assert.equal(mediaPreviewSource(media, "natural"), "/previews/uncropped.jpg");
    assert.equal(mediaPreviewSource({ ...media, naturalThumbnailUrl: undefined }, "natural"), "");
  }
});

test("other pages retain thumbnails and opening a file retains its original", () => {
  const media = { type: "photo", url: "/original", thumbnailUrl: "/thumbnails/square.jpg", naturalThumbnailUrl: "/previews/natural.jpg" };
  assert.equal(mediaPreviewSource(media, "cover"), "/thumbnails/square.jpg");
  assert.equal(mediaPreviewSource(media, "contain"), "/original");
});
