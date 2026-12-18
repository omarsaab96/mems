import { isValidObjectId } from "mongoose";
import { requireAuthContext, unauthorizedResponse } from "@/lib/auth";
import { MediaModel, VoteSessionModel } from "@/lib/models";

export const runtime = "nodejs";

// One small request resolves geometry and thumbnail URLs for the entire folder.
// Originals, comments, and other full media details remain lazy-loaded.
export async function GET(_request: Request, { params }: { params: Promise<{ folderId: string }> }) {
  try {
    const { coupleId } = await requireAuthContext(false);
    const { folderId } = await params;
    if (!isValidObjectId(folderId)) return Response.json({ error: "Folder not found" }, { status: 404 });
    const folder = await VoteSessionModel.findOne({ _id: folderId, coupleId }).select("mediaIds").lean();
    if (!folder) return Response.json({ error: "Folder not found" }, { status: 404 });
    const records = await MediaModel.find({ coupleId, _id: { $in: folder.mediaIds } })
      .select("aspectRatio thumbnailUrl naturalThumbnailUrl").lean();
    return Response.json({ media: records.map((item) => {
      const hasDimensions = typeof item.aspectRatio === "number" && Number.isFinite(item.aspectRatio) && item.aspectRatio > 0;
      return {
        id: String(item._id), aspectRatio: hasDimensions ? item.aspectRatio : 1,
        thumbnailUrl: item.thumbnailUrl || undefined,
        naturalThumbnailUrl: item.naturalThumbnailUrl || undefined,
        previewUnavailable: !item.thumbnailUrl && !item.naturalThumbnailUrl,
      };
    }) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") return unauthorizedResponse();
    return Response.json({ error: "Unable to load gallery layout" }, { status: 500 });
  }
}
