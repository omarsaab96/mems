"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, X, type LucideIcon } from "lucide-react";

export type AlbumAction = {
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  destructive?: boolean;
  onSelect: () => void;
};

export function AlbumActions({ title, actions }: { title: string; actions: AlbumAction[] }) {
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [position, setPosition] = useState({ top: 0, right: 16 });
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<number | null>(null);
  const id = useId();
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    const query = window.matchMedia("(max-width: 767px)");
    const originalOverflow = document.body.style.overflow;
    function positionPanel() {
      setMobile(query.matches);
      document.body.style.overflow = query.matches ? "hidden" : originalOverflow;
      const rect = trigger.current?.getBoundingClientRect();
      if (rect) setPosition({
        top: Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - 480)),
        right: Math.max(12, window.innerWidth - rect.right),
      });
    }
    positionPanel();
    const frame = requestAnimationFrame(() => panel.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus());
    function dismissOnScroll(event: Event) {
      if (!query.matches && !panel.current?.contains(event.target as Node)) close();
    }
    window.addEventListener("resize", positionPanel);
    window.addEventListener("scroll", dismissOnScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("resize", positionPanel);
      window.removeEventListener("scroll", dismissOnScroll, true);
    };
  }, [open]);

  return (
    <>
      <button ref={trigger} type="button" aria-label={`Actions for ${title}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={() => setOpen((value) => !value)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#5f666d] transition hover:bg-[#f4f1ec]">
        <MoreHorizontal size={24} aria-hidden="true" />
      </button>
      {open && createPortal(
        <div className={`album-menu-overlay ${mobile ? "is-mobile" : ""}`} onClick={close}>
          <div ref={panel} id={id} role="dialog" aria-modal="true" aria-label={`Actions for ${title}`}
            className={`album-menu-panel ${mobile ? "album-bottom-sheet" : "album-dropdown"}`}
            style={mobile ? undefined : { top: position.top, right: position.right }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              const buttons = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
              const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
              if (event.key === "Escape") { event.preventDefault(); close(); }
              if (event.key === "Tab" || event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
                event.preventDefault();
                const offset = event.key === "ArrowUp" || (event.key === "Tab" && event.shiftKey) ? -1 : 1;
                const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + offset + buttons.length) % buttons.length;
                buttons[next]?.focus();
              }
            }}>
            <div className="album-menu-heading"
              onTouchStart={(event) => { swipeStart.current = event.touches.length === 1 ? event.touches[0].clientY : null; }}
              onTouchEnd={(event) => {
                if (swipeStart.current !== null && event.changedTouches[0]?.clientY - swipeStart.current > 60) close();
                swipeStart.current = null;
              }}>
              {mobile && <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#d8d0c6]" aria-hidden="true" />}
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-sm font-semibold">{title}</p>
                <button type="button" aria-label="Close album actions" onClick={close} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[#f4f1ec]"><X size={18} aria-hidden="true" /></button>
              </div>
            </div>
            <div className="album-menu-items">
              {actions.map(({ label, icon: Icon, disabled, destructive, onSelect }) => (
                <button key={label} type="button" disabled={disabled} className={`album-menu-item ${destructive ? "text-[#9a3f34]" : "text-[#202124]"}`}
                  onClick={() => { close(); onSelect(); }}>
                  {Icon && <Icon size={18} className="shrink-0" aria-hidden="true" />}<span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>, document.body,
      )}
    </>
  );
}
