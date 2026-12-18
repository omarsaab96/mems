// Background thumbnail upgrades may replace image URLs, never measured geometry.
export function refineGalleryLayout(previous, incoming) {
  const byId = new Map(previous.map((item) => [item.id, item]));
  const result = incoming.map((item) => {
    const before = byId.get(item.id);
    if (before && before.thumbnailUrl === item.thumbnailUrl && before.naturalThumbnailUrl === item.naturalThumbnailUrl && before.previewUnavailable === item.previewUnavailable) return before;
    return { ...item, aspectRatio: before?.aspectRatio || item.aspectRatio };
  });
  return result.length === previous.length && result.every((item, index) => item === previous[index]) ? previous : result;
}
