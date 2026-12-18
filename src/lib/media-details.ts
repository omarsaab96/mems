"use client";

import { useEffect, useState } from "react";
import type { Media } from "./entities";

// Shared, bounded metadata cache. Only mounted/visible previews request details.
const cache = new Map<string, Media>();
const listeners = new Map<string, Set<(media: Media) => void>>();
const pending = new Set<string>();
const inFlight = new Set<string>();
let scheduled = false;
let generation = 0;
let activeRequests = 0;
const maxEntries = 512;

export function clearMediaDetailsCache() {
  generation++;
  cache.clear();
  pending.clear();
}

function trimCache() {
  for (const id of cache.keys()) {
    if (cache.size <= maxEntries) break;
    if (!listeners.has(id)) cache.delete(id);
  }
}

function schedule() {
  if (scheduled || activeRequests >= 2 || !pending.size) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    const ids = [...pending].filter((id) => listeners.has(id) && !inFlight.has(id)).slice(0, 48);
    ids.forEach((id) => { pending.delete(id); inFlight.add(id); });
    if (!ids.length) { for (const id of pending) if (!listeners.has(id)) pending.delete(id); return; }
    const version = generation;
    activeRequests++;
    void fetch(`/api/media?ids=${ids.join(",")}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Media details unavailable");
        const data = await response.json() as { media: Media[] };
        if (version !== generation) return;
        data.media.forEach((media) => {
          cache.delete(media.id);
          cache.set(media.id, media);
          listeners.get(media.id)?.forEach((notify) => notify(media));
        });
        trimCache();
      })
      .catch(() => { /* Keep a lightweight placeholder; remounting retries. */ })
      .finally(() => {
        ids.forEach((id) => inFlight.delete(id));
        activeRequests--;
        schedule();
      });
    schedule();
  });
}

export function useMediaDetails(item: Media, enabled = true) {
  const [resolved, setResolved] = useState<Media | null>(null);
  useEffect(() => {
    if (item.url || !enabled) return;
    const callbacks = listeners.get(item.id) || new Set();
    callbacks.add(setResolved);
    listeners.set(item.id, callbacks);
    if (!cache.has(item.id)) { pending.add(item.id); schedule(); }
    return () => {
      callbacks.delete(setResolved);
      if (!callbacks.size) { listeners.delete(item.id); pending.delete(item.id); }
      trimCache();
    };
  }, [item.id, item.url, enabled]);
  if (!enabled && (item.thumbnailUrl || item.naturalThumbnailUrl)) return item;
  return item.url ? item : resolved?.id === item.id ? resolved : cache.get(item.id) || item;
}
