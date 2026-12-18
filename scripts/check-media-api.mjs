import "dotenv/config";
import mongoose from "mongoose";
import { randomBytes, createHash } from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";

const origin = process.env.MEDIA_TEST_ORIGIN || "http://localhost:3107";
if (!["localhost", "127.0.0.1"].includes(new URL(origin).hostname)) throw new Error("Run this check against a local server only");
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
let sessionId;
try {
  const db = mongoose.connection.db;
  const couple = await db.collection("couples").findOne({ "partnerIds.1": { $exists: true } }, { sort: { createdAt: -1 } });
  assert.ok(couple, "A configured local couple is required");
  const token = randomBytes(32).toString("base64url");
  const lastSeenAt = new Date();
  const inserted = await db.collection("sessions").insertOne({ userId: couple.partnerIds[0], tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 600000), lastSeenAt, createdAt: lastSeenAt, updatedAt: lastSeenAt });
  sessionId = inserted.insertedId;
  const request = (url, init = {}) => fetch(origin + url, { ...init, headers: { Cookie: `mems_session=${token}`, ...init.headers }, signal: AbortSignal.timeout(60000) });
  const workspaceResponse = await request("/api/workspace");
  assert.equal(workspaceResponse.status, 200);
  const workspaceText = await workspaceResponse.text();
  const workspace = JSON.parse(workspaceText);
  assert.equal(workspace.media.length, 0);
  assert.ok(workspace.mediaIndex.length > 0);
  assert.ok(workspace.mediaIndex.every((item) => !item.url && !item.thumbnailUrl));
  const first = await (await request("/api/media?limit=2")).json();
  assert.equal(first.media.length, 2);
  assert.ok(first.nextCursor);
  const second = await (await request(`/api/media?limit=2&cursor=${first.nextCursor}`)).json();
  assert.ok(!second.media.some((item) => first.media.some((other) => other.id === item.id)));
  assert.equal((await request("/api/media?ids=invalid")).status, 400);
  const unrelated = new mongoose.Types.ObjectId();
  assert.equal((await (await request(`/api/media?ids=${unrelated}`)).json()).media.length, 0);
  assert.equal((await fetch(origin + "/api/media?limit=1")).status, 401);
  const folder = await db.collection("votesessions").findOne({ coupleId: couple._id, "mediaIds.0": { $exists: true } });
  if (folder) {
    const layoutResponse = await request(`/api/folders/${folder._id}/layout`);
    assert.equal(layoutResponse.status, 200);
    const layout = await layoutResponse.json();
    assert.ok(layout.media.length > 0);
    assert.ok(layout.media.every((item) => Number.isFinite(item.aspectRatio) && item.aspectRatio > 0));
    assert.ok(layout.media.every((item) => !item.previewUnavailable && (item.thumbnailUrl || item.naturalThumbnailUrl)), "Existing thumbnails must render without waiting for uncropped conversions");
    assert.ok(layout.media.every((item) => !item.url), "Layout descriptors must not load originals");
    assert.equal((await fetch(origin + `/api/folders/${folder._id}/layout`)).status, 401);
    console.log(`Folder geometry ready before image downloads (${layout.media.length} descriptors).`);
  }
  const video = await db.collection("media").findOne({ coupleId: couple._id, type: "video", storageKey: { $exists: true }, thumbnailStorageKey: { $exists: true, $ne: "" } });
  assert.ok(video);
  const url = `/api/media/files/${video.storageKey}`;
  const head = await request(url, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("accept-ranges"), "bytes");
  assert.ok(Number(head.headers.get("content-length")) > 1024);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const partial = await request(url, { headers: { Range: "bytes=0-1023" } });
  assert.equal(partial.status, 206);
  assert.ok(partial.headers.get("content-range").startsWith("bytes 0-1023/"));
  assert.equal((await partial.arrayBuffer()).byteLength, 1024);
  const suffix = await request(url, { headers: { Range: "bytes=-32" } });
  assert.equal(suffix.status, 206);
  assert.equal((await suffix.arrayBuffer()).byteLength, 32);
  const invalid = await request(url, { headers: { Range: "bytes=999999999999-" } });
  assert.equal(invalid.status, 416);
  const thumbnail = await request(`/api/media/files/${video.thumbnailStorageKey}`);
  assert.equal(thumbnail.status, 200);
  assert.equal(thumbnail.headers.get("content-type"), "image/jpeg");
  assert.ok((await thumbnail.arrayBuffer()).byteLength > 100);
  if (process.env.MEDIA_STORAGE_PROVIDER === "spaces") {
    const redirect = await request(`/api/media/files/${video.thumbnailStorageKey}`, { redirect: "manual" });
    assert.equal(redirect.status, 307);
    assert.ok(new URL(redirect.headers.get("location")).hostname.endsWith("digitaloceanspaces.com"));
    console.log("Thumbnail redirects directly to a private Spaces download.");
  }
  const photo = await db.collection("media").findOne({ coupleId: couple._id, type: "photo", storageKey: { $exists: true } });
  assert.ok(photo);
  const natural = await request(`/api/media/${photo._id}/preview`);
  assert.equal(natural.status, 200);
  const naturalBytes = Buffer.from(await natural.arrayBuffer());
  const dimensions = await sharp(naturalBytes).metadata();
  const savedPhoto = await db.collection("media").findOne({ _id: photo._id });
  assert.equal(savedPhoto.aspectRatio, dimensions.width / dimensions.height);
  assert.equal(savedPhoto.url, photo.url, "Generating a preview preserves the original URL");
  assert.equal(savedPhoto.thumbnailUrl, photo.thumbnailUrl, "Existing list thumbnails stay unchanged");
  const cachedNatural = await request(`/api/media/${photo._id}/preview`);
  assert.equal(cachedNatural.status, 200);
  assert.deepEqual(Buffer.from(await cachedNatural.arrayBuffer()), naturalBytes);
  assert.equal((await fetch(origin + `/api/media/${photo._id}/preview`)).status, 401);
  console.log(`Private uncropped preview and cache passed (${dimensions.width}x${dimensions.height}).`);
  assert.equal((await fetch(origin + url)).status, 401);
  const session = await db.collection("sessions").findOne({ _id: sessionId });
  assert.equal(session.lastSeenAt.getTime(), lastSeenAt.getTime(), "Image/video reads must not write the session");
  const album = await db.collection("albums").findOne({ coupleId: couple._id, "mediaIds.1": { $exists: true } });
  if (album && !process.env.MEDIA_TEST_SKIP_ZIP) {
    const selected = await db.collection("media").find({ _id: { $in: album.mediaIds }, type: "photo", storageKey: { $exists: true } }).limit(2).toArray();
    if (selected.length === 2) {
      const zip = await request(`/api/albums/${album._id}/download?mediaIds=${selected.map((item) => item._id).join(",")}`);
      assert.equal(zip.status, 200);
      const bytes = Buffer.from(await zip.arrayBuffer());
      assert.equal(bytes.subarray(0, 2).toString(), "PK");
      console.log(`Album ZIP stream passed (${bytes.length} bytes).`);
    }
  }
  console.log(JSON.stringify({ result: "passed", checks: ["workspace catalog", "bounded metadata pages", "cursor pagination", "private access", "video HEAD", "partial/suffix/invalid ranges", "Spaces thumbnail", "read-only sessions"], catalogRecords: workspace.mediaIndex.length, workspaceBytes: Buffer.byteLength(workspaceText) }));
} finally {
  if (sessionId) await mongoose.connection.db.collection("sessions").deleteOne({ _id: sessionId });
  await mongoose.disconnect();
}
