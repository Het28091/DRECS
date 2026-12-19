import mongoose from 'mongoose';
import { z } from 'zod';
import { connectDB } from './config/db';
import { checkAgency } from './config/agency';
import { env } from './config/env';
import { User } from './models/User';
import { invite, provision } from './utils/identity';
import { audit } from './utils/audit';

async function run() {
  const [, , command, address] = process.argv;
  if (env.NODE_ENV !== 'production' || !process.stdout.isTTY)
    throw Error('Use a private production terminal');
  await connectDB();
  if (await User.exists({ demoAccount: true })) throw Error('Demo data');
  await checkAgency(command === 'init');
  if (command === 'init') {
    await audit('agency_initialized', {});
    return;
  }
  const email = z.string().trim().toLowerCase().email().max(254).parse(address);
  if (command === 'invite') {
    if (await User.exists({ email })) throw Error('Existing user');
    await audit('invitation_issued', {});
    console.log('Registration code (30 minutes)', await invite(email));
    return;
  }
  if (!['enroll', 'bootstrap', 'rotate'].includes(command)) throw Error('Unknown command');
  const account = await User.findOne({ email, isActive: true }).select('+verifiedAt +factor');
  if (!account?.verifiedAt || (command === 'rotate') !== !!account.factor)
    throw Error('Check verification and enrollment');
  const { secret, encrypted } = provision(String(account._id));
  await mongoose.connection.transaction(async session => {
    if (command === 'bootstrap') {
      // Serialize first administrator setup with a unique agency-local record.
      await mongoose.connection.collection<{_id:string}>('operatorlocks')
        .insertOne({ _id: 'bootstrap' }, { session });
      if (await User.exists({ role: 'admin' }).session(session)) throw Error('Existing administrator');
      account.role = 'admin';
    }
    account.factor = encrypted;
    account.staffActiveAt = new Date();
    account.factorStep = undefined;
    account.sessionVersion++;
    await account.save({ session });
    await audit('operator_' + command, { target: String(account._id) }, session);
  });
  console.log('Authenticator setup key (TOTP, 6 digits, 30 seconds)', secret);
}
run().catch(() => {
  console.error('Operation refused. Check production configuration, agency binding, command and account status.');
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
