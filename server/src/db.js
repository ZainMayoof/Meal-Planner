import mongoose from 'mongoose';

export const connectDb = (uri, dbName) => mongoose.connect(uri, {dbName, serverSelectionTimeoutMS: 10000});
export const disconnectDb = () => mongoose.disconnect();
export const isDbUp = () => mongoose.connection.readyState === 1;
