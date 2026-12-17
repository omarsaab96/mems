import { test } from "node:test";
import assert from "node:assert/strict";
import { createUploadQueue } from "../src/lib/upload-queue.mjs";

const tick = () => new Promise((resolve) => setImmediate(resolve));

test("uploads run independently with at most two active files", async () => {
  const queue = createUploadQueue(2);
  const started = [];
  const gates = [];
  const jobs = [0, 1, 2, 3].map((id) => queue.add(() => {
    started.push(id);
    return new Promise((resolve, reject) => { gates[id] = { resolve, reject }; });
  }).catch(() => "failed"));
  await tick();
  assert.deepEqual(started, [0, 1]);
  gates[1].resolve("second done");
  await tick();
  assert.deepEqual(started, [0, 1, 2]);
  gates[0].reject(new Error("first failed"));
  await tick();
  assert.deepEqual(started, [0, 1, 2, 3]);
  gates[2].resolve("third done");
  gates[3].resolve("fourth done");
  assert.deepEqual(await Promise.all(jobs), ["failed", "second done", "third done", "fourth done"]);
});

test("clearing the queue cancels waiting files without starting their requests", async () => {
  const queue = createUploadQueue(1);
  let finish;
  let waitingStarted = false;
  const active = queue.add(() => new Promise((resolve) => { finish = resolve; }));
  const waiting = queue.add(() => { waitingStarted = true; });
  const cancelled = assert.rejects(waiting, /cancelled/);
  await tick();
  queue.clear();
  await cancelled;
  finish("done");
  await active;
  await tick();
  assert.equal(waitingStarted, false);
  assert.equal(await queue.add(() => "next batch"), "next batch");
});
