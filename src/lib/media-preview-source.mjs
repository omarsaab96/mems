export function mediaPreviewSource(media, fit) {
  if (fit === "contain") return media.url || "";
  if (media.previewUnavailable) return "";
  if (fit === "natural") return media.naturalThumbnailUrl || "";
  return media.thumbnailUrl || (media.type === "photo" ? media.url || "" : "");
}
