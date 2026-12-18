import "dotenv/config";
import mongoose from "mongoose";
import sharp from "sharp";
import path from "node:path";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, stat, writeFile } from "node:fs/promises";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { S3Client, GetObjectCommand, PutObjectCommand, CopyObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { completeJpegPreview } from "../src/lib/jpeg-preview.mjs";

// Run during upgrades so browsing never has to decode original photos.
sharp.concurrency(1);
const provider = process.env.MEDIA_STORAGE_PROVIDER || "local";
const prefix = (process.env.SPACES_PREFIX || "").replace(/^\/+|\/+$/g, "");
const key = (value) => prefix ? `${prefix}/${value}` : value;
const root = path.resolve(process.env.MEDIA_STORAGE_DIR || "storage/media");
const s3 = provider === "spaces" ? new S3Client({
  endpoint: process.env.SPACES_ENDPOINT, region: "us-east-1", forcePathStyle: false,
  credentials: { accessKeyId: process.env.SPACES_ACCESS_KEY_ID, secretAccessKey: process.env.SPACES_SECRET_ACCESS_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
}) : null;
if (!["local", "spaces"].includes(provider)) throw new Error("Unknown storage provider");

function filePath(value) {
  const resolved = path.resolve(root, value);
  if (!resolved.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return resolved;
}
async function sourceStream(storageKey) {
  if (s3) {
    const object = await s3.send(new GetObjectCommand({ Bucket: process.env.SPACES_BUCKET, Key: key(storageKey) }));
    if (!object.Body) throw new Error("Missing source");
    return object.Body;
  }
  let filename = filePath(storageKey);
  try { await stat(filename); }
  catch { filename = filePath(storageKey.split("/").map((part) => part.replace(/[^a-zA-Z0-9_-]/g, "")).join("/")); }
  return createReadStream(filename);
}
async function writePreview(storageKey, buffer) {
  if (s3) await s3.send(new PutObjectCommand({ Bucket: process.env.SPACES_BUCKET, Key: key(storageKey), Body: buffer, ContentType: "image/jpeg", ACL: "private" }));
  else { const filename = filePath(storageKey); await mkdir(path.dirname(filename), { recursive: true }); await writeFile(filename, buffer); }
}

async function progressivePreview(storageKey) {
  if (!s3 || !/\.jpe?g$/i.test(storageKey)) return null;
  const object = await s3.send(new GetObjectCommand({ Bucket: process.env.SPACES_BUCKET, Key: key(storageKey), Range: "bytes=0-262143" }));
  const bytes = Buffer.from(await object.Body.transformToByteArray());
  const total = Number(object.ContentRange?.split("/")[1]);
  const completeFile = total > 0 && bytes.length >= total;
  const input = completeFile ? bytes : completeJpegPreview(bytes);
  if (!input) return null;
  return sharp(input, { failOn: completeFile ? "warning" : "none" }).rotate().resize({ width: 420, withoutEnlargement: true }).jpeg({ quality: 76 }).toBuffer();
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
const collection = mongoose.connection.db.collection("media");
const concurrencyArgument = process.argv.find((argument) => argument.startsWith("--concurrency="));
const concurrency = Math.max(1, Math.min(16, Number(concurrencyArgument?.split("=")[1]) || 4));
let prepared = 0, existing = 0, failed = 0, completed = 0;
const failures = [];
let objectsBefore = new Map();
async function listObjects() {
  const objects = new Map();
  let token;
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket: process.env.SPACES_BUCKET, Prefix: prefix ? prefix + "/" : "", ContinuationToken: token }));
    for (const object of page.Contents || []) objects.set(object.Key, { size: object.Size, etag: object.ETag });
    token = page.NextContinuationToken;
  } while (token);
  return objects;
}
async function copyPreview(sourceKey, destinationKey) {
  if (sourceKey === destinationKey) return;
  if (s3) await s3.send(new CopyObjectCommand({
    Bucket: process.env.SPACES_BUCKET, Key: key(destinationKey),
    CopySource: `/${process.env.SPACES_BUCKET}/${key(sourceKey).split("/").map(encodeURIComponent).join("/")}`,
    ACL: "private", MetadataDirective: "REPLACE", ContentType: "image/jpeg",
  }));
  else {
    const destination = filePath(destinationKey);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(filePath(sourceKey), destination);
  }
}
async function prepare(media) {
  const parsed = path.posix.parse(media.storageKey);
  const previewKey = `${parsed.dir}/previews/${parsed.name}.jpg`;
  const validRatio = Number.isFinite(media.aspectRatio) && media.aspectRatio > 0;
  const existingKey = media.naturalThumbnailStorageKey || (media.naturalThumbnailUrl === media.thumbnailUrl ? media.thumbnailStorageKey : null);
  if (validRatio && (existingKey || (s3 && objectsBefore.get(key(previewKey))?.size > 0))) {
    if (existingKey && existingKey !== previewKey) await copyPreview(existingKey, previewKey);
    await collection.updateOne({ _id: media._id }, { $set: {
      naturalThumbnailStorageKey: previewKey, naturalThumbnailUrl: `/api/media/files/${previewKey}`,
    } });
    existing++;
    return;
  }
  const storageKey = media.type === "video" ? media.thumbnailStorageKey : media.storageKey;
  if (!storageKey) throw new Error("Missing thumbnail");
  const chunks = [];
  const sink = new Writable({ write(chunk, _encoding, done) { chunks.push(Buffer.from(chunk)); done(); } });
  let buffer = media.type === "photo" ? await progressivePreview(storageKey) : null;
  if (!buffer) {
    const source = await sourceStream(storageKey);
    if (media.type === "video") await pipeline(source, sink);
    else await pipeline(source, sharp().rotate().resize({ width: 420, withoutEnlargement: true }).jpeg({ quality: 76 }), sink);
    buffer = Buffer.concat(chunks);
  }
  const dimensions = await sharp(buffer).metadata();
  if (!dimensions.width || !dimensions.height) throw new Error("Missing dimensions");
  await writePreview(previewKey, buffer);
  await collection.updateOne({ _id: media._id, storageKey: media.storageKey }, { $set: {
    aspectRatio: media.aspectRatio > 0 ? media.aspectRatio : dimensions.width / dimensions.height,
    naturalThumbnailStorageKey: previewKey,
    naturalThumbnailUrl: `/api/media/files/${previewKey}`,
  } });
  prepared++;
}

