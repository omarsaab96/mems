import "dotenv/config";
import mongoose from "mongoose";
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
try {
  const db = mongoose.connection.db;
  for (const index of [{ coupleId: 1, storageKey: 1 }, { coupleId: 1, thumbnailStorageKey: 1 }, { coupleId: 1, naturalThumbnailStorageKey: 1 }, { coupleId: 1, _id: -1 }]) await db.collection("media").createIndex(index);
  await db.collection("couples").createIndex({ partnerIds: 1, createdAt: -1 });
  for (const name of ["votesessions", "albums", "albumchangerequests"]) await db.collection(name).createIndex({ coupleId: 1, createdAt: -1 });
  console.log("Media and workspace indexes ready.");
} finally { await mongoose.disconnect(); }
