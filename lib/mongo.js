import { MongoClient } from 'mongodb';

const g = globalThis;

export async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI_MISSING');
  if (!g.__isgMongo) g.__isgMongo = { promise: null };
  if (!g.__isgMongo.promise) {
    const client = new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 8000 });
    g.__isgMongo.promise = client
      .connect()
      .then(async () => {
        const db = client.db(process.env.MONGODB_DB || 'isg_files');
        await ensureIndexes(db);
        return db;
      })
      .catch((err) => {
        g.__isgMongo.promise = null;
        throw err;
      });
  }
  return g.__isgMongo.promise;
}

/**
 * Activity keeps a year. MongoDB's TTL monitor drops anything older than
 * 365 days on its own, so nothing prunes the collection by hand.
 */
export const ACTIVITY_TTL_SECONDS = 365 * 24 * 60 * 60;

async function ensureIndexes(db) {
  if (g.__isgIndexesReady) return;
  g.__isgIndexesReady = true;
  try {
    await db.collection('activities').createIndex(
      { at: 1 },
      { expireAfterSeconds: ACTIVITY_TTL_SECONDS, name: 'activity_ttl_1y' },
    );
    await db.collection('notifications').createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: 90 * 24 * 60 * 60, name: 'notification_ttl_90d' },
    );
    await Promise.all([
      db.collection('notifications').createIndex({ userId: 1, read: 1, createdAt: -1 }),
      db.collection('notifications').createIndex({ userId: 1, createdAt: -1 }),
    ]);
    await Promise.all([
      db.collection('activities').createIndex({ fileId: 1, at: -1 }),
      db.collection('activities').createIndex({ actorId: 1, at: -1 }),
      db.collection('activities').createIndex({ action: 1, at: -1 }),
      db.collection('activities').createIndex({ folderId: 1, at: -1 }),
      db.collection('files').createIndex({ folderId: 1, createdAt: -1 }),
    ]);
  } catch (err) {
    console.error('index setup failed:', err.message);
  }
}

export function newId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}
