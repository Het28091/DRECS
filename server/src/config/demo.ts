import { checkAgency } from './agency';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { env } from './env';

const accounts = [
  { name: 'Demo Administrator', email: 'admin@example.test', role: 'admin', password: 'Admin@Drecs26' },
  { name: 'Test Citizen', email: 'test@example.test', role: 'citizen', password: 'Citizen@Drecs26' },
];

// An explicit allowlist protects unrelated collections in shared development databases.
const owned = [
  'users', 'shelterstocks', 'shelterneeds', 'storagelocations', 'shelters', 'assistantquotas',
  'coordinationmessages', 'stockmovements', 'incidentmessages', 'incidents', 'assignments',
  'volunteerRequests', 'conversationreads', 'notifications', 'resources', 'supplytransfers',
  'volunteerprofiles', 'identitychallenges',
];

export async function prepareAccounts(reset = false) {
  if (env.NODE_ENV !== 'development') {
    if (reset) throw new Error('Reset is available only in development.');
    if (env.NODE_ENV === 'production' && await User.exists({ demoAccount: true }))
      throw new Error('Remove development accounts before production startup.');
    await checkAgency();
    return;
  }
  await checkAgency();
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(env.CLIENT_URL).hostname)) {
    if (reset) throw new Error('Use the local development client for reset.');
    return;
  }
  await User.init();
  const db = mongoose.connection.db!;
  const names = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map(c => c.name));
  await mongoose.connection.transaction(async session => {
    if (reset) {
      for (const name of owned) {
        if (names.has(name)) await db.collection(name).deleteMany({}, { session });
      }
    } else if (await User.exists({}).session(session)) return;
    for (const account of accounts) await new User({ ...account, demoAccount: true }).save({ session });
  });
}
