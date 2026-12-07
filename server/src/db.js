import mongoose from 'mongoose';

export const connectDb = (uri, dbName) => mongoose.connect(uri, {dbName, serverSelectionTimeoutMS: 10000});
export const disconnectDb = () => mongoose.disconnect();
export const isDbUp = () => mongoose.connection.readyState === 1;

// Runs work in a transaction, retried by the driver on write conflicts.
export async function inTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  } finally {
    await session.endSession();
  }
}
