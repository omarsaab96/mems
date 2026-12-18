import { isValidObjectId } from "mongoose";
import { requireAuthContext, unauthorizedResponse } from "@/lib/auth";
import { MediaModel } from "@/lib/models";
import { openStoredMediaFile, signedStoredThumbnailUrl } from "@/lib/media-storage";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ mediaId: string }> }) {
  try {
    const { coupleId } = await requireAuthContext(false);
    const { mediaId } = await params;
    if (!isValidObjectId(mediaId)) return Response.json({ error: "Media not found" }, { status: 404 });
    const media = await MediaModel.findOne({ _id: mediaId, coupleId }).lean();
    if (!media || media.type !== "photo" || !media.storageKey) return Response.json({ error: "Photo not found" }, { status: 404 });

    const storageKey = media.naturalThumbnailStorageKey || (media.naturalThumbnailUrl === media.thumbnailUrl ? media.thumbnailStorageKey : null);
    if (!storageKey) return Response.json({ error: "Preview has not been prepared" }, { status: 409, headers: { "Cache-Control": "no-store" } });
    const location = await signedStoredThumbnailUrl(String(storageKey));
    if (location) return new Response(null, { status: 307, headers: { Location: location, "Cache-Control": "private, max-age=300" } });
    const file = await openStoredMediaFile(String(storageKey), null, false, request.signal);
    return new Response(file.body, { headers: { ...file.headers, "Cache-Control": "private, max-age=3600" } });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") return unauthorizedResponse();
    return Response.json({ error: "Photo preview unavailable" }, { status: 404 });
  }
}
