"use client";

import { memo, type RefObject, type DragEvent, type MouseEvent } from "react";
import { AlertTriangle, Check, MessageCircle, Play, Trash2, X } from "lucide-react";
import { MediaPreview } from "./MediaPreview";
import { cn } from "@/lib/utils";
import type { Media } from "@/lib/entities";

export type MediaCardHandlers = {
  startMediaDrag: (event: DragEvent, item: Media) => void;
  finishMediaDrag: () => void;
  handleMediaSelect: (event: MouseEvent, item: Media, sourceId: string, sourceItems: Media[], index: number) => void;
  openMediaPreview: (id: string, sourceId: string) => void;
  removeFromSession: (id: string) => void;
  removeUploadedMedia: (id: string) => void;
};

export const MediaCard = memo(function MediaCard({ item, sourceId, sourceItems, index, keep, deleted, commentCount, isSelected, dragging, canRemoveUpload, albumValidationStamp, itemRefs, handlers }: {
  item: Media; sourceId: string; sourceItems: Media[]; index: number;
  keep: number; deleted: number; commentCount: number; isSelected: boolean; dragging: boolean;
  canRemoveUpload: boolean; albumValidationStamp?: "keep" | "delete" | "conflict";
  itemRefs: RefObject<Map<string, HTMLElement>>; handlers: RefObject<MediaCardHandlers>;
}) {
  const counts = { keep, delete: deleted };
  const total = keep + deleted;
  const deletePercent = total ? deleted / total * 100 : 0;
  const keepPercent = total ? keep / total * 100 : 0;
  return (
      <article
        key={item.id}
        data-media-id={item.id}
        data-media-card="true"
        draggable
        ref={(node) => {
          if (node) {
            itemRefs.current.set(item.id, node);
          } else {
            itemRefs.current.delete(item.id);
          }
        }}
        onDragStart={(event) => handlers.current.startMediaDrag(event, item)}
        onDragEnd={() => handlers.current.finishMediaDrag()}
        className={cn(
          "group relative aspect-square cursor-grab overflow-hidden rounded-xl bg-[#f4f1ec] ring-offset-2 ring-offset-white active:cursor-grabbing",
          sourceId === "tray"
            ? "min-h-[136px] flex-[0_0_calc((100%-0.5rem)/2)] max-[1300px]:min-h-[116px]"
            : "min-h-[180px] max-[1300px]:min-h-[132px]",
          isSelected && "ring-2 ring-[#1f7a7a]",
          dragging && isSelected && "opacity-55",
        )}
      >
        <button
          type="button"
          aria-label={`Select ${item.title}`}
          onClick={(event) =>
            handlers.current.handleMediaSelect(event, item, sourceId, sourceItems, index)
          }
          onDoubleClick={() => handlers.current.openMediaPreview(item.id, sourceId)}
          className="absolute inset-0 text-left"
        >
          <MediaPreview item={item} fit={sourceId === "tray" ? "cover" : "natural"} />
          {item.type === "video" && (
            <div className="absolute left-[50%] top-[50%] -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 justify-center p-2 rounded-full bg-black/55 text-white">
              <Play size={10} fill="currentColor" aria-hidden="true" />
              <span className="text-[10px] whitespace-nowrap">
                Open to play
              </span>
            </div>
          )}
          {isSelected && (
            <div className="media-selection-indicator absolute left-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#1f7a7a] text-white shadow-sm">
              <Check size={16} aria-hidden="true" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/72 via-black/10 to-transparent" />
        </button>

        {albumValidationStamp && (
          <div
            className={cn(
              "album-validation-stamp pointer-events-none absolute z-30 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-xl",
              albumValidationStamp === "keep" && "bg-[#1f7a7a]",
              albumValidationStamp === "delete" && "bg-[#9a3f34]",
              albumValidationStamp === "conflict" && "bg-[#d99a18]",
            )}
          >
            {albumValidationStamp === "keep" && (
              <Check size={28} strokeWidth={1} aria-hidden="true" />
            )}
            {albumValidationStamp === "delete" && (
              <X size={28} strokeWidth={1} aria-hidden="true" />
            )}
            {albumValidationStamp === "conflict" && (
              <AlertTriangle size={28} strokeWidth={1} aria-hidden="true" />
            )}
          </div>
        )}

        <div className="media-card-actions absolute right-3 top-3 z-20 flex gap-2">
          <button
            type="button"
            aria-label={`Open ${item.title}`}
            onClick={() => handlers.current.openMediaPreview(item.id, sourceId)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white lg:hidden"
          >
            <Play size={16} aria-hidden="true" />
          </button>
          {sourceId !== "tray" && (
            <button
              type="button"
              title="Return to tray"
              data-grid-action="true"
              onClick={() => handlers.current.removeFromSession(item.id)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/18 text-white shadow-sm backdrop-blur transition hover:bg-white/28"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
          {canRemoveUpload && (
            <button
              type="button"
              title="Remove uploaded media"
              data-grid-action="true"
              onClick={() => handlers.current.removeUploadedMedia(item.id)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/18 text-white shadow-sm backdrop-blur transition hover:bg-[#9a3f34]/75"
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex items-center gap-2 overflow-hidden">
          <div className="flex h-8 min-w-0 flex-1 items-center overflow-hidden rounded-full border border-white/20 bg-white/18 px-2 text-white shadow-sm backdrop-blur">
            <div className="flex w-full items-center justify-between gap-2">
              <span className="inline-flex items-center gap-0.5 text-[15px] drop-shadow">
                <Trash2 size={13} aria-hidden="true" />
                {counts.delete}
              </span>
              <div className="relative flex flex-1 items-center">
                <div className="flex w-1/2 justify-end overflow-hidden">
                  <div
                    className="h-3 rounded-l-full bg-[#ef6f5e]"
                    style={{ width: `${deletePercent}%` }}
                  />
                </div>
                <div className="absolute left-1/2 h-5 w-[1px] -translate-x-1/2 bg-white/65" />
                <div className="w-1/2 overflow-hidden">
                  <div
                    className="h-3 rounded-r-full bg-[#76c7b7]"
                    style={{ width: `${keepPercent}%` }}
                  />
                </div>
              </div>
              <span className="inline-flex items-center gap-0.5 text-[15px] drop-shadow">
                {counts.keep}
                <Check size={13} aria-hidden="true" />
              </span>
            </div>
          </div>
          <button
            type="button"
            data-grid-action="true"
            onClick={() => handlers.current.openMediaPreview(item.id, sourceId)}
            title="Open comments"
            className="pointer-events-auto flex h-8 shrink-0 items-center justify-center gap-0.5 rounded-full border border-white/20 bg-white/18 px-2 text-[15px] font-semibold text-white shadow-sm backdrop-blur transition hover:bg-white/28"
          >
            <MessageCircle size={17} aria-hidden="true" />
            {commentCount}
          </button>
        </div>
      </article>
    );
});
