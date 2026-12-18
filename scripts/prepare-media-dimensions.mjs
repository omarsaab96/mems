import "dotenv/config";
import mongoose from "mongoose";
import sharp from "sharp";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

const prefix = (process.env.SPACES_PREFIX || "").replace(/^\/+|\/+$/g, "");
const root = path.resolve(process.env.MEDIA_STORAGE_DIR || "storage/media");
const s3 = process.env.MEDIA_STORAGE_PROVIDER === "spaces" ? new S3Client({
  endpoint: process.env.SPACES_ENDPOINT, region: "us-east-1",
  credentials: { accessKeyId: process.env.SPACES_ACCESS_KEY_ID, secretAccessKey: process.env.SPACES_SECRET_ACCESS_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
}) : null;

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
let completed = 0, failed = 0;
try {
  const collection = mongoose.connection.db.collection("media");
  const query = { $or: [{ aspectRatio: { $exists: false } }, { aspectRatio: null }, { aspectRatio: { $lte: 0 } }] };
  const records = await collection.find(query).toArray();
  console.log(`Reading dimensions for ${records.length} files from small headers.`);
  let next = 0;
  await Promise.all(Array.from({ length: 16 }, async () => {
    while (next < records.length) {
      const media = records[next++];
      try {
        const storageKey = media.type === "video" ? media.thumbnailStorageKey : media.storageKey;
        if (!storageKey) throw new Error("Missing storage key");
        let metadata;
        for (const bytes of [4096, 65536, 262144]) {
          try {
            let buffer;
            if (s3) {
              const object = await s3.send(new GetObjectCommand({ Bucket: process.env.SPACES_BUCKET, Key: prefix ? `${prefix}/${storageKey}` : storageKey, Range: `bytes=0-${bytes - 1}` }));
              buffer = Buffer.from(await object.Body.transformToByteArray());
            } else {
              const filename = path.resolve(root, storageKey);
              if (!filename.startsWith(root + path.sep)) throw new Error("Invalid key");
              buffer = await readFile(filename);
            }
            metadata = await sharp(buffer, { failOn: "none" }).metadata();
            if (metadata.width && metadata.height) break;
          } catch { metadata = undefined; }
        }
        if (!metadata?.width || !metadata?.height) throw new Error("Dimensions unavailable");
        const rotated = metadata.orientation >= 5 && metadata.orientation <= 8;
        const ratio = rotated ? metadata.height / metadata.width : metadata.width / metadata.height;
        await collection.updateOne({ _id: media._id }, { $set: { aspectRatio: ratio } });
      } catch {
        failed++;
        console.warn(`Dimensions unavailable for ${media._id}`);
      } finally {
        completed++;
        if (completed % 100 === 0 || completed === records.length) console.log(`${completed}/${records.length} dimensions stored; ${failed} unavailable.`);
      }
    }
  }));
  console.log(JSON.stringify({ completed, failed }));
  if (failed) process.exitCode = 1;
} finally { await mongoose.disconnect(); s3?.destroy(); }
