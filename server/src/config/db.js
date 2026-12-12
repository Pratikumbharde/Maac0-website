import mongoose from 'mongoose';
import env from './env.js';

mongoose.set('strictQuery', true);

const connectDB = async (uri = env.mongoUri) => {
  const conn = await mongoose.connect(uri);
  if (!env.isTest) console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
};

export default connectDB;
