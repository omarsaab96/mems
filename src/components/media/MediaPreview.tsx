"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Video } from "lucide-react";
import { mediaPreviewSource } from "@/lib/media-preview-source.mjs";
import { cn } from "@/lib/utils";
import { useMediaDetails } from "@/lib/media-details";
import type { Media } from "@/lib/entities";

export const MediaPreview = memo(function MediaPreview({ item, className, fit = "cover" }: {
  item: Media; className?: string; fit?: "cover" | "contain" | "natural";
}) {
  const container = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(fit === "contain" || Boolean(item.thumbnailUrl || item.naturalThumbnailUrl));
  const [loadedUrl, setLoadedUrl] = useState("");
  const [failedUrl, setFailedUrl] = useState("");
  const needsDetails = fit === "contain" ? !item.url : fit === "natural" ? !item.naturalThumbnailUrl : !item.thumbnailUrl;
  const media = useMediaDetails(item, visible && needsDetails && !item.previewUnavailable);
  useEffect(() => {
    const node = container.current;
    if (!node || visible) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "200px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, item.id]);
  const url = mediaPreviewSource(media, fit);
  return (
    <div ref={container} className={cn("isolate relative h-full w-full overflow-hidden bg-[#f4f1ec]", className)}>
      {visible && url && failedUrl !== url ? media.type === "video" && fit === "contain" ? (
        <video key={url} src={url} className="h-full w-full object-contain" playsInline controls preload="metadata" />
      ) : (
        // Authenticated media uses its existing thumbnail, without another optimization proxy.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={url} src={url} alt={media.title} loading={fit === "contain" ? "eager" : "lazy"} decoding="async" onError={() => setFailedUrl(url)} onLoad={(event) => { void event.currentTarget.decode().catch(() => {}).then(() => setLoadedUrl(url)); }} width={Math.round((media.aspectRatio || 1) * 1000)} height={1000} className={cn("relative z-10 h-full w-full motion-safe:transition-opacity motion-safe:duration-200", fit === "cover" ? "object-cover" : "object-contain", loadedUrl === url ? "opacity-100" : "opacity-0")} />
      ) : (
        <div role="img" aria-label={media.title} className="flex h-full w-full items-center justify-center text-[#8b9197]">
          {media.type === "video" && <Video size={24} aria-hidden="true" />}
        </div>
      )}
    </div>
  );
});
