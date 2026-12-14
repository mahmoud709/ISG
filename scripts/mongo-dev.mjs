// Local MongoDB for the demo (no Atlas account needed). Keeps running until killed.
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongo = await MongoMemoryServer.create({
  instance: { port: Number(process.env.DEMO_MONGO_PORT || 27017), dbName: 'isg_files' },
});
console.log('MONGO_URI=' + mongo.getUri());
process.on('SIGTERM', async () => {
  await mongo.stop();
  process.exit(0);
});
process.on('SIGINT', async () => {
  await mongo.stop();
  process.exit(0);
});
