import { connectDb } from "@/lib/db";
import { requireAuthContext, unauthorizedResponse } from "@/lib/auth";
import { openStoredMediaFile, signedStoredThumbnailUrl } from "@/lib/media-storage";
import { MediaModel } from "@/lib/models";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  try {
    await connectDb();
    const { coupleId } = await requireAuthContext(false);
    const { key } = await params;
    const storageKey = key.join("/");

    const media = await MediaModel.findOne({
      coupleId,
      $or: [{ storageKey }, { thumbnailStorageKey: storageKey }, { naturalThumbnailStorageKey: storageKey }],
    }).select("_id thumbnailStorageKey naturalThumbnailStorageKey").lean();
    if (!media) return Response.json({ error: "Media not found" }, { status: 404 });

    if (request.method !== "HEAD" && !request.headers.has("range") && (media.thumbnailStorageKey === storageKey || media.naturalThumbnailStorageKey === storageKey)) {
      const location = await signedStoredThumbnailUrl(storageKey);
      if (location) return new Response(null, { status: 307, headers: { Location: location, "Cache-Control": "private, max-age=300" } });
    }

    const file = await openStoredMediaFile(storageKey, request.headers.get("range"), request.method === "HEAD", request.signal);
    return new Response(file.body, {
      status: file.status,
      headers: { ...file.headers, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") return unauthorizedResponse();
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to load media" },
      { status: 404 },
    );
  }
}

export const HEAD = GET;
