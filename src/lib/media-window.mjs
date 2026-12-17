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
