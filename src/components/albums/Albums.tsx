"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ImagePlus,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  Camera,
  X,
} from "lucide-react";
import Image from "next/image";
import {
  AlbumActions,
  type AlbumAction,
} from "@/components/albums/AlbumActions";
import { MediaMosaic } from "@/components/albums/MediaMosaic";
import { SelectionIsland } from "@/components/media/SelectionIsland";
import { SwipePreview } from "@/components/media/SwipePreview";
import { MediaPreview } from "@/components/media/MediaPreview";
import type {
  Album,
  AlbumChangeRequest,
  AlbumChangeRequestType,
  Media,
  User,
} from "@/lib/entities";
import { formatDate } from "@/lib/utils";

function subscribeToAlbumNavigation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener("hashchange", onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("hashchange", onChange);
  };
}
function currentAlbumDetail() {
  return new URLSearchParams(window.location.hash.slice(1)).get("album") ?? "";
}

export function Albums({
  albums,
  mediaItems,
  onDeleteAlbum,
  onCancelAlbumDeletion,
  onAddAlbumComment,
  onUpdateAlbum,
  onProposeAlbumChange,
  onVoteAlbumChange,
  onUploadAlbumMedia,
  albumChangeRequests,
  availableMediaItems,
  currentUserId,
  users,
}: {
  albums: Album[];
  mediaItems: Media[];
  onDeleteAlbum: (albumId: string) => Promise<void>;
  onCancelAlbumDeletion: (albumId: string) => Promise<void>;
  onAddAlbumComment: (
    albumId: string,
    mediaId: string,
    body: string,
  ) => Promise<void>;
  onUpdateAlbum: (
    albumId: string,
    values: { title: string; description: string },
  ) => Promise<void>;
  onProposeAlbumChange: (
    albumId: string,
    type: AlbumChangeRequestType,
    mediaIds: string[],
    options?: { discardMediaOnReject?: boolean },
  ) => Promise<void>;
  onVoteAlbumChange: (
    albumId: string,
    requestId: string,
    action: "approve" | "reject" | "cancel",
  ) => Promise<void>;
  onUploadAlbumMedia: (files: FileList | null) => Promise<Media[]>;
  albumChangeRequests: AlbumChangeRequest[];
  availableMediaItems: Media[];
  currentUserId: string;
  users: User[];
}) {
  const mediaById = useMemo(() => new Map(mediaItems.map((item) => [item.id, item])), [mediaItems]);
  const detailAlbumId = useSyncExternalStore(
    subscribeToAlbumNavigation,
    currentAlbumDetail,
    () => "",
  );
  const showingAlbumDetail = albums.some((album) => album.id === detailAlbumId);
  function openAlbumDetail(albumId: string) {
    window.history.pushState(
      { ...window.history.state, memsAlbumDetail: true },
      "",
      `#album=${encodeURIComponent(albumId)}`,
    );
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function backToAlbums() {
    if (window.history.state?.memsAlbumDetail) window.history.back();
    else {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }
  const uploadInputs = useRef(new Map<string, HTMLInputElement>());
  const [confirmingAlbumId, setConfirmingAlbumId] = useState<string | null>(
    null,
  );
  const [previewAlbumId, setPreviewAlbumId] = useState<string | null>(null);
  const [previewRequestId, setPreviewRequestId] = useState<string | null>(null);
  const [previewMediaId, setPreviewMediaId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {},
  );
  const [commentError, setCommentError] = useState("");
  const [isAddingComment, setIsAddingComment] = useState(false);
  const [busyAlbumId, setBusyAlbumId] = useState<string | null>(null);
  const [uploadingAlbumId, setUploadingAlbumId] = useState<string | null>(null);
  const [deleteErrorByAlbumId, setDeleteErrorByAlbumId] = useState<
    Record<string, string>
  >({});
  const [selectedMediaByAlbumId, setSelectedMediaByAlbumId] = useState<
    Record<string, Set<string>>
  >({});
  const [selectedAddMediaByAlbumId, setSelectedAddMediaByAlbumId] = useState<
    Record<string, Set<string>>
  >({});
  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null);
  const [albumTitleDraft, setAlbumTitleDraft] = useState("");
  const [albumDescriptionDraft, setAlbumDescriptionDraft] = useState("");
  const [albumEditError, setAlbumEditError] = useState("");
  const [albumChangeErrorByAlbumId, setAlbumChangeErrorByAlbumId] = useState<
    Record<string, string>
  >({});
  const detailAlbum = albums.find((album) => album.id === detailAlbumId);
  const detailSelectedIds = useMemo(() => {
    if (!detailAlbum) return [];
    const allowedIds = new Set(detailAlbum.mediaIds);
    return [...(selectedMediaByAlbumId[detailAlbum.id] || [])].filter((id) => allowedIds.has(id));
  }, [detailAlbum, selectedMediaByAlbumId]);
  const confirmingAlbum =
    albums.find((album) => album.id === confirmingAlbumId) ?? null;
  const currentUserApprovedDelete =
    confirmingAlbum?.deleteApprovalUserIds.includes(currentUserId) ?? false;
  const previewAlbum =
    albums.find((album) => album.id === previewAlbumId) ?? null;
  const previewRequest =
    albumChangeRequests.find((request) => request.id === previewRequestId) ??
    null;
  const previewMediaItems = previewRequest
    ? requestMedia(previewRequest)
    : previewAlbum
      ? albumMedia(previewAlbum)
      : [];
  const previewMedia =
    previewMediaItems.find((item) => item.id === previewMediaId) ?? null;
  const previewMediaIndex = previewMedia
    ? previewMediaItems.findIndex((item) => item.id === previewMedia.id)
    : -1;
  const canNavigatePreview =
    previewMediaIndex >= 0 && previewMediaItems.length > 1;
  const previewComments =
    previewAlbum && previewMedia && !previewRequest
      ? previewAlbum.comments.filter(
          (comment) => comment.mediaId === previewMedia.id,
        )
      : [];

  useEffect(() => {
    if (!previewMedia || !canNavigatePreview) return;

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

  function albumMedia(album: Album) {
    return album.mediaIds.flatMap((id) => { const item = mediaById.get(id); return item ? [item] : []; });
  }

  function selectedAlbumMediaIds(albumId: string) {
    return selectedMediaByAlbumId[albumId] ?? new Set<string>();
  }

  function selectedAddMediaIds(albumId: string) {
    return selectedAddMediaByAlbumId[albumId] ?? new Set<string>();
  }

  function toggleAlbumMediaSelection(albumId: string, mediaId: string) {
    setSelectedMediaByAlbumId((selectedByAlbum) => {
      const next = new Set(selectedByAlbum[albumId] ?? []);
      if (next.has(mediaId)) {
        next.delete(mediaId);
      } else {
        next.add(mediaId);
      }
      return { ...selectedByAlbum, [albumId]: next };
    });
  }

  function setAlbumMediaSelection(albumId: string, mediaIds: string[]) {
    setSelectedMediaByAlbumId((selectedByAlbum) => ({
      ...selectedByAlbum,
      [albumId]: new Set(mediaIds),
    }));
  }

  function toggleAddMediaSelection(albumId: string, mediaId: string) {
    setSelectedAddMediaByAlbumId((selectedByAlbum) => {
      const next = new Set(selectedByAlbum[albumId] ?? []);
      if (next.has(mediaId)) {
        next.delete(mediaId);
      } else {
        next.add(mediaId);
      }
      return { ...selectedByAlbum, [albumId]: next };
    });
  }

  function clearAlbumChangeError(albumId: string) {
    setAlbumChangeErrorByAlbumId((errors) => {
      const next = { ...errors };
      delete next[albumId];
      return next;
    });
  }

  function albumPendingChanges(albumId: string) {
    return albumChangeRequests.filter(
      (request) => request.albumId === albumId && request.status === "pending",
    );
  }

  function requestMedia(request: AlbumChangeRequest) {
    return request.mediaIds.flatMap((mediaId) => {
      const item = mediaById.get(mediaId);
      return item ? [item] : [];
    });
  }

  function userName(userId: string) {
    return users.find((user) => user.id === userId)?.name ?? "Mems user";
  }

  async function proposeChange(
    albumId: string,
    type: AlbumChangeRequestType,
    ids: string[],
  ) {
    if (!ids.length) return;

    try {
      setBusyAlbumId(albumId);
      clearAlbumChangeError(albumId);
      await onProposeAlbumChange(albumId, type, ids);
      if (type === "add") {
        setSelectedAddMediaByAlbumId((selectedByAlbum) => ({
          ...selectedByAlbum,
          [albumId]: new Set(),
        }));
      } else {
        setSelectedMediaByAlbumId((selectedByAlbum) => ({
          ...selectedByAlbum,
          [albumId]: new Set(),
        }));
      }
    } catch (error) {
      setAlbumChangeErrorByAlbumId((errors) => ({
        ...errors,
        [albumId]:
          error instanceof Error
            ? error.message
            : "Failed to propose album change",
      }));
    } finally {
      setBusyAlbumId(null);
    }
  }

  async function updateChangeRequest(
    request: AlbumChangeRequest,
    action: "approve" | "reject" | "cancel",
  ) {
    try {
      setBusyAlbumId(request.albumId);
      clearAlbumChangeError(request.albumId);
      await onVoteAlbumChange(request.albumId, request.id, action);
    } catch (error) {
      setAlbumChangeErrorByAlbumId((errors) => ({
        ...errors,
        [request.albumId]:
          error instanceof Error
            ? error.message
            : "Failed to update album change",
      }));
    } finally {
      setBusyAlbumId(null);
    }
  }

  async function uploadAndProposeAdd(albumId: string, files: FileList | null) {
    if (!files?.length) return;

    try {
      setUploadingAlbumId(albumId);
      clearAlbumChangeError(albumId);
      const uploadedMedia = await onUploadAlbumMedia(files);
      if (uploadedMedia.length) {
        await onProposeAlbumChange(
          albumId,
          "add",
          uploadedMedia.map((item) => item.id),
          { discardMediaOnReject: true },
        );
      }
    } catch (error) {
      setAlbumChangeErrorByAlbumId((errors) => ({
        ...errors,
        [albumId]:
          error instanceof Error ? error.message : "Failed to upload media",
      }));
    } finally {
      setUploadingAlbumId(null);
    }
  }

  function downloadAlbum(album: Album, mediaIds?: string[]) {
    const query = mediaIds?.length
      ? `?mediaIds=${encodeURIComponent(mediaIds.join(","))}`
      : "";
    window.location.href = `/api/albums/${album.id}/download${query}`;
  }

  function startAlbumEdit(album: Album) {
    setEditingAlbumId(album.id);
    setAlbumTitleDraft(album.title);
    setAlbumDescriptionDraft(album.description);
    setAlbumEditError("");
  }

  async function saveAlbumEdit(album: Album) {
    try {
      setBusyAlbumId(album.id);
      setAlbumEditError("");
      await onUpdateAlbum(album.id, {
        title: albumTitleDraft,
        description: albumDescriptionDraft,
      });
      setEditingAlbumId(null);
    } catch (error) {
      setAlbumEditError(
        error instanceof Error ? error.message : "Failed to update album",
      );
    } finally {
      setBusyAlbumId(null);
    }
  }

  function setAlbumError(albumId: string, message: string) {
    setDeleteErrorByAlbumId((errors) => ({ ...errors, [albumId]: message }));
  }

  function clearAlbumError(albumId: string) {
    setDeleteErrorByAlbumId((errors) => {
      const next = { ...errors };
      delete next[albumId];
      return next;
    });
  }

  function openPreview(albumId: string, mediaId: string) {
    setPreviewAlbumId(albumId);
    setPreviewRequestId(null);
    setPreviewMediaId(mediaId);
  }

  function openPendingPreview(request: AlbumChangeRequest, mediaId: string) {
    setPreviewAlbumId(request.albumId);
    setPreviewRequestId(request.id);
    setPreviewMediaId(mediaId);
  }

  function closePreview() {
    setPreviewAlbumId(null);
    setPreviewRequestId(null);
    setPreviewMediaId(null);
    setCommentError("");
  }

  function showPreviewByOffset(offset: number) {
    if (!canNavigatePreview) return;

    const nextIndex =
      (previewMediaIndex + offset + previewMediaItems.length) %
      previewMediaItems.length;
    setPreviewMediaId(previewMediaItems[nextIndex].id);
  }

  function showPreviousPreview() {
    showPreviewByOffset(-1);
  }

  function showNextPreview() {
    showPreviewByOffset(1);
  }

  async function confirmDelete(album: Album) {
    try {
      setBusyAlbumId(album.id);
      clearAlbumError(album.id);
      await onDeleteAlbum(album.id);
      setConfirmingAlbumId(null);
    } catch (error) {
      setAlbumError(
        album.id,
        error instanceof Error ? error.message : "Failed to delete album",
      );
    } finally {
      setBusyAlbumId(null);
    }
  }

  async function cancelDeleteRequest(album: Album) {
    try {
      setBusyAlbumId(album.id);
      clearAlbumError(album.id);
      await onCancelAlbumDeletion(album.id);
    } catch (error) {
      setAlbumError(
        album.id,
        error instanceof Error
          ? error.message
          : "Failed to cancel delete request",
      );
    } finally {
      setBusyAlbumId(null);
    }
  }

  async function submitAlbumComment() {
    if (!previewAlbum || !previewMedia) return;

    const draftKey = `${previewAlbum.id}:${previewMedia.id}`;
    const body = commentDrafts[draftKey]?.trim();
    if (!body) return;

    try {
      setIsAddingComment(true);
      setCommentError("");
      await onAddAlbumComment(previewAlbum.id, previewMedia.id, body);
      setCommentDrafts((drafts) => ({ ...drafts, [draftKey]: "" }));
    } catch (error) {
      setCommentError(
        error instanceof Error ? error.message : "Failed to add comment",
      );
    } finally {
      setIsAddingComment(false);
    }
  }

  if (!albums.length) {
    return (
      <section className="album-card min-w-0 rounded-xl border border-[#e6e0d8] bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-2xl font-semibold tracking-normal max-[1300px]:text-xl">
          No albums yet
        </h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6b7177]">
          Create an album from a folder after voting.
        </p>
      </section>
    );
  }

  return (
    <>
      {showingAlbumDetail && (
        <button
          type="button"
          onClick={backToAlbums}
          className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[#1f7a7a]"
        >
          <ChevronLeft size={20} aria-hidden="true" />
          All albums
        </button>
      )}
      <div
        className={
          showingAlbumDetail
            ? "albums-list min-w-0"
            : "albums-list flex min-w-0 flex-wrap items-stretch gap-5"
        }
      >
        {albums.filter((album) => !showingAlbumDetail || detailAlbumId === album.id).map((album) => {
          const items = albumMedia(album);
          const selectedMediaIds = selectedAlbumMediaIds(album.id);
          const selectedAddIds = selectedAddMediaIds(album.id);
          const selectedCount = selectedMediaIds.size;
          const selectedAddCount = selectedAddIds.size;
          const isEditing = editingAlbumId === album.id;
          const isPendingDeletion = album.deleteApprovalUserIds.length > 0;
          const hasCurrentUserApproved =
            album.deleteApprovalUserIds.includes(currentUserId);
          const deleteError = deleteErrorByAlbumId[album.id];
          const albumChangeError = albumChangeErrorByAlbumId[album.id];
          const isBusy = busyAlbumId === album.id;
          const isUploading = uploadingAlbumId === album.id;
          const pendingChanges = albumPendingChanges(album.id);
          const availableForAlbum = showingAlbumDetail && detailAlbumId === album.id ? availableMediaItems.filter(
            (item) =>
              !pendingChanges.some(
                (request) =>
                  request.type === "add" && request.mediaIds.includes(item.id),
              ),
          ) : [];

          return (
            <section
              key={album.id}
              onClick={() => { if (!showingAlbumDetail) openAlbumDetail(album.id); }}
              className={`cursor-pointer album-card min-w-0 rounded-xl border border-[#e6e0d8] bg-white p-4 shadow-sm sm:p-5 ${showingAlbumDetail ? (detailAlbumId !== album.id ? "hidden" : "w-full") : "w-full md:w-[calc((100%-2.5rem)/3)] xl:w-[calc((100%-3.75rem)/4)]"}`}
            >
              <div className="album-card-header flex items-center justify-between gap-3">
                <div className="w-full">
                  {isEditing ? (
                    <div className="max-w-2xl space-y-2">
                      <input
                        value={albumTitleDraft}
                        onChange={(event) =>
                          setAlbumTitleDraft(event.target.value)
                        }
                        className="w-full rounded-md border border-[#d8d0c6] px-3 py-2 text-xl font-semibold outline-none focus:border-[#1f7a7a]"
                        aria-label="Album name"
                      />
                      <textarea
                        value={albumDescriptionDraft}
                        onChange={(event) =>
                          setAlbumDescriptionDraft(event.target.value)
                        }
                        rows={2}
                        className="w-full resize-none rounded-md border border-[#d8d0c6] px-3 py-2 text-sm leading-6 outline-none focus:border-[#1f7a7a]"
                        aria-label="Album description"
                        placeholder="Album description"
                      />
                      {albumEditError && (
                        <p className="rounded-md border border-[#f1c7be] bg-[#fff1ec] p-3 text-sm font-semibold text-[#9a3f34]">
                          {albumEditError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-1">
                        <div className="max-w-[calc(100%-28px)]">
                          <h3 className="text-xl md:text-2xl font-semibold whitespace-nowrap overflow-hidden text-ellipsis ">
                            {/* <button
                                type="button"
                                onClick={() => openAlbumDetail(album.id)}
                                className="text-left max-w-full whitespace-nowrap overflow-hidden text-ellipsis"
                              > */}
                            {album.title}
                            {/* </button> */}
                          </h3>
                          <div className="flex gap-2">
                            <p className="flex items-center gap-1 text-xs leading-6 text-[#6b7177]">
                              <Camera size={14} aria-hidden="true" />
                              <span>{items.length}</span>
                            </p>
                            <p className="text-xs leading-6 text-[#6b7177] font-medium">•</p>
                            <p className="text-xs leading-6 text-[#6b7177]  max-w-full whitespace-nowrap overflow-hidden text-ellipsis">
                              {album.description === "Enter description..."
                                ? "No description"
                                : album.description}
                            </p>
                          </div>
                        </div>

                        {!showingAlbumDetail ? (
                          // <button
                          //   type="button"
                          //   onClick={() => openAlbumDetail(album.id)}
                          //   aria-label={`Open ${album.title}`}
                          //   className="block text-[#5f666d]"
                          // >
                          <ChevronRight
                            size={24}
                            color="#5f666d"
                            aria-hidden="true"
                            className="mt-1"
                          />
                        ) : (
                          // {/* </button> */}
                          <AlbumActions
                            title={album.title}
                            actions={[
                              {
                                label: "Edit album",
                                icon: Pencil,
                                disabled: isBusy,
                                onSelect: () => startAlbumEdit(album),
                              },
                              {
                                label: isUploading
                                  ? "Uploading..."
                                  : "Add to album",
                                icon: ImagePlus,
                                disabled: isUploading || isBusy,
                                onSelect: () =>
                                  uploadInputs.current.get(album.id)?.click(),
                              },
                              {
                                label: "Download album",
                                icon: Download,
                                onSelect: () => downloadAlbum(album),
                              },
                              ...(detailAlbumId === album.id
                                ? ([
                                    {
                                      label: "Select all",
                                      icon: Check,
                                      disabled:
                                        !items.length ||
                                        selectedCount === items.length,
                                      onSelect: () =>
                                        setAlbumMediaSelection(
                                          album.id,
                                          items.map((item) => item.id),
                                        ),
                                    },
                                  ] satisfies AlbumAction[])
                                : []),
                              {
                                label:
                                  isPendingDeletion && hasCurrentUserApproved
                                    ? "Cancel deletion request"
                                    : isPendingDeletion
                                      ? "Approve deletion"
                                      : "Delete album",
                                icon: Trash2,
                                destructive: true,
                                disabled: isBusy,
                                onSelect: () => {
                                  if (
                                    isPendingDeletion &&
                                    hasCurrentUserApproved
                                  ) {
                                    void cancelDeleteRequest(album);
                                  } else {
                                    clearAlbumError(album.id);
                                    setConfirmingAlbumId(album.id);
                                  }
                                },
                              },
                            ]}
                          />
                        )}
                      </div>
                    </>
                  )}
                </div>

                {isEditing && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingAlbumId(null)}
                      disabled={isBusy}
                      className="inline-flex h-10 items-center justify-center rounded-md border border-[#d8d0c6] px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void saveAlbumEdit(album)}
                      disabled={isBusy}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#1f7a7a] px-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Check size={16} aria-hidden="true" />
                      {isBusy ? "Saving..." : "Save"}
                    </button>
                  </div>
                )}

                <input
                  ref={(node) => {
                    if (node) uploadInputs.current.set(album.id, node);
                    else uploadInputs.current.delete(album.id);
                  }}
                  className="sr-only"
                  tabIndex={-1}
                  aria-label={`Upload media to ${album.title}`}
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  disabled={isUploading}
                  onChange={(event) => {
                    void uploadAndProposeAdd(album.id, event.target.files);
                    event.currentTarget.value = "";
                  }}
                />
              </div>

              {(!showingAlbumDetail || detailAlbumId !== album.id) && (
                // <button
                //   type="button"
                //   onClick={() => openAlbumDetail(album.id)}
                //   aria-label={`Open ${album.title}, ${items.length} media`}
                //   className="mt-3 flex w-full flex-wrap items-center gap-2 rounded-lg text-left"
                // >
                <div className="mt-3 flex w-full flex-wrap items-center gap-2 rounded-lg text-left">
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
                      No photos yet ? Open album
                    </span>
                  )}
                </div>
                // </button>
              )}
              {showingAlbumDetail && detailAlbumId === album.id && <div>
                {isPendingDeletion && (
                  <p className="mt-3 text-sm text-[#9a3f34]">
                    {hasCurrentUserApproved
                      ? "Pending deletion approval from your partner."
                      : "Your partner has requested to delete this album."}
                  </p>
                )}
                {deleteError && confirmingAlbumId !== album.id && (
                  <p className="mt-4 rounded-md border border-[#f1c7be] bg-[#fff1ec] p-3 text-sm font-semibold text-[#9a3f34]">
                    {deleteError}
                  </p>
                )}
                {albumChangeError && (
                  <p className="mt-4 rounded-md border border-[#f1c7be] bg-[#fff1ec] p-3 text-sm font-semibold text-[#9a3f34]">
                    {albumChangeError}
                  </p>
                )}
                {pendingChanges.length > 0 && (
                  <div className="mt-5 rounded-md border border-[#d8d0c6] bg-[#fbfaf8] p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Check
                        size={16}
                        className="text-[#1f7a7a]"
                        aria-hidden="true"
                      />
                      Pending album changes
                    </div>
                    <div className="mt-3 space-y-3">
                      {pendingChanges.map((request) => {
                        const proposerIsCurrentUser =
                          request.proposedByUserId === currentUserId;
                        const currentUserVote = request.votes.find(
                          (vote) => vote.voterUserId === currentUserId,
                        );
                        const items = requestMedia(request);

                        return (
                          <div
                            key={request.id}
                            className="flex min-w-0 flex-col gap-3 rounded-md border border-[#e6e0d8] bg-white p-3 xl:flex-row xl:items-center xl:justify-between"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold">
                                {request.type === "add" ? "Add" : "Remove"}{" "}
                                {request.mediaIds.length} media
                              </p>
                              <p className="mt-1 text-xs text-[#6b7177]">
                                Proposed by {userName(request.proposedByUserId)}
                                {currentUserVote
                                  ? ` - You voted ${currentUserVote.value}`
                                  : ""}
                              </p>
                              <div className="mt-3 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
                                {items.map((item) => (
                                  <button
                                    type="button"
                                    key={item.id}
                                    onClick={() =>
                                      openPendingPreview(request, item.id)
                                    }
                                    className="group relative aspect-square w-full min-w-0 overflow-hidden sm:h-20 sm:w-20 rounded-md bg-[#f4f1ec] text-left ring-offset-2 ring-offset-white transition hover:ring-2 hover:ring-[#1f7a7a]"
                                    title={item.title}
                                  >
                                    <MediaPreview item={item} />
                                    {/* <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-1 text-[10px] font-semibold text-white">
                                    {item.title}
                                  </span> */}
                                  </button>
                                ))}
                                {/* {items.length > 6 && (
                                <span className="flex h-20 w-20 items-center justify-center rounded-md bg-[#f4f1ec] text-xs font-semibold text-[#6b7177]">
                                  +{items.length - 6}
                                </span>
                              )} */}
                              </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap gap-2">
                              {proposerIsCurrentUser ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateChangeRequest(request, "cancel")
                                  }
                                  disabled={isBusy}
                                  className="inline-flex h-9 items-center justify-center rounded-md border border-[#d8d0c6] px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  Cancel
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void updateChangeRequest(
                                        request,
                                        "reject",
                                      )
                                    }
                                    disabled={isBusy}
                                    className="inline-flex h-9 items-center justify-center rounded-md border border-[#ef6f5e] px-3 text-xs font-semibold text-[#9a3f34] disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    Reject
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void updateChangeRequest(
                                        request,
                                        "approve",
                                      )
                                    }
                                    disabled={isBusy}
                                    className="inline-flex h-9 items-center justify-center rounded-md bg-[#1f7a7a] px-3 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    Approve
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                <MediaMosaic
                  mediaItems={items}
                  onOpenMedia={(mediaId) => openPreview(album.id, mediaId)}
                  selectedMediaIds={selectedMediaIds}
                  onToggleMedia={
                    detailAlbumId === album.id
                      ? (mediaId) =>
                          toggleAlbumMediaSelection(album.id, mediaId)
                      : undefined
                  }
                />
                {!items.length && (
                  <div className="mt-5 rounded-md border border-dashed border-[#d8d0c6] bg-[#fbfaf8] p-6 text-center text-sm font-medium text-[#6b7177]">
                    No approved media in this album yet.
                  </div>
                )}
                {detailAlbumId === album.id && availableForAlbum.length > 0 && (
                  <div className="mt-5 border-t border-[#e6e0d8] pt-5">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="text-sm font-semibold">Available media</p>
                        <p className="mt-1 text-xs text-[#6b7177]">
                          Select uploaded media to suggest adding it to this
                          album.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void proposeChange(
                            album.id,
                            "add",
                            Array.from(selectedAddIds),
                          )
                        }
                        disabled={!selectedAddCount || isBusy}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#1f7a7a] px-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <ImagePlus size={16} aria-hidden="true" />
                        Suggest add{" "}
                        {selectedAddCount ? `(${selectedAddCount})` : ""}
                      </button>
                    </div>
                    <MediaMosaic
                      mediaItems={availableForAlbum}
                      selectedMediaIds={selectedAddIds}
                      onToggleMedia={(mediaId) =>
                        toggleAddMediaSelection(album.id, mediaId)
                      }
                    />
                  </div>
                )}
              </div>}
            </section>
          );
        })}
      </div>

      {detailAlbum && detailSelectedIds.length > 0 && !previewAlbum && !confirmingAlbum && (
        <SelectionIsland count={detailSelectedIds.length} onClear={() => setAlbumMediaSelection(detailAlbum.id, [])} disabled={busyAlbumId === detailAlbum.id} label="Selected album media actions" actionsClassName="max-[439px]:grid-cols-1">
          <button type="button" onClick={() => downloadAlbum(detailAlbum, detailSelectedIds)}
            className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1f7a7a] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#196767] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f7a7a] focus-visible:ring-offset-2">
            <Download size={17} aria-hidden="true" />Download selected
          </button>
          <button type="button" onClick={() => void proposeChange(detailAlbum.id, "remove", detailSelectedIds)} disabled={busyAlbumId === detailAlbum.id}
            className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#fff1ec] px-4 text-sm font-semibold text-[#b84f3f] transition hover:bg-[#f8e4df] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b84f3f] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
            <Trash2 size={17} aria-hidden="true" />{busyAlbumId === detailAlbum.id ? "Submitting..." : "Suggest remove"}
          </button>
        </SelectionIsland>
      )}

      {confirmingAlbum && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmingAlbumId(null)}
        >
          <div
            className="w-full max-w-sm rounded-md bg-white p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-semibold">
                {currentUserApprovedDelete
                  ? "Deletion requested"
                  : "Approve album deletion?"}
              </h3>
              <button
                type="button"
                title="Close"
                onClick={() => setConfirmingAlbumId(null)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-[#f4f1ec]"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-6 text-[#6b7177]">
              Both partners must approve deleting {confirmingAlbum.title}. If
              this is the second approval, the album will be deleted.
            </p>
            {deleteErrorByAlbumId[confirmingAlbum.id] && (
              <p className="mt-4 rounded-md border border-[#f1c7be] bg-[#fff1ec] p-3 text-sm font-semibold text-[#9a3f34]">
                {deleteErrorByAlbumId[confirmingAlbum.id]}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingAlbumId(null)}
                disabled={busyAlbumId === confirmingAlbum.id}
                className="inline-flex h-10 items-center justify-center rounded-md border border-[#d8d0c6] px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete(confirmingAlbum)}
                disabled={
                  busyAlbumId === confirmingAlbum.id ||
                  currentUserApprovedDelete
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#9a3f34] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Trash2 size={16} aria-hidden="true" />
                {busyAlbumId === confirmingAlbum.id
                  ? "Deleting..."
                  : currentUserApprovedDelete
                    ? "Already requested"
                    : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewMedia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
          role="dialog"
          aria-modal="true"
          onClick={closePreview}
        >
          <div
            className="media-preview-dialog relative grid max-h-[92vh] w-full max-w-6xl overflow-hidden rounded-md bg-white shadow-2xl lg:grid-cols-[minmax(0,1fr)_340px]"
            onClick={(event) => event.stopPropagation()}
          >
            <SwipePreview
              onPrevious={showPreviousPreview}
              onNext={showNextPreview}
              onClose={closePreview}
            >
              <MediaPreview
                item={previewMedia}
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
              <header className="flex items-center justify-between gap-3 border-b border-[#e6e0d8] p-4">
                <div>
                  <h4 className="break-words font-semibold">
                    {previewMedia.title}
                  </h4>
                  <p className="mt-1 flex items-center gap-1 text-sm text-[#6b7177]">
                    <CalendarDays size={14} aria-hidden="true" />
                    {formatDate(previewMedia.capturedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closePreview}
                  title="Close media viewer"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-[#f4f1ec]"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </header>
              <div className="border-b border-[#e6e0d8] p-4">
                <p className="text-sm font-semibold">
                  {previewRequest
                    ? `Pending ${previewRequest.type === "add" ? "addition" : "removal"}`
                    : previewAlbum?.title}
                </p>
                <p className="mt-1 text-sm text-[#6b7177]">
                  {previewMediaIndex + 1} of {previewMediaItems.length}
                </p>
              </div>
              {previewRequest ? (
                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  <p className="rounded-md bg-[#f4f1ec] p-3 text-sm leading-6 text-[#6b7177]">
                    This media is still waiting for partner approval before it
                    becomes part of the album.
                  </p>
                </div>
              ) : (
                <>
                  <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
                      <MessageCircle size={16} aria-hidden="true" />
                      Comments
                    </div>
                    <div className="space-y-4">
                      {previewComments.map((comment) => {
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
                                {(author?.name ?? "M")
                                  .slice(0, 1)
                                  .toUpperCase()}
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
                      {!previewComments.length && (
                        <p className="rounded-md bg-[#f4f1ec] p-3 text-sm text-[#6b7177]">
                          No comments yet.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="border-t border-[#e6e0d8] p-4">
                    {commentError && (
                      <p className="mb-3 rounded-md border border-[#f1c7be] bg-[#fff1ec] p-3 text-sm font-semibold text-[#9a3f34]">
                        {commentError}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <input
                        value={
                          commentDrafts[
                            `${previewAlbum?.id}:${previewMedia.id}`
                          ] || ""
                        }
                        onChange={(event) =>
                          setCommentDrafts((drafts) => ({
                            ...drafts,
                            [`${previewAlbum?.id}:${previewMedia.id}`]:
                              event.target.value,
                          }))
                        }
                        placeholder="Add a comment"
                        className="min-w-0 flex-1 rounded-md border border-[#d8d0c6] bg-white px-3 py-2 text-sm outline-none focus:border-[#1f7a7a]"
                      />
                      <button
                        type="button"
                        onClick={() => void submitAlbumComment()}
                        disabled={isAddingComment}
                        className="flex h-10 w-10 items-center justify-center rounded-md bg-[#202124] text-white disabled:cursor-not-allowed disabled:opacity-60"
                        title="Add comment"
                      >
                        <Plus size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </aside>
          </div>
        </div>
      )}
    </>
  );
}
