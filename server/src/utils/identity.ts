import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { Secret, TOTP } from 'otpauth';
import mongoose, { Schema, model } from 'mongoose';
import { env } from '../config/env';
import { User } from '../models/User';
import { createError } from '../middleware/errorHandler';

const challengeSchema = new Schema({
  _id: { type: String, required: true },
  digest: String, attempts: Number,
  expires: { type: Date, required: true, expires: 0 },
});
const Challenge = model('IdentityChallenge', challengeSchema);
const hash = (value: string) => createHash('sha256').update(value).digest('hex');

export async function invite(email: string) {
  const token = randomBytes(24).toString('base64url');
  await Challenge.updateOne({ _id: 'invite:' + hash(email) },
    { digest: hash(token), expires: new Date(Date.now() + 1800000) }, { upsert: true });
  return token;
}

export async function redeem(email: string, token: string, session: mongoose.ClientSession) {
  const result = await Challenge.deleteOne({
    _id: 'invite:' + hash(email), digest: hash(token), expires: { $gt: new Date() },
  }).session(session);
  if (!result.deletedCount) throw createError('Request a valid registration code from your agency.', 403);
}

// Reserve attempts before bcrypt and OTP verification. Buckets are shared across workers.
export async function reserveAttempt(email: string) {
  const interval = 900000;
  const bucket = Math.floor(Date.now() / interval);
  const id = 'login:' + bucket + ':' + hash(email);
  const record = await Challenge.findOneAndUpdate({ _id: id }, {
    $inc: { attempts: 1 }, $setOnInsert: { expires: new Date((bucket + 1) * interval) },
  }, { upsert: true, returnDocument: 'after' });
  if ((record?.attempts ?? 11) > 10) throw createError('Too many attempts. Try again in 15 minutes.', 429);
  return async () => { await Challenge.deleteOne({ _id: id }); };
}

function encryptionKey() {
  if (!env.MFA_KEY) throw Error('Missing MFA key');
  return Buffer.from(env.MFA_KEY, 'hex');
}
export function provision(id: string) {
  const secret = new Secret({ size: 20 }).base32;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(env.AGENCY_ID + ':' + id));
  const data = Buffer.concat([cipher.update(secret), cipher.final()]);
  return { secret, encrypted: Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64') };
}

export async function verifyFactor(id: string, encrypted: string, token: string) {
  const data = Buffer.from(encrypted, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), data.subarray(0,12));
  decipher.setAAD(Buffer.from(env.AGENCY_ID + ':' + id));
  decipher.setAuthTag(data.subarray(12,28));
  const secret = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString();
  const now = Date.now();
  const delta = new TOTP({ secret }).validate({ token, timestamp: now, window: 1 });
  if (delta === null) return false;
  const step = Math.floor(now / 30000) + delta;
  const result = await User.updateOne({ _id: id, factor: encrypted, isActive: true,
    $or: [{ factorStep: { $exists: false } }, { factorStep: { $lt: step } }],
  }, { $set: { factorStep: step } });
  return result.modifiedCount === 1;
}
