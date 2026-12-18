"use client";

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { masonryLayout, mediaWindow } from "@/lib/media-window.mjs";
import type { Media } from "@/lib/entities";

// Both window-scrolled galleries and the independently scrolling tray share this window.
export function VirtualMediaGrid({ items, renderItem, columns, minTileWidth = 160, masonry = false }: {
  items: Media[]; renderItem: (item: Media, index: number) => ReactNode;
  columns?: number; minTileWidth?: number; masonry?: boolean;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 0, top: 0, bottom: 800 });
  useLayoutEffect(() => {
    const node = element.current;
    if (!node) return;
    let frame = 0;
    let scroller: HTMLElement | null = node.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    const update = () => {
      frame = 0;
      const rect = node.getBoundingClientRect();
      const parentRect = scroller?.getBoundingClientRect();
      const top = Math.max(0, Math.max(0, parentRect?.top ?? 0) - rect.top);
      const bottom = Math.max(0, Math.min(window.innerHeight, parentRect?.bottom ?? window.innerHeight) - rect.top);
      const next = { width: rect.width, top, bottom };
      setViewport((previous) => previous.width === next.width && Math.abs(previous.top - top) < 8 && Math.abs(previous.bottom - bottom) < 8 ? previous : next);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const observer = new ResizeObserver(schedule);
    observer.observe(node);
    if (scroller) observer.observe(scroller);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    update();
  return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener("scroll", schedule, true); window.removeEventListener("resize", schedule); };
  }, []);
  const { count, tile, stride, start, end, height } = mediaWindow({ width: viewport.width, top: viewport.top, bottom: viewport.bottom, itemCount: items.length, columns, minTileWidth });
  const masonryGeometry = useMemo(() => masonry ? masonryLayout(items, viewport.width, minTileWidth) : null, [items, viewport.width, minTileWidth, masonry]);
  const visibleBoxes = masonryGeometry?.boxes.filter((box) => box.top + box.height >= viewport.top - 400 && box.top <= viewport.bottom + 400);
  return (
    <div ref={element} className="relative w-full" style={{ height: masonryGeometry?.height ?? height }} aria-label={`${items.length} media items`}>
      {viewport.width > 0 && masonryGeometry ? visibleBoxes?.map((box) => (
        <div key={items[box.index].id} className="virtual-media-cell" style={{ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height }}>{renderItem(items[box.index], box.index)}</div>
      )) : viewport.width > 0 && items.slice(start, Math.max(start, end)).map((item, offset) => {
        const index = start + offset;
        return <div key={item.id} className="virtual-media-cell" style={{ position: "absolute", left: (index % count) * stride, top: Math.floor(index / count) * stride, width: tile, height: tile }}>{renderItem(item, index)}</div>;
      })}
    </div>
  );
}
