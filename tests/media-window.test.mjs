import { test } from "node:test";
import assert from "node:assert/strict";
import { masonryLayout, mediaWindow } from "../src/lib/media-window.mjs";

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


test("masonry preserves aspect ratios and places the next tile in the shortest column", () => {
  const items = [{ id: "square", aspectRatio: 1 }, { id: "portrait", aspectRatio: 0.5 }, { id: "landscape", aspectRatio: 2 }, { id: "next", aspectRatio: 1 }];
  const layout = masonryLayout(items, 616, 180);
  assert.deepEqual(layout.boxes.map((box) => box.height), [200, 400, 100, 200]);
  assert.equal(layout.boxes[3].left, 416);
  assert.equal(layout.boxes[3].top, 108);
  assert.equal(layout.height, 400);
  for (const box of layout.boxes) assert.equal(box.width / box.height, items[box.index].aspectRatio);
});
test("masonry remains bounded by viewport and avoids overlaps", () => {
  const items = Array.from({ length: 10000 }, (_, index) => ({ id: String(index), aspectRatio: [0.5, 1, 2][index % 3] }));
  const layout = masonryLayout(items, 1000, 180);
  assert.equal(layout.boxes[0].width / layout.boxes[0].height, 0.5);
  assert.ok(layout.boxes.filter((box) => box.top + box.height >= 10000 - 400 && box.top <= 10800 + 400).length < 100);
  const bottomByColumn = new Map();
  for (const box of layout.boxes) {
    assert.ok(box.top >= (bottomByColumn.get(box.left) || 0));
    bottomByColumn.set(box.left, box.top + box.height + 8);
  }
  assert.equal(masonryLayout([], 1000, 180).height, 0);
});


test("the same stored dimensions produce identical positions before and after image loads", () => {
  const items = Array.from({ length: 500 }, (_, index) => ({ id: String(index), aspectRatio: [0.75, 1.5, 1, 0.5625][index % 4] }));
  const initial = masonryLayout(items, 1200, 180);
  // Preview URLs/data can load later; those changes must not influence geometry.
  const loaded = masonryLayout(items.map((item) => ({ ...item, naturalThumbnailUrl: `/loaded/${item.id}.jpg` })), 1200, 180);
  assert.deepEqual(loaded, initial);
});
