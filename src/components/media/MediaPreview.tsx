"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMediaDetails } from "@/lib/media-details";
import type { Media } from "@/lib/entities";

export const MediaPreview = memo(function MediaPreview({ item, className, fit = "cover" }: {
  item: Media; className?: string; fit?: "cover" | "contain";
}) {
  const container = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(fit === "contain");
  const [failedUrl, setFailedUrl] = useState("");
  const media = useMediaDetails(item, visible);
  useEffect(() => {
    const node = container.current;
    if (!node || fit === "contain") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "200px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [fit, item.id]);
  const url = fit === "contain" ? media.url : media.thumbnailUrl || (media.type === "photo" ? media.url : "");
  return (
    <div ref={container} className={cn("relative h-full w-full overflow-hidden bg-[#f4f1ec]", className)}>
      {visible && url && failedUrl !== url ? media.type === "video" && fit === "contain" ? (
        <video key={url} src={url} className="h-full w-full object-contain" playsInline controls preload="metadata" />
      ) : (
        // Authenticated media uses its existing thumbnail, without another optimization proxy.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={url} src={url} alt={media.title} loading={fit === "contain" ? "eager" : "lazy"} decoding="async" onError={() => setFailedUrl(url)} className={cn("h-full w-full", fit === "cover" ? "object-cover" : "object-contain")} />
      ) : (
        <div role="img" aria-label={media.title} className="flex h-full w-full items-center justify-center text-[#8b9197]">
          {media.type === "video" && <Video size={24} aria-hidden="true" />}
        </div>
      )}
    </div>
  );
});
