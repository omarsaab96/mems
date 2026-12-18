"use client";

import {
  Album,
  CalendarDays,
  Camera,
  Check,
  CircleDashed,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  FolderInput,
  ChevronDown,
  ImagePlus,
  Images,
  LayoutGrid,
  Video,
  Pencil,
  MessageCircle,
  Plus,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from "lucide-react";
import Image from "next/image";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type DragEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
} from "react";
import { MediaCard, type MediaCardHandlers } from "@/components/media/MediaCard";
import { VirtualMediaGrid } from "@/components/media/VirtualMediaGrid";
import { SelectionIsland } from "@/components/media/SelectionIsland";
import { SwipePreview } from "@/components/media/SwipePreview";
import { AlbumActions } from "@/components/albums/AlbumActions";
import { MediaPreview } from "@/components/media/MediaPreview";
import {
  type Media,
  type MediaComment,
  type UploadTask,
  type User,
  type VoteSession,
  type VoteValue,
} from "@/lib/entities";
import { refineGalleryLayout } from "@/lib/gallery-layout.mjs";
import { validateFolderMedia } from "@/lib/album-validation.mjs";
import { cn, formatDate } from "@/lib/utils";

type SelectionBox = {
  sourceId: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

type PreviewContext = {
  sourceId: string;
};

type AlbumValidationStatus = "keep" | "delete" | "conflict";


export function MediaVoting({
  currentUserId,
  allMedia,
  users,
  voteSessions,
  setActiveSessionId,
  unsortedMedia,
  uploadTasks,
  dismissUploadTask,
  isUploadDragActive,
  comments,
  commentDrafts,
  setCommentDrafts,
  vote,
  addComment,
  buildAlbumFromVotes,
  removeUploadedMedia,
  assignMediaToSessionBatch,
  removeMediaFromVoteSessions,
  removeVoteSession,
  renameVoteSession,
  onAddFolder,
  onUpload,
  partnerUserIds,
}: {
  currentUserId: string;
  allMedia: Media[];
  users: User[];
  voteMedia: Media[];
  voteSessions: VoteSession[];
  activeSessionId: string;
  setActiveSessionId: (sessionId: string) => void;
  unsortedMedia: Media[];
  uploadTasks: UploadTask[];
  dismissUploadTask: (id: string) => void;
  isUploadDragActive: boolean;
  comments: MediaComment[];
  commentDrafts: Record<string, string>;
  setCommentDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  vote: (mediaId: string, value: VoteValue) => Promise<void>;
  addComment: (mediaId: string) => void;
  buildAlbumFromVotes: (sessionId?: string) => Promise<void>;
  removeUploadedMedia: (mediaId: string) => void;
  assignMediaToSessionBatch: (mediaIds: string[], sessionId: string) => void;
  removeMediaFromVoteSessions: (mediaIds: string[]) => void;
  removeVoteSession: (sessionId: string) => void;
  renameVoteSession: (sessionId: string, title: string) => void;
  onAddFolder: () => void;
  onUpload: (files: FileList | null) => void;
  partnerUserIds: string[];
}) {
  const [requestedDetailSessionId, setDetailSessionId] = useState<
    string | null
  >(null);
  const detailSessionId = voteSessions.some(
    (session) => session.id === requestedDetailSessionId,
  )
    ? requestedDetailSessionId
    : null;
  const detailMediaVersion = voteSessions.find((session) => session.id === detailSessionId)?.mediaIds.join(",") || "";
  const [layoutRevision, setLayoutRevision] = useState(0);
  const [detailLayout, setDetailLayout] = useState<{ id: string; version: string; media: Array<Pick<Media, "id" | "aspectRatio" | "thumbnailUrl" | "naturalThumbnailUrl" | "previewUnavailable">>; error?: string } | null>(null);
  useEffect(() => {
    if (!detailSessionId) return;
    const controller = new AbortController();
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let initialLoad = true;
    const scheduleNext = () => { refreshTimer = setTimeout(() => { if (document.hidden) scheduleNext(); else void load(); }, 15000); };
    const load = async () => {
      try {
        const response = await fetch(`/api/folders/${detailSessionId}/layout`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Could not load gallery");
        const data = await response.json() as { media: Array<Pick<Media, "id" | "aspectRatio" | "thumbnailUrl" | "naturalThumbnailUrl" | "previewUnavailable">> };
        if (controller.signal.aborted) return;
        const preserveGeometry = !initialLoad;
        initialLoad = false;
        setDetailLayout((previous) => {
          const sameFolder = preserveGeometry && previous?.id === detailSessionId && previous.version === detailMediaVersion && !previous.error;
          if (sameFolder) {
            const media = refineGalleryLayout(previous.media, data.media);
            return media === previous.media ? previous : { id: detailSessionId, version: detailMediaVersion, media };
          }
          return { id: detailSessionId, version: detailMediaVersion, media: data.media };
        });
        if (data.media.some((item) => !item.naturalThumbnailUrl && item.thumbnailUrl)) {
          scheduleNext();
        }
      } catch (error) {
        if (!controller.signal.aborted) setDetailLayout((previous) => previous?.id === detailSessionId && !previous.error ? previous : { id: detailSessionId, version: detailMediaVersion, media: [], error: error instanceof Error ? error.message : "Could not load gallery" });
      }
    };
    void load();
    return () => { controller.abort(); clearTimeout(refreshTimer); };
  }, [detailSessionId, detailMediaVersion, layoutRevision]);
  const layoutReady = detailLayout?.id === detailSessionId && detailLayout.version === detailMediaVersion;
  const [folderFilter, setFolderFilter] = useState<{ folderId: string; value: "all" | "keep" | "delete" | "unvoted" } | null>(null);
  const activeFolderFilter = folderFilter?.folderId === detailSessionId ? folderFilter.value : "all";
  const filteredFolderIds = useMemo(() => {
    const session = voteSessions.find((item) => item.id === detailSessionId);
    if (!session || activeFolderFilter === "all") return null;
    const voted = new Set(session.votes.filter((item) => item.voterUserId === currentUserId && (activeFolderFilter === "unvoted" || item.value === activeFolderFilter)).map((item) => item.mediaId));
    return new Set(session.mediaIds.filter((id) => activeFolderFilter === "unvoted" ? !voted.has(id) : voted.has(id)));
  }, [voteSessions, detailSessionId, activeFolderFilter, currentUserId]);
  const [trayFilter, setTrayFilter] = useState<"all" | "photo" | "video">(
    "all",
  );
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null);
  const [previewContext, setPreviewContext] = useState<PreviewContext>({
    sourceId: "tray",
  });
  const [selectedMediaIds, setSelectedMediaIds] = useState<Set<string>>(
    new Set(),
  );
  const [isSavingSelectedVotes, setIsSavingSelectedVotes] = useState(false);
  const [selectedVoteError, setSelectedVoteError] = useState<string | null>(null);

  async function voteSelected(value: VoteValue) {
    if (isSavingSelectedVotes || selectedMediaIds.size === 0) return;
    const ids = Array.from(selectedMediaIds);
    setIsSavingSelectedVotes(true);
    setSelectedVoteError(null);
    try {
      // Each response contains the full folder state, so save in order.
      for (const mediaId of ids) await vote(mediaId, value);
      setSelectedMediaIds((current) => {
        const remaining = new Set(current);
        ids.forEach((id) => remaining.delete(id));
        return remaining;
      });
    } catch (error) {
      setSelectedVoteError(error instanceof Error ? error.message : "Could not save votes. Please try again.");
    } finally {
      setIsSavingSelectedVotes(false);
    }
  }
  const [lastSelectionContext, setLastSelectionContext] = useState<{
    sourceId: string;
    index: number;
  } | null>(null);
  const [isMediaDragging, setIsMediaDragging] = useState(false);
  const [selectionBox, setSelectionBox] = useState<SelectionBox | null>(null);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(
    null,
  );
  const [renameDraft, setRenameDraft] = useState("");
  const [validatingAlbumSessionIds, setValidatingAlbumSessionIds] = useState<
    Record<string, boolean>
  >({});
  const [albumValidationStamps, setAlbumValidationStamps] = useState<
    Record<string, Record<string, AlbumValidationStatus>>
  >({});
  const [albumValidationMessages, setAlbumValidationMessages] = useState<
    Record<string, string>
  >({});
  const [albumConfirmationTimers, setAlbumConfirmationTimers] = useState<
    Record<string, number>
  >({});
  const [confirmingAlbumSessionId, setConfirmingAlbumSessionId] = useState<
    string | null
  >(null);
  const selectedMedia =
    allMedia.find((item) => item.id === selectedMediaId) ?? null;
  const confirmingAlbumSession =
    voteSessions.find((session) => session.id === confirmingAlbumSessionId) ??
    null;
  const mediaById = useMemo(
    () => new Map(allMedia.map((item) => [item.id, item])),
    [allMedia],
  );
  const voteCountsByMediaId = useMemo(() => {
    const counts = new Map<string, { keep: number; delete: number }>();

    voteSessions.forEach((session) => {
      session.votes.forEach((voteItem) => {
        const current = counts.get(voteItem.mediaId) ?? { keep: 0, delete: 0 };
        counts.set(voteItem.mediaId, {
          ...current,
          [voteItem.value]: current[voteItem.value] + 1,
        });
      });
    });

    return counts;
  }, [voteSessions]);
  const folderVoteCounts = useMemo(() => new Map(voteSessions.map((session) => {
    const mediaIds = new Set(session.mediaIds.filter((id) => mediaById.has(id)));
    const keep = new Set<string>();
    const deleted = new Set<string>();
    for (const item of session.votes) {
      if (item.voterUserId !== currentUserId || !mediaIds.has(item.mediaId)) continue;
      if (item.value === "keep") keep.add(item.mediaId);
      else if (item.value === "delete") deleted.add(item.mediaId);
    }
    const voted = new Set([...keep, ...deleted]);
    return [session.id, { keep: keep.size, deleted: deleted.size, unvoted: mediaIds.size - voted.size }] as const;
  })), [voteSessions, mediaById, currentUserId]);
  const commentsByMediaId = useMemo(() => {
    const grouped = new Map<string, MediaComment[]>();

    comments.forEach((comment) => {
      const existing = grouped.get(comment.mediaId);
      if (existing) existing.push(comment);
      else grouped.set(comment.mediaId, [comment]);
    });

    return grouped;
  }, [comments]);
  const selectedCounts = selectedMedia
    ? (voteCountsByMediaId.get(selectedMedia.id) ?? { keep: 0, delete: 0 })
    : { keep: 0, delete: 0 };
  const selectedComments = selectedMedia
    ? (commentsByMediaId.get(selectedMedia.id) ?? [])
    : [];
  const selectionContainerRefs = useRef(new Map<string, HTMLDivElement>());
  const mediaItemRefs = useRef(new Map<string, HTMLElement>());
  const dropTargetRefs = useRef(new Map<string, HTMLElement>());
  const draggingMediaIdsRef = useRef<string[]>([]);
  const dragOverTargetIdRef = useRef<string | null>(null);
  const dragGhostRef = useRef<HTMLDivElement | null>(null);
  const dragGhostCountRef = useRef<HTMLDivElement | null>(null);
  const dragGhostLabelRef = useRef<HTMLDivElement | null>(null);
  const albumValidationMessageTimeoutRefs = useRef<Record<string, number>>({});
  const albumConfirmationTimeoutRefs = useRef<Record<string, number>>({});
  const selectionDragStartRef = useRef<{
    sourceId: string;
    sourceItems: Media[];
    clientX: number;
    clientY: number;
    containerLeft: number;
    containerTop: number;
    addToSelection: boolean;
    baseSelection: Set<string>;
    bounds: Map<string, DOMRect>;
  } | null>(null);
  const selectionFrameRef = useRef(0);
  const pointerPositionRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const isBoxSelectingRef = useRef(false);
  useEffect(() => {
    const validationTimeouts = albumValidationMessageTimeoutRefs.current;
    const confirmationTimeouts = albumConfirmationTimeoutRefs.current;
    return () => {
      cancelAnimationFrame(selectionFrameRef.current);
      Object.values(validationTimeouts).forEach(clearTimeout);
      Object.values(confirmationTimeouts).forEach(clearTimeout);
    };
  }, []);
  const hasSelection = selectedMediaIds.size > 0;
  const filteredTrayMedia = useMemo(
    () =>
      unsortedMedia.filter(
        (item) => trayFilter === "all" || item.type === trayFilter,
      ),
    [unsortedMedia, trayFilter],
  );
  const filteredUploadTasks = uploadTasks.filter(
    (task) => trayFilter === "all" || task.type === trayFilter,
  );

  const overallUploadProgress = uploadTasks.length
    ? Math.round(
        uploadTasks.reduce(
          (total, task) =>
            total + (task.status === "error" ? 100 : task.progress),
          0,
        ) / uploadTasks.length,
      )
    : 0;

  useEffect(() => {
    const ghost = document.createElement("div");
    ghost.className =
      "fixed left-[-9999px] top-[-9999px] flex items-center gap-2 rounded-xl border border-[#1f7a7a] bg-white px-3 py-2 text-sm font-semibold text-[#202124] shadow-2xl";

    const count = document.createElement("div");
    count.style.width = "34px";
    count.style.height = "34px";
    count.style.borderRadius = "6px";
    count.style.overflow = "hidden";
    count.style.background = "#f4f1ec";
    count.style.display = "flex";
    count.style.alignItems = "center";
    count.style.justifyContent = "center";
    count.style.color = "#1f7a7a";
    count.style.fontWeight = "700";

    const label = document.createElement("div");
    ghost.append(count, label);
    document.body.appendChild(ghost);
    dragGhostRef.current = ghost;
    dragGhostCountRef.current = count;
    dragGhostLabelRef.current = label;

    return () => {
      ghost.remove();
      dragGhostRef.current = null;
      dragGhostCountRef.current = null;
      dragGhostLabelRef.current = null;
    };
  }, []);
  const previewItems = useMemo(() => {
    if (previewContext.sourceId === "tray") return filteredTrayMedia;

    const session = voteSessions.find(
      (item) => item.id === previewContext.sourceId,
    );
    if (!session) return allMedia;

    return session.mediaIds.flatMap((mediaId) => {
      const item = mediaById.get(mediaId);
      return item && (session.id !== detailSessionId || !filteredFolderIds || filteredFolderIds.has(mediaId)) ? [item] : [];
    });
  }, [
    allMedia,
    mediaById,
    previewContext.sourceId,
    filteredTrayMedia,
    detailSessionId,
    filteredFolderIds,
    voteSessions,
  ]);
  const selectedPreviewIndex = selectedMedia
    ? previewItems.findIndex((item) => item.id === selectedMedia.id)
    : -1;
  const canNavigatePreview =
    selectedPreviewIndex >= 0 && previewItems.length > 1;

  useEffect(() => {
    if (!selectedMedia || !canNavigatePreview) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        showPreviousPreview();
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        showNextPreview();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  useEffect(() => {
    if (!Object.values(albumConfirmationTimers).some((seconds) => seconds > 0))
      return;

    const intervalId = window.setInterval(() => {
      setAlbumConfirmationTimers((timers) => {
        const next: Record<string, number> = {};

        Object.entries(timers).forEach(([sessionId, seconds]) => {
          const remaining = seconds - 1;
          if (remaining > 0) next[sessionId] = remaining;
        });

        return next;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [albumConfirmationTimers]);

  const mediaBySessionId = useMemo(() => {
    const descriptors = new Map(detailLayout?.media.map((item) => [item.id, item]) || []);
    return new Map(voteSessions.map((session) => [session.id, session.mediaIds.flatMap((id) => {
      const item = mediaById.get(id);
      if (!item) return [];
      const descriptor = detailLayout?.id === session.id ? descriptors.get(id) : undefined;
      return [descriptor ? { ...item, ...descriptor } : item];
    })]));
  }, [voteSessions, mediaById, detailLayout]);
  function sessionMedia(session: VoteSession) { return mediaBySessionId.get(session.id) || []; }

  function openMediaPreview(mediaId: string, sourceId: string) {
    setPreviewContext({ sourceId });
    setSelectedMediaId(mediaId);
  }

  function showPreviewByOffset(offset: number) {
    if (!canNavigatePreview) return;

    const nextIndex =
      (selectedPreviewIndex + offset + previewItems.length) %
      previewItems.length;
    setSelectedMediaId(previewItems[nextIndex].id);
  }

  function showPreviousPreview() {
    showPreviewByOffset(-1);
  }

  function showNextPreview() {
    showPreviewByOffset(1);
  }

  function showAlbumValidationMessage(sessionId: string, message: string) {
    const currentTimeout = albumValidationMessageTimeoutRefs.current[sessionId];
    if (currentTimeout) {
      window.clearTimeout(currentTimeout);
    }

    setAlbumValidationMessages((messages) => ({
      ...messages,
      [sessionId]: message,
    }));
    albumValidationMessageTimeoutRefs.current[sessionId] = window.setTimeout(
      () => {
        setAlbumValidationMessages((messages) => {
          const next = { ...messages };
          delete next[sessionId];
          return next;
        });
        delete albumValidationMessageTimeoutRefs.current[sessionId];
      },
      3000,
    );
  }

  function resetAlbumValidation(sessionId: string) {
    const messageTimeout = albumValidationMessageTimeoutRefs.current[sessionId];
    if (messageTimeout) {
      window.clearTimeout(messageTimeout);
      delete albumValidationMessageTimeoutRefs.current[sessionId];
    }

    const confirmationTimeout = albumConfirmationTimeoutRefs.current[sessionId];
    if (confirmationTimeout) {
      window.clearTimeout(confirmationTimeout);
      delete albumConfirmationTimeoutRefs.current[sessionId];
    }

    setAlbumValidationStamps((stamps) => {
      const next = { ...stamps };
      delete next[sessionId];
      return next;
    });
    setAlbumValidationMessages((messages) => {
      const next = { ...messages };
      delete next[sessionId];
      return next;
    });
    setAlbumConfirmationTimers((timers) => {
      const next = { ...timers };
      delete next[sessionId];
      return next;
    });
    setConfirmingAlbumSessionId((current) =>
      current === sessionId ? null : current,
    );
  }

  function startAlbumConfirmation(sessionId: string) {
    const existingTimeout = albumConfirmationTimeoutRefs.current[sessionId];
    if (existingTimeout) window.clearTimeout(existingTimeout);

    setAlbumConfirmationTimers((timers) => ({ ...timers, [sessionId]: 30 }));
    albumConfirmationTimeoutRefs.current[sessionId] = window.setTimeout(() => {
      resetAlbumValidation(sessionId);
    }, 30000);
  }

  async function confirmAlbumCreation(sessionId: string) {
    setConfirmingAlbumSessionId(null);
    const confirmationTimeout = albumConfirmationTimeoutRefs.current[sessionId];
    if (confirmationTimeout) {
      window.clearTimeout(confirmationTimeout);
      delete albumConfirmationTimeoutRefs.current[sessionId];
    }
    try {
      await buildAlbumFromVotes(sessionId);
    } catch (error) {
      showAlbumValidationMessage(
        sessionId,
        error instanceof Error ? error.message : "Failed to create album",
      );
      setAlbumConfirmationTimers((timers) => {
        const next = { ...timers };
        delete next[sessionId];
        return next;
      });
    }
  }

  function handleAlbumButtonClick(session: VoteSession, items: Media[]) {
    if (albumConfirmationTimers[session.id]) {
      setConfirmingAlbumSessionId(session.id);
      return;
    }

    void validateAndBuildAlbum(session, items);
  }

  function validateAndBuildAlbum(session: VoteSession, items: Media[]) {
    if (validatingAlbumSessionIds[session.id]) return;

    setSelectedMediaIds(new Set());
    setActiveSessionId(session.id);
    setAlbumValidationStamps((stamps) => ({ ...stamps, [session.id]: {} }));
    setAlbumValidationMessages((messages) => {
      const next = { ...messages };
      delete next[session.id];
      return next;
    });
    setValidatingAlbumSessionIds((sessions) => ({
      ...sessions,
      [session.id]: true,
    }));

    const { stamps, hasConflict } = validateFolderMedia(items.map((item) => item.id), session.votes, partnerUserIds);
    setAlbumValidationStamps((current) => ({ ...current, [session.id]: stamps as Record<string, AlbumValidationStatus> }));
    if (hasConflict) {
      showAlbumValidationMessage(
        session.id,
        "Resolve all yellow items before creating an album. Both partners must vote and agree.",
      );
      setValidatingAlbumSessionIds((sessions) => ({
        ...sessions,
        [session.id]: false,
      }));
      return;
    }

    setValidatingAlbumSessionIds((sessions) => ({
      ...sessions,
      [session.id]: false,
    }));
    startAlbumConfirmation(session.id);
  }

  function startRename(session: VoteSession) {
    setRenamingSessionId(session.id);
    setRenameDraft(session.title);
  }

  function finishRename() {
    if (!renamingSessionId) return;
    renameVoteSession(renamingSessionId, renameDraft);
    setRenamingSessionId(null);
    setRenameDraft("");
  }

  function cancelRename() {
    setRenamingSessionId(null);
    setRenameDraft("");
  }

  function handleMediaSelect(
    event: MouseEvent,
    item: Media,
    sourceId: string,
    sourceItems: Media[],
    index: number,
  ) {
    if (isBoxSelectingRef.current) return;

    setSelectedMediaIds((current) => {
      if (event.shiftKey && lastSelectionContext?.sourceId === sourceId) {
        const start = Math.min(lastSelectionContext.index, index);
        const end = Math.max(lastSelectionContext.index, index);
        return new Set(
          sourceItems.slice(start, end + 1).map((mediaItem) => mediaItem.id),
        );
      }

      if (
        event.ctrlKey ||
        event.metaKey ||
        window.matchMedia("(pointer: coarse)").matches
      ) {
        const next = new Set(current);
        if (next.has(item.id)) {
          next.delete(item.id);
        } else {
          next.add(item.id);
        }
        return next;
      }

      return new Set([item.id]);
    });
    setLastSelectionContext({ sourceId, index });
  }

  function startMediaDrag(event: DragEvent, item: Media) {
    if (isBoxSelectingRef.current) {
      event.preventDefault();
      return;
    }

    const ids = selectedMediaIds.has(item.id)
      ? Array.from(selectedMediaIds)
      : [item.id];
    draggingMediaIdsRef.current = ids;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", ids.join(","));

    if (dragGhostCountRef.current)
      dragGhostCountRef.current.textContent = String(ids.length);
    if (dragGhostLabelRef.current) {
      dragGhostLabelRef.current.textContent =
        ids.length === 1 ? item.title : `${ids.length} media selected`;
    }
    if (dragGhostRef.current)
      event.dataTransfer.setDragImage(dragGhostRef.current, 24, 24);
    window.setTimeout(() => setIsMediaDragging(true), 0);
  }

  function finishMediaDrag() {
    draggingMediaIdsRef.current = [];
    setDragOverTarget(null);
    setIsMediaDragging(false);
  }

  function getDroppedMediaIds(event: DragEvent) {
    const ids = draggingMediaIdsRef.current.length
      ? draggingMediaIdsRef.current
      : event.dataTransfer.getData("text/plain").split(",").filter(Boolean);
    return Array.from(new Set(ids));
  }

  function dropIntoSession(event: DragEvent, sessionId: string) {
    event.preventDefault();
    const ids = getDroppedMediaIds(event);
    if (!ids.length) return;
    assignMediaToSessionBatch(ids, sessionId);
    setActiveSessionId(sessionId);
    setSelectedMediaIds(new Set(ids));
    finishMediaDrag();
  }

  function dropIntoTray(event: DragEvent) {
    event.preventDefault();
    const ids = getDroppedMediaIds(event);
    if (!ids.length) return;
    removeMediaFromVoteSessions(ids);
    setSelectedMediaIds(new Set(ids));
    finishMediaDrag();
  }

  function setDragOverTarget(targetId: string | null) {
    if (dragOverTargetIdRef.current === targetId) return;
    if (dragOverTargetIdRef.current) {
      dropTargetRefs.current
        .get(dragOverTargetIdRef.current)
        ?.classList.remove("media-drop-target-active");
    }
    dragOverTargetIdRef.current = targetId;
    if (targetId) {
      dropTargetRefs.current
        .get(targetId)
        ?.classList.add("media-drop-target-active");
    }
  }

  function handleDragEnter(event: DragEvent, targetId: string) {
    event.preventDefault();
    setDragOverTarget(targetId);
  }

  function handleDragOver(event: DragEvent, targetId: string) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDragOverTarget(targetId);
  }

  function handleDragLeave(event: DragEvent, targetId: string) {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && event.currentTarget.contains(nextTarget)) return;
    if (dragOverTargetIdRef.current === targetId) setDragOverTarget(null);
  }

  function beginSelectionBox(
    event: ReactPointerEvent<HTMLDivElement>,
    sourceId: string,
    sourceItems: Media[],
  ) {
    if (event.pointerType === "touch" || event.button !== 0) return;
    if ((event.target as Element).closest("[data-grid-action='true']")) return;

    const mediaCard = (event.target as Element).closest("[data-media-id]");
    if (mediaCard) return;

    const container = selectionContainerRefs.current.get(sourceId);
    if (!container) return;

    const bounds = container.getBoundingClientRect();
    selectionDragStartRef.current = {
      sourceId,
      sourceItems,
      clientX: event.clientX,
      clientY: event.clientY,
      containerLeft: bounds.left,
      containerTop: bounds.top,
      addToSelection: event.ctrlKey || event.metaKey,
      baseSelection: new Set(selectedMediaIds),
      bounds: new Map(sourceItems.flatMap((item) => {
        const node = mediaItemRefs.current.get(item.id);
        return node ? [[item.id, node.getBoundingClientRect()] as const] : [];
      })),
    };
    isBoxSelectingRef.current = false;
  }

  function moveSelectionBox(event: ReactPointerEvent<HTMLDivElement>) {
    if (!selectionDragStartRef.current) return;
    event.preventDefault();
    pointerPositionRef.current = { clientX: event.clientX, clientY: event.clientY };
    if (!selectionFrameRef.current) selectionFrameRef.current = requestAnimationFrame(() => {
      selectionFrameRef.current = 0;
      if (pointerPositionRef.current) updateSelectionBox(pointerPositionRef.current);
    });
  }

  function updateSelectionBox(event: { clientX: number; clientY: number }) {
    const start = selectionDragStartRef.current;
    if (!start) return;

    const movedX = Math.abs(event.clientX - start.clientX);
    const movedY = Math.abs(event.clientY - start.clientY);
    if (movedX < 6 && movedY < 6) return;

    isBoxSelectingRef.current = true;

    const left = Math.min(start.clientX, event.clientX);
    const right = Math.max(start.clientX, event.clientX);
    const top = Math.min(start.clientY, event.clientY);
    const bottom = Math.max(start.clientY, event.clientY);

    setSelectionBox({
      sourceId: start.sourceId,
      left: left - start.containerLeft,
      top: top - start.containerTop,
      width: right - left,
      height: bottom - top,
    });

    const next = start.addToSelection
      ? new Set(start.baseSelection)
      : new Set<string>();
    start.sourceItems.forEach((item) => {
      const rect = start.bounds.get(item.id);
      if (!rect) return;
      const intersects =
        rect.left <= right &&
        rect.right >= left &&
        rect.top <= bottom &&
        rect.bottom >= top;
      if (intersects) next.add(item.id);
    });
    setSelectedMediaIds(next);
  }

  function endSelectionBox() {
    if (selectionFrameRef.current && pointerPositionRef.current) updateSelectionBox(pointerPositionRef.current);
    cancelAnimationFrame(selectionFrameRef.current);
    selectionFrameRef.current = 0;
    pointerPositionRef.current = null;
    selectionDragStartRef.current = null;
    setSelectionBox(null);
    window.setTimeout(() => {
      isBoxSelectingRef.current = false;
    }, 0);
  }

  function removeFromSession(mediaId: string) {
    removeMediaFromVoteSessions([mediaId]);
    setSelectedMediaIds((current) => {
      const next = new Set(current);
      next.delete(mediaId);
      return next;
    });
  }

  function renderUploadTaskTile(task: UploadTask) {
    const progress = task.status === "error" ? 100 : task.progress;

    return (
      <article
        key={task.id}
        className="relative aspect-square min-h-[136px] flex-[0_0_calc((100%-0.5rem)/2)] overflow-hidden rounded-xl bg-[#f4f1ec] max-[1300px]:min-h-[116px]"
      >
        {task.type === "video" ? <div className="flex h-full w-full items-center justify-center"><Video size={28} aria-hidden="true" /></div> : task.previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={task.previewUrl} alt={task.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : null}
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/48 p-3 text-center text-white backdrop-blur-[2px]">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(${task.status === "error" ? "#ef6f5e" : "#76c7b7"} ${progress * 3.6}deg, rgba(255,255,255,0.24) 0deg)`,
            }}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/62 text-sm font-semibold">
              {task.status === "error" ? "!" : task.status === "queued" ? "Queued" : `${task.progress}%`}
            </div>
          </div>
          <p className="mt-2 w-full truncate text-xs font-semibold drop-shadow">
            {task.status === "processing" ? "Processing..." : task.status === "uploading" ? "Uploading..." : ""}
          </p>
          {task.status === "error" && task.error && (
            <p className="mt-1 line-clamp-2 text-[11px] font-medium text-[#ffd8d1]">
              {task.error}
            </p>
          )}
        </div>
        {task.status === "error" && <button type="button" aria-label={`Dismiss failed upload ${task.name}`} onClick={() => dismissUploadTask(task.id)} className="absolute right-2 top-2 z-30 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"><X size={16} aria-hidden="true" /></button>}
      </article>
    );
  }

  const cardHandlers = useRef<MediaCardHandlers>({ startMediaDrag, finishMediaDrag, handleMediaSelect, openMediaPreview, removeFromSession, removeUploadedMedia });
  useLayoutEffect(() => { cardHandlers.current = { startMediaDrag, finishMediaDrag, handleMediaSelect, openMediaPreview, removeFromSession, removeUploadedMedia }; });

  function renderMediaCard(item: Media, sourceId: string, sourceItems: Media[], index: number) {
    const counts = voteCountsByMediaId.get(item.id);
    return <MediaCard key={item.id} item={item} sourceId={sourceId} sourceItems={sourceItems} index={index}
      keep={counts?.keep || 0} deleted={counts?.delete || 0} commentCount={commentsByMediaId.get(item.id)?.length || 0}
      isSelected={selectedMediaIds.has(item.id)} dragging={isMediaDragging && selectedMediaIds.has(item.id)}
      canRemoveUpload={sourceId === "tray" && item.uploadedByUserId === currentUserId}
      albumValidationStamp={sourceId === "tray" ? undefined : albumValidationStamps[sourceId]?.[item.id]}
      itemRefs={mediaItemRefs} handlers={cardHandlers} />;
  }

  return (
    <>
      {isUploadDragActive && (
        <div className="pointer-events-none fixed inset-x-4 bottom-6 top-6 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-[#1f7a7a] bg-[#e3f1ed]/82 text-center shadow-2xl shadow-[#202124]/18 backdrop-blur-sm">
          <div className="rounded-xl px-5 py-4">
            <ImagePlus
              className="media-empty-icon mx-auto text-[#1f7a7a]"
              size={34}
              aria-hidden="true"
            />
            <p className="mt-3 text-lg font-semibold text-[#202124]">
              Drop media to upload
            </p>
            <p className="mt-1 text-sm text-[#6b7177]">
              Images and videos will appear in the tray.
            </p>
          </div>
        </div>
      )}

      <div
        className={cn(
          "grid min-w-0 gap-5",
          (unsortedMedia.length > 0 || uploadTasks.length > 0) &&
            "lg:grid-cols-[minmax(0,1fr)_360px] max-[1300px]:lg:grid-cols-[minmax(0,1fr)_320px]",
          isMediaDragging && "select-none",
        )}
      >
        <section className="min-w-0 space-y-5">
          <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-medium text-[#6b7177]">
                Couple workspace
              </p>
              <h2 className="text-3xl font-semibold tracking-normal max-[1300px]:text-2xl">
                Media voting
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onAddFolder}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#d8d0c6] bg-white px-4 text-sm font-semibold text-[#202124] shadow-sm transition hover:bg-[#f4f1ec] max-[1300px]:h-10 max-[1300px]:px-3"
              >
                <FolderPlus size={17} aria-hidden="true" />
                New folder
              </button>
              <label className="hidden lg:inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1f7a7a] px-4 text-sm font-semibold text-white shadow-sm max-[1300px]:h-10 max-[1300px]:px-3">
                <Upload size={17} aria-hidden="true" />
                Upload media
                <input
                  className="sr-only"
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={(event) => onUpload(event.target.files)}
                />
              </label>
            </div>
          </header>

          {/*<div className="rounded-xl border border-[#e6e0d8] bg-white p-5 shadow-sm">
          <div>
            <div>
              <h3 className="text-2xl font-semibold tracking-normal">Folders</h3>
              <p className="mt-1 flex items-center gap-2 text-sm text-[#6b7177]">
                <MousePointer2 size={14} aria-hidden="true" />
                Select one or many media, then drag them between folders or back to the tray.
              </p>
            </div>
          </div>
        </div>*/}

          {!voteSessions.length && (
            <div className="flex min-h-[420px] items-center justify-center rounded-xl border border-dashed border-[#d8d0c6] bg-white p-8 text-center">
              <div>
                <ImagePlus
                  className="media-empty-icon mx-auto text-[#ef6f5e]"
                  size={34}
                  aria-hidden="true"
                />
                <h3 className="mt-4 text-xl font-semibold">
                  {unsortedMedia.length
                    ? "Create a folder to sort uploaded media"
                    : "Upload media to start voting"}
                </h3>
                <p className="mt-2 max-w-md text-xs leading-6 text-[#6b7177]">
                  {unsortedMedia.length
                    ? "Your uploaded media is waiting in the tray. Create folders, then drag media into each to sort them."
                    : "Upload, sort, group, order your media and vote on what to keep or delete."}
                </p>
              </div>
            </div>
          )}

          {detailSessionId && (
            <button
              type="button"
              onClick={() => setDetailSessionId(null)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[#1f7a7a]"
            >
              <ChevronLeft size={20} aria-hidden="true" />
              All folders
            </button>
          )}
          <div
            className={
              detailSessionId
                ? "min-w-0"
                : "@container flex min-w-0 flex-wrap items-stretch gap-5"
            }
          >
            {voteSessions.filter((session) => !detailSessionId || session.id === detailSessionId).map((session) => {
              const allItems = sessionMedia(session);
              const items = detailSessionId === session.id && filteredFolderIds ? allItems.filter((item) => filteredFolderIds.has(item.id)) : allItems;
              const voteSummary = folderVoteCounts.get(session.id);

              const isDetail = detailSessionId === session.id;
              const isValidatingAlbum = Boolean(
                validatingAlbumSessionIds[session.id],
              );
              const albumValidationMessage =
                albumValidationMessages[session.id];
              const albumConfirmationTimer =
                albumConfirmationTimers[session.id];

              return (
                <section
                  key={session.id}
                  ref={(node) => {
                    if (node) {
                      dropTargetRefs.current.set(session.id, node);
                    } else {
                      dropTargetRefs.current.delete(session.id);
                    }
                  }}
                  onClick={() => {
                    setActiveSessionId(session.id);
                    setDetailSessionId(session.id);
                  }}
                  onDragEnter={(event) => handleDragEnter(event, session.id)}
                  onDragOver={(event) => handleDragOver(event, session.id)}
                  onDragLeave={(event) => handleDragLeave(event, session.id)}
                  onDrop={(event) => dropIntoSession(event, session.id)}
                  className={cn(
                    "relative min-w-0 rounded-xl border border-[#e6e0d8] bg-white p-4 shadow-sm transition sm:p-5",
                    detailSessionId
                      ? isDetail
                        ? "w-full"
                        : "hidden"
                      : "w-full shrink-0 grow-0 cursor-pointer @min-[780px]:w-[calc((100%-1.25rem)/2)] @min-[1180px]:w-[calc((100%-2.5rem)/3)] @min-[1500px]:w-[calc((100%-3.75rem)/4)]",
                  )}
                >
                  <header className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        {renamingSessionId === session.id ? (
                          <input
                            value={renameDraft}
                            onChange={(event) =>
                              setRenameDraft(event.target.value)
                            }
                            onBlur={finishRename}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                finishRename();
                              }
                              if (event.key === "Escape") {
                                event.preventDefault();
                                cancelRename();
                              }
                            }}
                            autoFocus
                            className="w-full min-w-0 rounded-xl border border-[#1f7a7a] bg-white px-2 py-1 text-xl font-semibold tracking-normal outline-none max-[1300px]:text-lg"
                            aria-label="Folder name"
                          />
                        ) : (
                          <h3 className="text-xl md:text-2xl font-semibold whitespace-nowrap overflow-hidden text-ellipsis">
                            {session.title}
                          </h3>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs leading-6">
                        {([
                          { value: "all", count: allItems.length, Icon: Camera, color: "text-[#6b7177]", label: "All media" },
                          { value: "keep", count: voteSummary?.keep || 0, Icon: Check, color: "text-emerald-700", label: "Media you voted to keep" },
                          { value: "delete", count: voteSummary?.deleted || 0, Icon: Trash2, color: "text-red-600", label: "Media you voted to delete" },
                          { value: "unvoted", count: voteSummary?.unvoted || 0, Icon: CircleDashed, color: "text-amber-700", label: "Media you have not voted on yet" },
                        ] as const).map(({ value, count, Icon, color, label }) => isDetail ? (
                          <button key={value} type="button" aria-pressed={activeFolderFilter === value} aria-label={`${label}: ${count}`} title={label}
                            className={cn("inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition hover:bg-[#f4f1ec] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f7a7a]", color, activeFolderFilter === value && "bg-[#f4f1ec] ring-1 ring-[#d8d0c6]")}
                            onClick={(event) => {
                              event.stopPropagation();
                              setFolderFilter({ folderId: session.id, value });
                              setSelectedMediaIds(new Set());
                            }}>
                            <Icon size={14} aria-hidden="true" /><span>{count}</span>
                          </button>
                        ) : (
                          <span key={value} className={cn("inline-flex items-center gap-1 font-medium", color)} title={label} aria-label={`${label}: ${count}`}>
                            <Icon size={14} aria-hidden="true" /><span>{count}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div
                      className="shrink-0"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {!isDetail ? (
                        // <button
                        //   type="button"
                        //   aria-label={`Open ${session.title}`}
                        //   onClick={() => {
                        //     setActiveSessionId(session.id);
                        //     setDetailSessionId(session.id);
                        //   }}
                        //   className="flex h-11 w-11 items-center justify-center rounded-full text-[#5f666d] hover:bg-[#f4f1ec]"
                        // >
                          <ChevronRight
                            size={24}
                            color="#5f666d"
                            aria-hidden="true"
                            className="mt-1"
                          />
                        // </button>
                      ) : (
                        <AlbumActions
                          title={session.title}
                          actions={[
                            {
                              label: "Edit folder",
                              icon: Pencil,
                              onSelect: () => startRename(session),
                            },
                            {
                              label: isValidatingAlbum
                                ? "Validating..."
                                : albumConfirmationTimer
                                  ? `Confirm album (${albumConfirmationTimer}s)`
                                  : "Create album",
                              icon: Album,
                              disabled: isValidatingAlbum,
                              onSelect: () =>
                                handleAlbumButtonClick(session, items),
                            },
                            {
                              label: "Remove folder",
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => {
                                removeVoteSession(session.id);
                                setDetailSessionId(null);
                              },
                            },
                          ]}
                        />
                      )}
                    </div>
                  </header>
                  {(isValidatingAlbum || albumConfirmationTimer) && (
                    <p
                      role="status"
                      className="mt-2 text-sm font-semibold text-[#1f7a7a]"
                    >
                      {isValidatingAlbum
                        ? "Checking partner votes..."
                        : `Ready to create. Open folder actions to confirm (${albumConfirmationTimer}s).`}
                    </p>
                  )}

                  {albumValidationMessage && (
                    <p className="absolute right-5 top-20 z-30 max-w-sm rounded-xl border border-[#ead19b] bg-[#fff8e6] p-3 text-sm font-semibold text-[#8a650e] shadow-lg">
                      {albumValidationMessage}
                    </p>
                  )}

                  {!isDetail ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {items.slice(0, 4).map((item) => (
                        <span
                          key={item.id}
                          className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-lg bg-[#f4f1ec]"
                        >
                          <MediaPreview item={item} fit="cover" />
                        </span>
                      ))}
                      {items.length > 4 && (
                        <span
                          aria-label={`${items.length - 4} more media items`}
                          className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-lg bg-[#f4f1ec] text-sm font-semibold text-[#5f666d]"
                        >
                          {items.length - 4}+
                        </span>
                      )}
                      {!items.length && (
                        <span className="text-sm text-[#6b7177]">
                          Drop media here to build this folder.
                        </span>
                      )}
                    </div>
                  ) : !layoutReady || detailLayout?.error ? (
                    <div className="mt-5 flex min-h-[240px] items-center justify-center gap-3 rounded-xl bg-[#f4f1ec] text-sm text-[#6b7177]" role="status">
                      {detailLayout?.error ? <><span>{detailLayout.error}</span><button type="button" onClick={(event) => { event.stopPropagation(); setLayoutRevision((revision) => revision + 1); }} className="font-semibold text-[#1f7a7a]">Retry</button></> : "Loading gallery..."}
                    </div>
                  ) : items.length ? (
                    <div>
                      <div
                        ref={(node) => {
                          if (node) {
                            selectionContainerRefs.current.set(
                              session.id,
                              node,
                            );
                          } else {
                            selectionContainerRefs.current.delete(session.id);
                          }
                        }}
                        className="relative mt-5 max-[1300px]:mt-4"
                        onPointerDown={(event) =>
                          beginSelectionBox(event, session.id, items)
                        }
                        onPointerMove={moveSelectionBox}
                        onPointerUp={endSelectionBox}
                        onPointerCancel={endSelectionBox}
                      >
                        <VirtualMediaGrid items={items} masonry minTileWidth={180} renderItem={(item, index) => renderMediaCard(item, session.id, items, index)} />
                        {selectionBox?.sourceId === session.id && (
                          <div
                            className="pointer-events-none absolute z-30 border border-[#1f7a7a] bg-[#1f7a7a]/14"
                            style={{
                              left: selectionBox.left,
                              top: selectionBox.top,
                              width: selectionBox.width,
                              height: selectionBox.height,
                            }}
                          />
                        )}
                      </div>

                    </div>
                  ) : (
                    <div className="mt-5 rounded-xl border border-dashed border-[#d8d0c6] bg-[#fbfaf8] p-6 text-center text-sm font-medium text-[#6b7177]">
                      {activeFolderFilter === "all" ? "Drop media here to build this folder." : "No media matches this filter."}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </section>

        {(unsortedMedia.length > 0 || uploadTasks.length > 0) && (
          <aside
            ref={(node) => {
              if (node) {
                dropTargetRefs.current.set("tray", node);
              } else {
                dropTargetRefs.current.delete("tray");
              }
            }}
            onDragEnter={(event) => handleDragEnter(event, "tray")}
            onDragOver={(event) => handleDragOver(event, "tray")}
            onDragLeave={(event) => handleDragLeave(event, "tray")}
            onDrop={dropIntoTray}
            className={cn(
              "media-tray flex h-[calc(100vh-2.5rem)] min-h-[420px] min-w-0 flex-col overflow-hidden rounded-xl border bg-white/96 shadow-sm transition lg:h-[calc(100vh-4rem)] lg:sticky lg:top-8 max-[1300px]:min-h-[360px] max-[1300px]:lg:top-5",
              "border-[#d8d0c6]",
            )}
          >
            <div className="flex items-center justify-between border-b border-[#e6e0d8] bg-[#fbfaf8] p-3">
              <div>
                <p className="text-sm font-semibold">Media tray</p>
                <p className="text-xs text-[#6b7177]">
                  {unsortedMedia.length} unsorted media
                </p>
              </div>
              {uploadTasks.length > 0 && (
                <div className="upload-shimmer flex items-center gap-2">
                  <span className="flex items-center justify-center rounded-full text-[#1f7a7a]">
                    <UploadCloud size={20} aria-hidden="true" />
                  </span>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-[#1f7a7a]">
                      {overallUploadProgress}%
                    </p>
                    {/* <p className="text-[11px] font-medium text-[#6b7177]">Uploading</p> */}
                  </div>
                </div>
              )}

              <div
                role="group"
                aria-label="Filter media tray"
                className="flex items-center gap-1 border-1 border-[#e6e0d8] p-1 rounded-xl"
              >
                {(
                  [
                    { value: "all", label: "All", icon: LayoutGrid },
                    { value: "photo", label: "Photos", icon: Images },
                    { value: "video", label: "Videos", icon: Video },
                  ] as const
                ).map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-pressed={trayFilter === value}
                    onClick={() => {
                      setTrayFilter(value);
                    selectionContainerRefs.current.get("tray")?.parentElement?.scrollTo({ top: 0 });
                      setSelectedMediaIds(
                        (selected) =>
                          new Set(
                            [...selected].filter((id) => {
                              const item = unsortedMedia.find(
                                (media) => media.id === id,
                              );
                              return (
                                !item || value === "all" || item.type === value
                              );
                            }),
                          ),
                      );
                      setLastSelectionContext(null);
                    }}
                    className={cn(
                      "flex p-1 items-center justify-center rounded-[8px] transition",
                      trayFilter === value
                        ? "bg-[#1f7a7a] text-white"
                        : "text-[#6b7177] hover:bg-[#f4f1ec]",
                    )}
                  >
                    <Icon size={16} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <div
                ref={(node) => {
                  if (node) {
                    selectionContainerRefs.current.set("tray", node);
                  } else {
                    selectionContainerRefs.current.delete("tray");
                  }
                }}
                className="relative min-h-full"
                onPointerDown={(event) =>
                  beginSelectionBox(event, "tray", filteredTrayMedia)
                }
                onPointerMove={moveSelectionBox}
                onPointerUp={endSelectionBox}
                onPointerCancel={endSelectionBox}
              >
                {!filteredTrayMedia.length && !filteredUploadTasks.length && (
                  <p className="py-4 text-sm text-[#6b7177]">
                    No{" "}
                    {trayFilter === "photo"
                      ? "photos"
                      : trayFilter === "video"
                        ? "videos"
                        : "media"}{" "}
                    in the tray.
                  </p>
                )}
                <div className="mb-2 grid grid-cols-2 gap-2">
                {filteredUploadTasks.map((task) => renderUploadTaskTile(task))}
                </div>
                <VirtualMediaGrid items={filteredTrayMedia} columns={2} renderItem={(item, index) => renderMediaCard(item, "tray", filteredTrayMedia, index)} />
                {selectionBox?.sourceId === "tray" && (
                  <div
                    className="pointer-events-none absolute z-30 border border-[#1f7a7a] bg-[#1f7a7a]/14"
                    style={{
                      left: selectionBox.left,
                      top: selectionBox.top,
                      width: selectionBox.width,
                      height: selectionBox.height,
                    }}
                  />
                )}

              </div>
            </div>
          </aside>
        )}
      </div>

      {hasSelection && (
        <SelectionIsland count={selectedMediaIds.size} disabled={isSavingSelectedVotes} onClear={() => setSelectedMediaIds(new Set())}>
              <div className="relative col-span-2 min-w-0 sm:flex-1">
                <FolderInput size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7177]" />
              <select
                aria-label="Move selected media"
                disabled={isSavingSelectedVotes}
                value=""
                className="h-11 w-full appearance-none truncate rounded-xl border border-[#e6e0d8] bg-[#fbfaf8] pl-10 pr-8 text-sm font-medium text-[#444b52] outline-none transition hover:border-[#b9c8c3] focus-visible:ring-2 focus-visible:ring-[#1f7a7a]"
                onChange={(event) => {
                  const ids = Array.from(selectedMediaIds);
                  if (event.target.value === "tray")
                    removeMediaFromVoteSessions(ids);
                  else if (event.target.value)
                    assignMediaToSessionBatch(ids, event.target.value);
                  setSelectedMediaIds(new Set());
                }}
              >
                <option value="" disabled>
                  Move to folder…
                </option>
                <option value="tray">Media tray</option>
                {voteSessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.title}
                  </option>
                ))}
              </select>
                <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7177]" />
              </div>
              <button
                type="button"
                disabled={isSavingSelectedVotes}
                onClick={() => void voteSelected("keep")}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1f7a7a] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#196767] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f7a7a] focus-visible:ring-offset-2"
              >
                <Check size={15} aria-hidden="true" />
                {isSavingSelectedVotes ? "Saving…" : "Vote keep"}
              </button>
              <button
                type="button"
                disabled={isSavingSelectedVotes}
                onClick={() => void voteSelected("delete")}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#fff1ec] px-4 text-sm font-semibold text-[#b84f3f] transition hover:bg-[#f8e4df] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b84f3f] focus-visible:ring-offset-2"
              >
                <Trash2 size={15} aria-hidden="true" />
                {isSavingSelectedVotes ? "Saving…" : "Vote delete"}
              </button>
              {selectedVoteError && <p role="alert" className="col-span-2 text-sm text-red-600">{selectedVoteError}</p>}
        </SelectionIsland>
      )}

      {confirmingAlbumSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmingAlbumSessionId(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className="text-lg font-semibold">Create album?</h3>
            <p className="mt-2 text-sm leading-6 text-[#6b7177]">
              Validation passed for {confirmingAlbumSession.title}. Create the
              album now?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => resetAlbumValidation(confirmingAlbumSession.id)}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#d8d0c6] px-4 text-sm font-semibold"
              >
                No
              </button>
              <button
                type="button"
                onClick={() =>
                  void confirmAlbumCreation(confirmingAlbumSession.id)
                }
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[#1f7a7a] px-4 text-sm font-semibold text-white"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedMedia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedMediaId(null)}
        >
          <div
            className="media-preview-dialog relative grid max-h-[92vh] w-full max-w-6xl overflow-hidden rounded-xl bg-white shadow-2xl lg:grid-cols-[minmax(0,1fr)_390px]"
            onClick={(event) => event.stopPropagation()}
          >
            <SwipePreview
              onPrevious={showPreviousPreview}
              onNext={showNextPreview}
              onClose={() => setSelectedMediaId(null)}
            >
              <MediaPreview
                item={selectedMedia}
                fit="contain"
                className="max-h-[92vh]"
              />
              {canNavigatePreview && (
                <>
                  <button
                    type="button"
                    onClick={showPreviousPreview}
                    title="Previous media"
                    className="absolute left-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/88 text-[#202124] shadow-lg transition hover:bg-white"
                  >
                    <ChevronLeft size={24} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={showNextPreview}
                    title="Next media"
                    className="absolute right-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/88 text-[#202124] shadow-lg transition hover:bg-white"
                  >
                    <ChevronRight size={24} aria-hidden="true" />
                  </button>
                </>
              )}
            </SwipePreview>

            <aside className="preview-details flex min-h-0 flex-col border-l border-[#e6e0d8]">
              <header className="flex items-center justify-between border-b border-[#e6e0d8] p-4">
                <div>
                  <h4 className="font-semibold">{selectedMedia.title}</h4>
                  <p className="mt-1 flex items-center gap-1 text-sm text-[#6b7177]">
                    <CalendarDays size={14} aria-hidden="true" />
                    {formatDate(selectedMedia.capturedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMediaId(null)}
                  title="Close media viewer"
                  className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-[#f4f1ec]"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </header>

              <div className="border-b border-[#e6e0d8] p-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => vote(selectedMedia.id, "keep")}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#e3f1ed] text-sm font-semibold text-[#1f7a7a]"
                  >
                    <Check size={16} aria-hidden="true" />
                    Keep {selectedCounts.keep}
                  </button>
                  <button
                    type="button"
                    onClick={() => vote(selectedMedia.id, "delete")}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#f8e4df] text-sm font-semibold text-[#9a3f34]"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    Delete {selectedCounts.delete}
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
                  <MessageCircle size={16} aria-hidden="true" />
                  Comments
                </div>
                <div className="space-y-4">
                  {selectedComments.map((comment) => {
                    const author = users.find(
                      (user) => user.id === comment.userId,
                    );
                    return (
                      <div key={comment.id} className="flex gap-3">
                        {author?.avatarUrl?.trim() ? (
                          <Image
                            src={author.avatarUrl.trim()}
                            alt={author.name}
                            width={34}
                            height={34}
                            className="h-[34px] w-[34px] shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[#ef6f5e] text-sm font-bold text-white">
                            {(author?.name ?? "M").slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <p className="text-sm leading-6 text-[#4d5358]">
                          <span className="font-semibold text-[#202124]">
                            {author?.name ?? "Mems user"}{" "}
                          </span>
                          {comment.body}
                        </p>
                      </div>
                    );
                  })}
                  {!selectedComments.length && (
                    <p className="rounded-xl bg-[#f4f1ec] p-3 text-sm text-[#6b7177]">
                      No comments yet.
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-[#e6e0d8] p-4">
                <div className="flex gap-2">
                  <input
                    value={commentDrafts[selectedMedia.id] || ""}
                    onChange={(event) =>
                      setCommentDrafts((drafts) => ({
                        ...drafts,
                        [selectedMedia.id]: event.target.value,
                      }))
                    }
                    placeholder="Add a comment"
                    className="min-w-0 flex-1 rounded-xl border border-[#d8d0c6] bg-white px-3 py-2 text-sm outline-none focus:border-[#1f7a7a]"
                  />
                  <button
                    type="button"
                    onClick={() => addComment(selectedMedia.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#202124] text-white"
                    title="Add comment"
                  >
                    <Plus size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}
    </>
  );
}
