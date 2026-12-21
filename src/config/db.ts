/**
 * Database connection.
 * connectDB() reads the MongoDB Atlas address from the MONGO_URI setting and connects.
 */
import mongoose from 'mongoose';

export async function connectDB(): Promise<void> {
  // The address (with the username and password) lives in the environment, never in the code.
  const uri = process.env.MONGO_URI;

  // Stop with a clear message if the setting is missing.
  if (!uri) {
    throw new Error('MONGO_URI is missing in .env');
  }

  // Wait until the connection is ready.
  await mongoose.connect(uri);
  console.log('MongoDB connected');
}