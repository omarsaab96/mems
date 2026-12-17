// Validate an entire folder in linear time, without per-photo animation timers.
export function validateFolderMedia(mediaIds, votes, partnerIds) {
  const partners = [...new Set(partnerIds.filter(Boolean))];
  const lookup = new Map();
  for (const vote of votes) {
    const key = `${vote.mediaId}:${vote.voterUserId}`;
    if (!lookup.has(key)) lookup.set(key, vote.value);
  }
  const stamps = {};
  let hasConflict = false;
  for (const id of mediaIds) {
    const values = partners.map((partner) => lookup.get(`${id}:${partner}`));
    const status = partners.length < 2 || values.some((value) => !value) ? "conflict"
      : values.every((value) => value === "keep") ? "keep"
      : values.every((value) => value === "delete") ? "delete" : "conflict";
    stamps[id] = status;
    if (status === "conflict") hasConflict = true;
  }
  return { stamps, hasConflict };
}
