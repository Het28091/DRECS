import mongoose from 'mongoose';
import { env } from './config/env';
import { prepareAccounts } from './config/demo';

async function run() {
  if (env.NODE_ENV !== 'development' || !process.argv[2]) throw new Error('Specify the development database name.');
  await mongoose.connect(env.MONGODB_URI, { autoIndex: false, autoCreate: false });
  const name = mongoose.connection.name;
  if (process.argv[2] !== name || ['admin', 'local', 'config'].includes(name))
    throw new Error('Database name mismatch or protected database.');
  await prepareAccounts(true);
  console.log('Demo reset completed.');
}
run().catch(() => {
  console.error('Reset failed. Check development mode, database name, client URL and replica set.');
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
