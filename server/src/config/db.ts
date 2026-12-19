import mongoose from 'mongoose';
import { env } from './env';

export const connectDB = async (): Promise<void> => {
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000, waitQueueTimeoutMS: 5000,
      ...(env.NODE_ENV === 'production' && {
        tls: true, tlsAllowInvalidCertificates: false, tlsAllowInvalidHostnames: false,
      }),
    });
    console.log('Database connected');
  } catch (error) {
    console.error('Database connection failed');
    process.exit(1);
  }
};

// Graceful disconnect helper (used in shutdown hooks)
export const disconnectDB = async (): Promise<void> => {
  await mongoose.disconnect();
  console.log('MongoDB disconnected.');
};
