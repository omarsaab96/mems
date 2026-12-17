import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createReadStream } from "fs";
import { Readable } from "stream";
import { parseByteRange } from "./media-range.mjs";
import { tmpdir } from "os";
import { randomBytes } from "crypto";
import { execFile } from "child_process";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "fs/promises";
import path from "path";
import { promisify } from "util";
import sharp from "sharp";

const execFileAsync = promisify(execFile);
const ffmpegPath = path.join(process.cwd(), "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");

const mediaStorageRoot = process.env.MEDIA_STORAGE_DIR
  ? path.resolve(/* turbopackIgnore: true */ process.env.MEDIA_STORAGE_DIR)
  : path.join(process.cwd(), "storage", "media");

let cachedSpaces: { signature: string; bucket: string; client: S3Client } | undefined;

function spacesConfig() {
  const provider = process.env.MEDIA_STORAGE_PROVIDER || "local";
  if (provider === "local") return null;
  if (provider !== "spaces") throw new Error("Unknown MEDIA_STORAGE_PROVIDER");
  const endpoint = process.env.SPACES_ENDPOINT;
  const bucket = process.env.SPACES_BUCKET;
  const accessKeyId = process.env.SPACES_ACCESS_KEY_ID;
  const secretAccessKey = process.env.SPACES_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("Spaces requires SPACES_ENDPOINT, SPACES_BUCKET, SPACES_ACCESS_KEY_ID and SPACES_SECRET_ACCESS_KEY");
  }
  const signature = JSON.stringify([endpoint, bucket, accessKeyId, secretAccessKey]);
  if (cachedSpaces?.signature === signature) return cachedSpaces;
  cachedSpaces?.client.destroy();
  return cachedSpaces = { signature, bucket, client: new S3Client({
    endpoint, region: "us-east-1", forcePathStyle: false,
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
  }) };
}

function spacesObjectKey(storageKey: string) {
  const prefix = (process.env.SPACES_PREFIX || "").replace(/^\/+|\/+$/g, "");
  return prefix ? `${prefix}/${storageKey}` : storageKey;
}

const extensionByMime: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
};

const mimeByExtension: Record<string, string> = {
  ".gif": "image/gif",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mov": "video/quicktime",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".webm": "video/webm",
  ".webp": "image/webp",
};

function safeSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "");
}

function safeStorageKeySegment(value: string) {
  const segment = value.replace(/[^a-zA-Z0-9_.-]/g, "");
  if (!segment || segment === "." || segment === "..") return "";
  return segment;
}

function extensionFor(file: File) {
  const fromName = path.extname(file.name).toLowerCase().replace(/[^a-z0-9.]/g, "");
  return extensionByMime[file.type] ?? (fromName || ".bin");
}

export function resolveStoragePath(storageKey: string, options: { legacyDotless?: boolean } = {}) {
  const normalizedKey = storageKey
    .split("/")
    .map((segment) => options.legacyDotless ? safeSegment(segment) : safeStorageKeySegment(segment))
    .filter(Boolean)
    .join(path.sep);
  const resolvedPath = path.resolve(/* turbopackIgnore: true */ mediaStorageRoot, normalizedKey);

  if (!resolvedPath.startsWith(mediaStorageRoot + path.sep)) {
    throw new Error("Invalid media storage key");
  }

  return resolvedPath;
}

export async function getStoredMediaFilePath(storageKey: string) {
  const filePath = resolveStoragePath(storageKey);

  try {
    await stat(/* turbopackIgnore: true */ filePath);
    return filePath;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;

    const legacyFilePath = resolveStoragePath(storageKey, { legacyDotless: true });
    await stat(/* turbopackIgnore: true */ legacyFilePath);
    return legacyFilePath;
  }
}

