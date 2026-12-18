import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import http from "node:http";
import ts from "typescript";
import sharp from "sharp";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpegPath from "ffmpeg-static";

test("local and Spaces streaming, ranges, upload thumbnails, prefix and deletion", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "mems-storage-test-"));
  const modulePath = new URL(`../src/lib/.storage-test-${process.pid}.mjs`, import.meta.url);
  const objects = new Map();
  const types = new Map();
  let fullGets = 0;
  const server = http.createServer(async (request, response) => {
    const key = new URL(request.url, "http://localhost").pathname;
    if (request.method === "PUT") {
      const parts = [];
      for await (const part of request) parts.push(part);
      objects.set(key, Buffer.concat(parts));
      types.set(key, request.headers["content-type"]);
      response.end();
      return;
    }
    if (request.method === "DELETE") {
      objects.delete(key);
      response.writeHead(204);
      response.end();
      return;
    }
    const bytes = objects.get(key);
    if (!bytes) {
      response.writeHead(404, { "Content-Type": "application/xml" });
      response.end("<Error><Code>NoSuchKey</Code></Error>");
      return;
    }
    response.setHeader("Content-Type", types.get(key) || "application/octet-stream");
    if (request.method === "HEAD") {
      response.setHeader("Content-Length", bytes.length);
      response.end();
      return;
    }
    const range = request.headers.range && /^bytes=(\d+)-(\d+)$/.exec(request.headers.range);
    if (range) {
      const start = Number(range[1]), end = Number(range[2]);
      response.writeHead(206, { "Content-Range": `bytes ${start}-${end}/${bytes.length}`, "Content-Length": end - start + 1 });
      response.end(bytes.subarray(start, end + 1));
    } else {
      fullGets++;
      response.setHeader("Content-Length", bytes.length);
      response.end(bytes);
    }
  });
  try {
    const source = await readFile(new URL("../src/lib/media-storage.ts", import.meta.url), "utf8");
    await writeFile(modulePath, ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText);
    process.env.MEDIA_STORAGE_DIR = directory;
    process.env.MEDIA_STORAGE_PROVIDER = "local";
    const storage = await import(modulePath.href);
    const bytes = Buffer.from("0123456789abcdef");
    const local = await storage.saveUploadedMediaFile(new File([bytes], "sample.bin"), "test");
    const partial = await storage.openStoredMediaFile(local.storageKey, "bytes=2-5");
    assert.equal(partial.status, 206);
    assert.equal(await new Response(partial.body).text(), "2345");
    assert.equal((await storage.openStoredMediaFile(local.storageKey, "bytes=16-")).status, 416);
    assert.equal((await storage.openStoredMediaFile(local.storageKey, null, true)).body, null);
    const clipPath = path.join(directory, "test-video.mp4");
    await promisify(execFile)(ffmpegPath, ["-nostdin", "-y", "-f", "lavfi", "-i", "color=c=black:s=32x32:r=1", "-t", "1", "-pix_fmt", "yuv420p", clipPath], { windowsHide: true, timeout: 30000 });
    const clip = await storage.saveUploadedMediaFile(new File([await readFile(clipPath)], "test-video.mp4", { type: "video/mp4" }), "test");
    assert.ok(clip.thumbnailStorageKey, "New video uploads must generate a real thumbnail");
    assert.ok(clip.naturalThumbnailStorageKey.includes("/previews/"));
    assert.notEqual(clip.thumbnailStorageKey, clip.naturalThumbnailStorageKey);
    assert.ok((await readFile(storage.resolveStoragePath(clip.thumbnailStorageKey))).length > 100);
    await storage.deleteStoredMediaFile(clip.storageKey);
    await storage.deleteStoredMediaFile(clip.thumbnailStorageKey);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    Object.assign(process.env, { MEDIA_STORAGE_PROVIDER: "spaces", SPACES_ENDPOINT: `http://127.0.0.1:${server.address().port}`, SPACES_BUCKET: "test", SPACES_PREFIX: "nested/media", SPACES_ACCESS_KEY_ID: "test", SPACES_SECRET_ACCESS_KEY: "test" });
    assert.equal(await new Response((await storage.openStoredMediaFile(local.storageKey)).body).text(), bytes.toString());
    const image = await sharp({ create: { width: 32, height: 16, channels: 3, background: "red" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const remote = await storage.saveUploadedMediaFile(new File([image], "photo.jpg", { type: "image/jpeg" }), "test");
    assert.equal(remote.aspectRatio, 0.5, "Portrait orientation must survive thumbnail generation");
    assert.equal(objects.size, 3, "Uploads keep the original, thumbnail and independent preview");
    assert.ok(remote.naturalThumbnailStorageKey.includes("/previews/"));
    assert.notEqual(remote.thumbnailStorageKey, remote.naturalThumbnailStorageKey);
    const thumbnailBefore = Buffer.from(objects.get(`/test/nested/media/${remote.thumbnailStorageKey}`));
    assert.ok([...objects.keys()].every((key) => key.startsWith("/test/nested/media/test/")));
    const streamed = await storage.openStoredMediaFile(remote.storageKey, "bytes=-8");
    assert.equal(streamed.status, 206);
    assert.deepEqual(Buffer.from(await new Response(streamed.body).arrayBuffer()), image.subarray(-8));
    assert.equal(fullGets, 0, "metadata and range reads must not fetch a full original");
    assert.equal((await storage.openStoredMediaFile(remote.storageKey, "bytes=999999-")).status, 416);
    const head = await storage.openStoredMediaFile(remote.storageKey, null, true);
    assert.equal(head.body, null);
    assert.equal(Number(head.headers["Content-Length"]), image.length);
    const [natural, duplicate] = await Promise.all([
      storage.createNaturalMediaPreview(remote.storageKey),
      storage.createNaturalMediaPreview(remote.storageKey),
    ]);
    assert.equal(natural.aspectRatio, 0.5);
    assert.equal(duplicate, natural, "Concurrent preview requests share one conversion");
    const dimensions = await sharp(natural.buffer).metadata();
    assert.equal(dimensions.width, 16);
    assert.equal(dimensions.height, 32);
    assert.equal(objects.size, 3);
    assert.deepEqual(objects.get(`/test/nested/media/${remote.thumbnailStorageKey}`), thumbnailBefore, "Preview work must preserve the thumbnail bytes");
    assert.equal(fullGets, 1, "Only one original is read to generate the uncropped preview");
    await storage.deleteStoredMediaFile(remote.storageKey);
    await storage.deleteStoredMediaFile(remote.thumbnailStorageKey);
    assert.equal(objects.size, 0);
    await storage.deleteStoredMediaFile(local.storageKey);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(modulePath, { force: true });
    const checkedDirectory = path.resolve(directory);
    assert.ok(checkedDirectory.startsWith(path.resolve(tmpdir()) + path.sep));
    assert.ok(path.basename(checkedDirectory).startsWith("mems-storage-test-"));
    await rm(checkedDirectory, { recursive: true, force: true });
  }
});
