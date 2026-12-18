import { requireUserContext, unauthorizedResponse } from "@/lib/auth";
import { connectDb } from "@/lib/db";
import {
  serializeAlbum,
  serializeAlbumChangeRequest,
  serializeCouple,
  serializeMedia,
  serializeMemory,
  serializeTimelineItem,
  serializeUser,
  serializeVoteSession,
} from "@/lib/api-serializers";
import { AlbumChangeRequestModel, AlbumModel, CoupleModel, MediaModel, MemoryModel, TimelineItemModel, UserModel, VoteSessionModel } from "@/lib/models";

export const runtime = "nodejs";

export async function GET() {
  try {
    await connectDb();
    const context = await requireUserContext();
    const [user, couple] = await Promise.all([
      UserModel.findById(context.userId).lean(),
      context.coupleId ? CoupleModel.findById(context.coupleId) : Promise.resolve(null),
    ]);
    if (!user) return unauthorizedResponse();

    if (!couple) {
      return Response.json({
        currentUserId: String(user._id),
        couple: null,
        users: [serializeUser(user)],
        media: [],
        voteSessions: [],
        albums: [],
        albumChangeRequests: [],
        memories: [],
        timeline: [],
      });
    }

    const coupleId = couple._id;

    const [media, voteSessions, albums, albumChangeRequests, memories, timeline] = await Promise.all([
      MediaModel.find({ coupleId }).select("type title uploadedByUserId capturedAt location status aspectRatio").sort({ _id: -1 }).lean(),
      VoteSessionModel.find({ coupleId }).sort({ createdAt: -1 }).lean(),
      AlbumModel.find({ coupleId }).sort({ createdAt: -1 }).lean(),
      AlbumChangeRequestModel.find({ coupleId }).sort({ createdAt: -1 }).lean(),
      MemoryModel.find({ coupleId }).sort({ date: -1 }).lean(),
      TimelineItemModel.find({ coupleId }).sort({ date: -1 }).lean(),
    ]);

    const participantIds = new Set([
      ...couple.partnerIds.map(String),
      ...media.map((item) => String(item.uploadedByUserId)),
      ...voteSessions.flatMap((session) => [
        ...(session.invitedUserIds || []).map(String),
        ...(session.votes || []).map((vote: { voterUserId: unknown }) => String(vote.voterUserId)),
        ...(session.comments || []).map((comment: { userId: unknown }) => String(comment.userId)),
      ]),
      ...albums.flatMap((album) => (album.comments || []).map((comment: { userId: unknown }) => String(comment.userId))),
    ]);
    const users = await UserModel.find({ _id: { $in: [...participantIds].filter((id) => /^[a-f0-9]{24}$/i.test(id)) } }).select("name email avatarUrl role").sort({ createdAt: 1 }).lean();

    return Response.json({
      currentUserId: String(user._id),
        couple: serializeCouple(couple.toObject()),
      users: users.map(serializeUser),
      media: [],
      mediaIndex: media.map((item) => {
        const { id, type, title, uploadedByUserId, capturedAt, location, status, aspectRatio } = serializeMedia(item);
        return { id, type, title, uploadedByUserId, capturedAt, location, status, aspectRatio };
      }),
      voteSessions: voteSessions.map(serializeVoteSession),
      albums: albums.map(serializeAlbum),
      albumChangeRequests: albumChangeRequests.map(serializeAlbumChangeRequest),
      memories: memories.map(serializeMemory),
      timeline: timeline.map(serializeTimelineItem),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") return unauthorizedResponse();
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to load workspace" },
      { status: 500 },
    );
  }
}