export async function saveUploadedMediaFile(file: File, coupleId: string) {
  const coupleSegment = safeSegment(coupleId);
  const fileBaseName = `${Date.now()}-${randomBytes(10).toString("hex")}`;
  const fileName = `${fileBaseName}${extensionFor(file)}`;
  const storageKey = `${coupleSegment}/${fileName}`;
  const spaces = spacesConfig();
  const temporaryDirectory = spaces ? await mkdtemp(path.join(tmpdir(), "mems-")) : null;
  const filePath = temporaryDirectory ? path.join(temporaryDirectory, fileName) : resolveStoragePath(storageKey);
  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, buffer);
    const thumbnail = await createThumbnail({
      buffer,
      coupleSegment,
      fileBaseName,
      filePath,
      mediaType: file.type.startsWith("video") ? "video" : "photo",
      thumbnailPathOverride: temporaryDirectory ? path.join(temporaryDirectory, "thumbnail.jpg") : undefined,
    });

    if (spaces) {
      try {
        await spaces.client.send(new PutObjectCommand({ Bucket: spaces.bucket, Key: spacesObjectKey(storageKey), Body: buffer, ContentType: file.type || "application/octet-stream", ACL: "private" }));
        if (thumbnail) {
          await spaces.client.send(new PutObjectCommand({ Bucket: spaces.bucket, Key: spacesObjectKey(thumbnail.storageKey), Body: await readFile(/* turbopackIgnore: true */ path.join(temporaryDirectory!, "thumbnail.jpg")), ContentType: "image/jpeg", ACL: "private" }));
        }
      } catch (error) {
        await Promise.allSettled([storageKey, ...(thumbnail ? [thumbnail.storageKey] : [])].map((Key) => spaces.client.send(new DeleteObjectCommand({ Bucket: spaces.bucket, Key: spacesObjectKey(Key) }))));
        throw error;
      }
    }
    return {
      storageKey,
      thumbnailStorageKey: thumbnail?.storageKey,
      thumbnailUrl: thumbnail?.url,
      url: `/api/media/files/${storageKey}`,
    };
  } finally {
    if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

async function createThumbnail({
  buffer,
  coupleSegment,
  fileBaseName,
  filePath,
  mediaType,
  thumbnailPathOverride,
}: {
  buffer: Buffer;
  coupleSegment: string;
  fileBaseName: string;
  filePath: string;
  mediaType: "photo" | "video";
  thumbnailPathOverride?: string;
}) {
  const thumbnailStorageKey = `${coupleSegment}/thumbnails/${fileBaseName}.jpg`;
  const thumbnailPath = thumbnailPathOverride ?? resolveStoragePath(thumbnailStorageKey);

  try {
    await mkdir(path.dirname(thumbnailPath), { recursive: true });

    if (mediaType === "photo") {
      await sharp(buffer)
        .rotate()
        .resize(420, 420, { fit: "cover", withoutEnlargement: true })
        .jpeg({ quality: 72, mozjpeg: true })
        .toFile(thumbnailPath);
    } else {
      await execFileAsync(ffmpegPath, [
        "-y",
        "-ss",
        "00:00:00",
        "-i",
        filePath,
        "-frames:v",
        "1",
        "-vf",
        "scale=420:-2",
        "-q:v",
        "4",
        thumbnailPath,
      ], { timeout: 60000, windowsHide: true });
    }

    return {
      storageKey: thumbnailStorageKey,
      url: `/api/media/files/${thumbnailStorageKey}`,
    };
  } catch {
    await rm(thumbnailPath, { force: true }).catch(() => {});
    return null;
  }
}

export async function deleteStoredMediaFile(storageKey: unknown) {
  if (typeof storageKey !== "string" || !storageKey.trim()) return;

  const spaces = spacesConfig();
  if (spaces) {
    await spaces.client.send(new DeleteObjectCommand({ Bucket: spaces.bucket, Key: spacesObjectKey(storageKey) }));
  }
  try {
    await Promise.all([
      rm(resolveStoragePath(storageKey), { force: true }),
      rm(resolveStoragePath(storageKey, { legacyDotless: true }), { force: true }),
    ]);
  } catch {
    // A missing file should not block deletion of the database record.
  }
}

// Stream media without buffering originals in the Next.js process.
export async function openStoredMediaFile(storageKey: string, rangeHeader: string | null = null, head = false, signal?: AbortSignal) {
  const spaces = spacesConfig();
  if (spaces) {
    try {
      const input = { Bucket: spaces.bucket, Key: spacesObjectKey(storageKey) };
      let length: number | undefined;
      if (rangeHeader || head) {
        const metadata = await spaces.client.send(new HeadObjectCommand(input), { abortSignal: signal });
        length = metadata.ContentLength ?? 0;
        const range = parseByteRange(rangeHeader, length);
        if (range === false) return { body: null, status: 416, headers: { "Content-Range": `bytes */${length}` } };
        if (head) return { body: null, status: 200, headers: { "Content-Type": metadata.ContentType || "application/octet-stream", "Content-Length": String(length), "Accept-Ranges": "bytes" } };
      }
      const range = length === undefined ? null : parseByteRange(rangeHeader, length);
      const object = await spaces.client.send(new GetObjectCommand({ ...input, Range: range ? `bytes=${range.start}-${range.end}` : undefined }), { abortSignal: signal });
      if (!object.Body) throw new Error("Empty media response");
      const headers: Record<string, string> = { "Content-Type": object.ContentType || "application/octet-stream", "Accept-Ranges": "bytes" };
      if (object.ContentLength !== undefined) headers["Content-Length"] = String(object.ContentLength);
      if (object.ContentRange) headers["Content-Range"] = object.ContentRange;
      return { body: object.Body.transformToWebStream(), status: object.ContentRange ? 206 : 200, headers };
    } catch (error) {
      if (!["NoSuchKey", "NotFound"].includes((error as Error).name)) throw error;
    }
  }
  const filePath = await getStoredMediaFilePath(storageKey);
  const info = await stat(/* turbopackIgnore: true */ filePath);
  const range = parseByteRange(rangeHeader, info.size);
  if (range === false) return { body: null, status: 416, headers: { "Content-Range": `bytes */${info.size}` } };
  const headers: Record<string, string> = {
    "Content-Type": mimeByExtension[path.extname(storageKey).toLowerCase()] || "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Content-Length": String(range ? range.end - range.start + 1 : info.size),
  };
  if (range) headers["Content-Range"] = `bytes ${range.start}-${range.end}/${info.size}`;
  return { body: head ? null : Readable.toWeb(createReadStream(/* turbopackIgnore: true */ filePath, { ...(range || {}), signal })) as ReadableStream<Uint8Array>, status: range && !head ? 206 : 200, headers };
}
