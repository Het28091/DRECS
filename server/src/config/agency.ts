import mongoose, { Schema, model } from 'mongoose';
import { env } from './env';

const Binding = model('AgencyBinding', new Schema({
  _id: String, agency: { type: String, required: true }, origin: { type: String, required: true },
}));

// Only the operator CLI can initialize a production database. All application models,
// background jobs, aggregates and sockets share this one connection per installation.
export async function checkAgency(initialize = false) {
  const production = env.NODE_ENV === 'production';
  if (production && mongoose.connection.name !== 'drecs_' + env.AGENCY_ID)
    throw Error('Agency database mismatch');
  if (initialize && production) {
    await Binding.updateOne({ _id: 'owner' },
      { $setOnInsert: { agency: env.AGENCY_ID, origin: env.CLIENT_URL } }, { upsert: true });
  }
  const binding = await Binding.findById('owner').lean();
  if (production ? binding?.agency !== env.AGENCY_ID || binding?.origin !== env.CLIENT_URL : !!binding)
    throw Error('Agency binding mismatch');
}
