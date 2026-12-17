import { test } from "node:test";
import assert from "node:assert/strict";
import { validateFolderMedia } from "../src/lib/album-validation.mjs";

test("partner agreement and missing/disagreeing votes retain their decisions", () => {
  const votes = [
    { mediaId: "a", voterUserId: "p1", value: "keep" }, { mediaId: "a", voterUserId: "p2", value: "keep" },
    { mediaId: "b", voterUserId: "p1", value: "delete" }, { mediaId: "b", voterUserId: "p2", value: "delete" },
    { mediaId: "c", voterUserId: "p1", value: "keep" }, { mediaId: "c", voterUserId: "p2", value: "delete" },
    { mediaId: "d", voterUserId: "p1", value: "keep" },
  ];
  const result = validateFolderMedia(["a", "b", "c", "d"], votes, ["p1", "p2"]);
  assert.deepEqual(result.stamps, { a: "keep", b: "delete", c: "conflict", d: "conflict" });
  assert.equal(result.hasConflict, true);
  assert.equal(validateFolderMedia(["a", "b"], votes, ["p1", "p2"]).hasConflict, false);
  assert.equal(validateFolderMedia(["a"], votes, ["p1", "p1"]).hasConflict, true);
});
