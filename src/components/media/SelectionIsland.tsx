"use client";

import { CheckSquare, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SelectionIsland({ count, onClear, children, label = "Selected media actions", disabled = false, actionsClassName }: {
  count: number;
  onClear: () => void;
  children: ReactNode;
  label?: string;
  disabled?: boolean;
  actionsClassName?: string;
}) {
  return (
    <div role="region" aria-label={label} className="media-selection-bar fixed bottom-6 left-1/2 z-50 w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 rounded-2xl border border-white/80 bg-white/95 p-3 shadow-[0_12px_48px_-12px_rgba(32,33,36,0.3),0_0_0_1px_rgba(230,224,216,0.6)] backdrop-blur-xl sm:p-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-start">
          <div className="flex h-11 items-center gap-2 rounded-xl bg-[#edf5f2] px-3 text-sm font-semibold text-[#1f7a7a]">
            <CheckSquare size={17} aria-hidden="true" />
            <span className="whitespace-nowrap" aria-live="polite">{count} selected</span>
          </div>
          <button type="button" onClick={onClear} disabled={disabled} aria-label="Clear selection" title="Clear selection" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#8b9197] transition hover:bg-[#f4f1ec] hover:text-[#202124] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f7a7a] disabled:cursor-not-allowed disabled:opacity-50">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className={cn("grid min-w-0 flex-1 grid-cols-2 gap-2 border-t border-[#e6e0d8]/70 pt-3 sm:flex sm:items-center sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0", actionsClassName)}>
          {children}
        </div>
      </div>
    </div>
  );
}
