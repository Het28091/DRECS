import { createHmac, randomUUID } from 'node:crypto';
import { ClientSession, Schema, model } from 'mongoose';
import { env } from '../config/env';

const eventSchema = new Schema({
  payload: { type: String, required: true, immutable: true },
  signature: { type: String, required: true, immutable: true },
  pending: { type: Boolean, default: true },
  retry: { type: Date, default: Date.now },
  expires: { type: Date, expires: 0 },
});
eventSchema.index({ pending: 1, retry: 1 });
const Event = model('SecurityEvent', eventSchema);

type Details = {
  actor?: string; target?: string; role?: string; active?: boolean;
  status?: number; action?: string; before?: number; after?: number; reason?: string;
};

export function signEvent(payload: string) {
  if (!env.AUDIT_KEY) throw Error('Missing audit key');
  return createHmac('sha256', Buffer.from(env.AUDIT_KEY, 'hex')).update(payload).digest('hex');
}

export async function audit(event: string, fields: Details, session?: ClientSession) {
  if (env.NODE_ENV !== 'production') return;
  const payload = JSON.stringify({ id: randomUUID(), time: new Date(), agency: env.AGENCY_ID, event, ...fields });
  const entry = new Event({ payload, signature: signEvent(payload) });
  await entry.save({ session });
}

// Send signed, minimally identifying records to an independent collector. Lease a
// batch so interrupted deliveries become eligible again, with the same event ID.
export async function deliverBatch(send = fetch) {
  if (!env.SECURITY_WEBHOOK) return;
  const rows = await Event.find({ pending: true, retry: { $lte: new Date() } }).sort({ retry: 1 }).limit(10);
  await Promise.all(rows.map(async row => {
    const claim = await Event.updateOne({ _id: row._id, pending: true, retry: row.retry },
      { retry: new Date(Date.now() + 60000) });
    if (!claim.modifiedCount) return;
    try {
      if (signEvent(row.payload) !== row.signature) throw Error('Audit integrity failure');
      const response = await send(env.SECURITY_WEBHOOK!, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json', 'X-DRECS-Signature': row.signature },
        body: row.payload,
      });
      await response.body?.cancel();
      if (!response.ok) throw Error('Delivery failed');
      await Event.updateOne({ _id: row._id }, { pending: false, expires: new Date(Date.now() + 90 * 86400000) });
    } catch { console.error('Security event delivery failed'); }
  }));
}

export function startDelivery() {
  if (env.NODE_ENV !== 'production') return;
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await deliverBatch(); }
    catch { console.error('Security event queue unavailable'); }
    finally { busy = false; }
  }, 2000).unref();
}
