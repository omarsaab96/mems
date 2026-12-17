import { test } from "node:test";
import assert from "node:assert/strict";
import { mediaWindow } from "../src/lib/media-window.mjs";

test("scrolling enormous libraries keeps the mounted window bounded", () => {
  for (const itemCount of [1000, 10000, 100000]) {
    for (const top of [0, 1000, 50000]) {
      const view = mediaWindow({ width: 1000, top, bottom: top + 800, itemCount });
      assert.ok(view.end - view.start <= 60);
      assert.ok(view.start >= 0 && view.end <= itemCount);
      assert.ok(view.tile > 0);
    }
  }
});
test("tray width, responsive columns, empty lists and overscrolling", () => {
  assert.equal(mediaWindow({ width: 320, top: 0, bottom: 600, itemCount: 500, columns: 2 }).count, 2);
  assert.equal(mediaWindow({ width: 120, top: 0, bottom: 600, itemCount: 500 }).count, 1);
  assert.equal(mediaWindow({ width: 800, top: 0, bottom: 600, itemCount: 0 }).height, 0);
  const end = mediaWindow({ width: 800, top: 1000000, bottom: 1000800, itemCount: 10 });
  assert.equal(end.start, end.end);
});
