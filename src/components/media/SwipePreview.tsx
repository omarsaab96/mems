"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export function SwipePreview({ children, onPrevious, onNext, onClose }: {
  children: ReactNode;
  onPrevious: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);
  return (
    <div className="preview-stage relative flex min-h-[320px] items-center justify-center bg-[#111] lg:h-[min(72vh,720px)]"
      onTouchStart={(event) => {
        if (event.touches.length !== 1 || (event.target as Element).closest("button, video")) {
          start.current = null;
          return;
        }
        start.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      }}
      onTouchMove={(event) => { if (event.touches.length !== 1) start.current = null; }}
      onTouchCancel={() => { start.current = null; }}
      onTouchEnd={(event) => {
        const origin = start.current;
        start.current = null;
        if (!origin || event.touches.length || !event.changedTouches.length) return;
        const dx = event.changedTouches[0].clientX - origin.x;
        const dy = event.changedTouches[0].clientY - origin.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          if (dx < 0) onNext(); else onPrevious();
        }
      }}>
      {children}
      <button type="button" onClick={onClose} aria-label="Close media preview"
        className="absolute right-3 top-3 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-2xl text-white lg:hidden"><X size={18} aria-hidden="true" /></button>
      <span className="pointer-events-none absolute bottom-2 rounded-full bg-black/60 px-3 py-1 text-xs text-white/80 lg:hidden">Swipe to browse</span>
    </div>
  );
}
