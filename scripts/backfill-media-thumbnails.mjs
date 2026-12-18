import "dotenv/config";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, mkdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import mongoose from "mongoose";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";
import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const execFileAsync = promisify(execFile);
const provider = process.env.MEDIA_STORAGE_PROVIDER || "local";
if (!["local", "spaces"].includes(provider)) throw new Error("Unknown storage provider");
const root = path.resolve(process.env.MEDIA_STORAGE_DIR || "storage/media");
const prefix = (process.env.SPACES_PREFIX || "").replace(/^\/+|\/+$/g, "");
const objectKey = (key) => prefix ? `${prefix}/${key}` : key;
const s3 = provider === "spaces" ? new S3Client({
  endpoint: process.env.SPACES_ENDPOINT, region: "us-east-1", forcePathStyle: false,
  credentials: { accessKeyId: process.env.SPACES_ACCESS_KEY_ID, secretAccessKey: process.env.SPACES_SECRET_ACCESS_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
}) : null;
function localPath(key) {
  const result = path.resolve(root, key);
  if (!result.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return result;
}
const schema = new mongoose.Schema({ type: String, storageKey: String, thumbnailUrl: String, thumbnailStorageKey: String, naturalThumbnailUrl: String, aspectRatio: Number }, { collection: "media" });
const Media = mongoose.models.Media || mongoose.model("Media", schema);

async function generate(media) {
  const temporary = await mkdtemp(path.join(tmpdir(), "mems-backfill-"));
  try {
    const parsed = path.posix.parse(media.storageKey);
    const thumbnailKey = `${parsed.dir}/thumbnails/${parsed.name}.jpg`;
    const output = path.join(temporary, "thumbnail.jpg");
    let source;
    if (s3) source = await getSignedUrl(s3, new GetObjectCommand({ Bucket: process.env.SPACES_BUCKET, Key: objectKey(media.storageKey) }), { expiresIn: 900 });
    else {
      source = localPath(media.storageKey);
      try { await stat(source); } catch { source = localPath(media.storageKey.split("/").map((part) => part.replace(/[^a-zA-Z0-9_-]/g, "")).join("/")); }
    }
    if (media.type === "video") {
      // ffmpeg seeks using HTTP ranges; originals never pass through Node memory.
      await execFileAsync(ffmpegPath || "ffmpeg", ["-nostdin", "-y", "-threads", "1", "-ss", "0", "-i", source, "-frames:v", "1", "-vf", "scale=420:-2", "-q:v", "4", output], { timeout: 120000, windowsHide: true });
    } else if (s3) {
      const response = await fetch(source, { signal: AbortSignal.timeout(60000) });
      if (!response.ok || !response.body) throw new Error("Source unavailable");
      await pipeline(Readable.fromWeb(response.body), sharp().rotate().resize({ width: 420, withoutEnlargement: true }).jpeg({ quality: 72 }), (await import("node:fs")).createWriteStream(output));
    } else await sharp(source).rotate().resize({ width: 420, withoutEnlargement: true }).jpeg({ quality: 72 }).toFile(output);
    if (s3) await s3.send(new PutObjectCommand({ Bucket: process.env.SPACES_BUCKET, Key: objectKey(thumbnailKey), Body: await readFile(output), ContentType: "image/jpeg", ACL: "private" }));
    else { const destination = localPath(thumbnailKey); await mkdir(path.dirname(destination), { recursive: true }); await (await import("node:fs/promises")).copyFile(output, destination); }
    const dimensions = await sharp(output).metadata();
    await Media.updateOne({ _id: media._id, storageKey: media.storageKey }, { $set: {
      thumbnailStorageKey: thumbnailKey, thumbnailUrl: `/api/media/files/${thumbnailKey}`,
      naturalThumbnailUrl: `/api/media/files/${thumbnailKey}`,
      aspectRatio: dimensions.width / dimensions.height,
    } });
    console.log(`Generated thumbnail for ${media._id}`);
    return true;
  } catch (error) {
    // ffmpeg error messages contain signed URLs. Log identifiers/codes only.
    console.warn(`Skipped ${media._id}: ${error.code || error.name || "thumbnail failed"}`);
    return false;
  } finally { await rm(temporary, { recursive: true, force: true }); }
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
try {
  const limitArgument = process.argv.find((arg) => arg.startsWith("--limit="));
  const limit = limitArgument ? Number(limitArgument.slice(8)) : 0;
  const query = Media.find({ storageKey: { $exists: true, $ne: "" }, $or: [{ thumbnailStorageKey: { $exists: false } }, { thumbnailStorageKey: "" }, { thumbnailUrl: { $exists: false } }, { thumbnailUrl: "" }] });
  if (limit) query.limit(limit);
  let count = 0, generated = 0;
  // Two workers cap CPU, network activity, and temporary storage.
  const pending = new Set();
  for await (const media of query.cursor()) {
    count++;
    const task = generate(media).then((ok) => { if (ok) generated++; }).finally(() => pending.delete(task));
    pending.add(task);
    if (pending.size >= 2) await Promise.race(pending);
  }
  await Promise.all(pending);
  console.log(`Generated ${generated}/${count} thumbnails.`);
  if (generated !== count) process.exitCode = 1;
} finally { await mongoose.disconnect(); s3?.destroy(); }