try {
  const records = await collection.find({ storageKey: { $exists: true, $ne: "" } }).toArray();
  const count = records.length;
  const protectedKeys = new Set(records.flatMap((media) => [media.storageKey, media.thumbnailStorageKey].filter(Boolean)));
  const referencesBefore = new Map(records.map((media) => [String(media._id), JSON.stringify([media.storageKey, media.thumbnailStorageKey, media.thumbnailUrl])]));
  objectsBefore = s3 ? await listObjects() : new Map();
  const protectedBefore = new Map();
  for (const storageKey of protectedKeys) {
    if (s3) { const info = objectsBefore.get(key(storageKey)); if (info) protectedBefore.set(storageKey, info); }
    else { try { const info = await stat(filePath(storageKey)); protectedBefore.set(storageKey, { size: info.size, modified: info.mtimeMs }); } catch { /* Preserve legacy missing objects as-is. */ } }
  }
  await mkdir(".logs", { recursive: true });
  await writeFile(".logs/preview-migration-protected.json", JSON.stringify([...protectedBefore], null, 2));
  const jobs = new Set();
  console.log(`Preparing ${count} media previews (${concurrency} workers).`);
  for (const media of records) {
    const job = (async () => {
      try {
        for (let attempt = 0; ; attempt++) {
          try { await prepare(media); break; }
          catch (error) { if (attempt >= 1) throw error; }
        }
      } catch (error) {
        failed++;
        failures.push(String(media._id));
        console.warn(`Preview unavailable for ${media._id}: ${error.code || error.name}`);
      } finally {
        completed++;
        if (completed % 25 === 0 || completed === count) console.log(`${completed}/${count}: ${prepared} prepared, ${existing} already ready, ${failed} unavailable.`);
      }
    })().finally(() => jobs.delete(job));
    jobs.add(job);
    if (jobs.size >= concurrency) await Promise.race(jobs);
  }
  await Promise.all(jobs);
  const objectsAfter = s3 ? await listObjects() : new Map();
  let verifiedPreviews = 0;
  for (const media of records) {
    const parsed = path.posix.parse(media.storageKey);
    const previewKey = `${parsed.dir}/previews/${parsed.name}.jpg`;
    const current = await collection.findOne({ _id: media._id });
    if (!current) throw new Error(`Media record disappeared during verification: ${media._id}`);
    if (referencesBefore.get(String(media._id)) !== JSON.stringify([current.storageKey, current.thumbnailStorageKey, current.thumbnailUrl])) throw new Error(`Protected media reference changed: ${media._id}`);
    const exists = s3 ? objectsAfter.get(key(previewKey))?.size > 0 : await stat(filePath(previewKey)).then((info) => info.size > 0).catch(() => false);
    if (exists && current.naturalThumbnailStorageKey === previewKey && current.naturalThumbnailUrl === `/api/media/files/${previewKey}`) verifiedPreviews++;
  }
  for (const [storageKey, before] of protectedBefore) {
    const after = s3 ? objectsAfter.get(key(storageKey)) : await stat(filePath(storageKey)).then((info) => ({ size: info.size, modified: info.mtimeMs }));
    if (!after || JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`Protected object changed: ${storageKey}`);
  }
  const report = { total: count, prepared, existing, failed, failures, verifiedPreviews, protectedObjectsUnchanged: protectedBefore.size };
  await writeFile(".logs/preview-migration-result.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  if (verifiedPreviews !== count) process.exitCode = 1;
  if (failed) process.exitCode = 1;
} finally { await mongoose.disconnect(); s3?.destroy(); }
