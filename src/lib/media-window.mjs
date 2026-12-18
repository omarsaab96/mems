// Geometry shared by the tray and album galleries. DOM size is viewport-bounded.
export function mediaWindow({ width, top, bottom, itemCount, columns, minTileWidth = 160 }) {
  const gap = 8;
  const count = columns || Math.max(1, Math.floor((width + gap) / (minTileWidth + gap)));
  const tile = Math.max(1, (width - gap * (count - 1)) / count);
  const stride = tile + gap;
  const rows = Math.ceil(itemCount / count);
  const start = Math.min(itemCount, Math.max(0, Math.floor(top / stride) - 2) * count);
  const end = Math.min(itemCount, Math.max(start, (Math.ceil(bottom / stride) + 2) * count));
  return { count, tile, stride, start, end, height: Math.max(0, rows * stride - gap) };
}


/**
 * @param {{id: string, aspectRatio?: number}[]} items
 * @param {number} width
 * @param {number} minTileWidth
 */
export function masonryLayout(items, width, minTileWidth = 180) {
  const gap = 8;
  const columns = Math.max(1, Math.floor((width + gap) / (minTileWidth + gap)));
  const tileWidth = Math.max(1, (width - gap * (columns - 1)) / columns);
  const heights = Array(columns).fill(0);
  const boxes = items.map((item, index) => {
    const candidate = item.aspectRatio || 1;
    const ratio = Number.isFinite(candidate) && candidate > 0 ? candidate : 1;
    let column = 0;
    for (let i = 1; i < columns; i++) if (heights[i] < heights[column]) column = i;
    const height = tileWidth / ratio;
    const box = { index, left: column * (tileWidth + gap), top: heights[column], width: tileWidth, height };
    heights[column] += height + gap;
    return box;
  });
  return { boxes, height: items.length ? Math.max(...heights) - gap : 0 };
}
