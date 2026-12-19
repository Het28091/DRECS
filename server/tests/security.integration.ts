import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { TOTP } from 'otpauth';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import express from 'express';

process.env.NODE_ENV = 'production';
process.env.MONGODB_URI = 'mongodb://127.0.0.1/unused';
process.env.CLIENT_URL = 'https://portal.example.test';
process.env.AGENCY_ID = 'north';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.MFA_KEY = randomBytes(32).toString('hex');
process.env.AUDIT_KEY = randomBytes(32).toString('hex');
process.env.SECURITY_WEBHOOK = 'https://collector.example.test/events';
const { env } = require('../src/config/env');
const { invite, provision, reserveAttempt } = require('../src/utils/identity');
const { audit, deliverBatch, signEvent } = require('../src/utils/audit');
const { checkAgency } = require('../src/config/agency');
const { User } = require('../src/models/User');
const { generateAccessToken, verifyAccessToken } = require('../src/utils/jwt');
const { errorHandler } = require('../src/middleware/errorHandler');
const auth = require('../src/routes/authRoutes').default;
const { boundedJson } = require('../src/utils/boundedJson');
let db: MongoMemoryReplSet, server: any, url: string;
before(async () => {
  db = await MongoMemoryReplSet.create({replSet: {count:1}});
  await mongoose.connect(db.getUri('drecs_north'));
  await Promise.all(Object.values(mongoose.models).map(m=>m.init()));
  const app = express();
  app.use(express.json(), auth);
  app.use('/admin', require('../src/routes/adminRoutes').default);
  app.use(errorHandler);
  await new Promise<void>(resolve => { server = app.listen(0,'127.0.0.1',resolve); });
  url = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
});

test('agency binding and session audience reject configuration changes', async () => {
  await assert.rejects(checkAgency());
  await checkAgency(true);
  const token = generateAccessToken({id:String(new mongoose.Types.ObjectId()),role:'citizen'});
  const original = env.CLIENT_URL;
  try {
    env.CLIENT_URL = 'https://other.example.test';
    await assert.rejects(checkAgency(true));
    assert.throws(()=>verifyAccessToken(token));
    env.CLIENT_URL = original;
    env.AGENCY_ID = 'south';
    await assert.rejects(checkAgency());
    assert.throws(()=>verifyAccessToken(token));
  } finally { env.CLIENT_URL = original; env.AGENCY_ID = 'north'; }
});

test('registration requires a single-use address-bound invitation and privileged sessions require a fresh OTP', async () => {
  const email = 'operator@example.test';
  const credentials = {email, password:'ThisIsASampleOnly1!'};
  function post(path: string, data: object) {
    return fetch(url + path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  }
  const data = {name:'Test Operator',...credentials};
  assert.equal((await post('/register',data)).status,403);
  const invitation = await invite(email);
  assert.equal((await post('/register',{...data,invitation,email:'other@example.test'})).status,403);
  const registered = await post('/register',{...data,invitation});
  assert.equal(registered.status,201);
  const cookie = registered.headers.get('set-cookie')!;
  assert.match(cookie,/^__Host-drecs=/);
  for (const flag of ['HttpOnly','Secure','SameSite=Strict']) assert.ok(cookie.includes(flag));
  assert.equal((await post('/register',{...data,invitation})).status,403);
  const account = await User.findOne({email});
  const {secret,encrypted} = provision(account.id);
  assert.ok(!encrypted.includes(secret));
  await User.updateOne({_id:account.id},{role:'admin',factor:encrypted,staffActiveAt:new Date(0)});
  assert.equal((await post('/login',credentials)).status,403);
  await User.updateOne({_id:account.id},{staffActiveAt:new Date()});
  assert.equal((await fetch(url+'/me',{headers:{cookie:cookie.split(';')[0]}})).status,401);
  assert.equal((await post('/login',credentials)).status,401);
  const otp = new TOTP({secret}).generate();
  const attempts = await Promise.all([1,2].map(()=>post('/login',{...credentials,otp})));
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,401]);
  const signed = attempts.find(r=>r.ok)!;
  const headers = {cookie:signed.headers.get('set-cookie')!.split(';')[0]};
  const profile = await fetch(url+'/me',{headers});
  assert.equal(profile.status,200);
  assert.doesNotMatch(await profile.text(),/factor|password|secret/);
  assert.equal((await fetch(url+'/logout',{headers,method:'POST'})).status,200);
  assert.equal((await fetch(url+'/me',{headers})).status,401);
});
test('shared account buckets bound concurrent attempts',async()=>{
  const results = await Promise.allSettled(Array.from({length:12},()=>reserveAttempt('bucket@example.test')));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,10);
});
test('audit delivery signs events, retains failures and acknowledges successful retries',async()=>{
  await audit('role_change',{actor:'operator',role:'authority'});
  await deliverBatch(async()=>new Response(null,{status:503}));
  const events = mongoose.model('SecurityEvent');
  assert.equal(await events.countDocuments({pending:true}),1);
  await events.updateMany({},{$set:{retry:new Date(0)}});
  let signature = '';
  await deliverBatch(async (_url:string, req:any)=>{
    signature = req.headers['X-DRECS-Signature'];
    assert.equal(signature,signEvent(req.body));
    assert.notEqual(signature,signEvent(req.body+' '));
    return new Response(null,{status:204});
  });
  assert.ok(signature);
  assert.equal(await events.countDocuments({pending:true}),0);
});
test('bounded upstream JSON accepts small replies and rejects oversized bodies',async()=>{
  assert.deepEqual(await boundedJson(Response.json({ok:true})),{ok:true});
  await assert.rejects(boundedJson(Response.json('a'.repeat(70000))),/too large/);
});

test('administrative changes require recent authentication and enrolled staff', async t => {
  const actor = await User.create({name:'Agency Admin',email:'manager@example.test',
    password:'AgencyTestPass1!', role:'admin', verifiedAt:new Date()});
  const member = await User.create({name:'New Member',email:'new@example.test',
    password:'AgencyTestPass1!', role:'citizen', verifiedAt:new Date()});
  const cookie = '__Host-drecs=' + generateAccessToken({id:actor.id,role:'admin',mfa:true});
  const change = () => fetch(url + '/admin/users/' + member.id + '/role', {
    method:'PATCH', headers:{cookie,'content-type':'application/json'}, body:JSON.stringify({role:'authority'}),
  });
  assert.equal((await change()).status,409);
  const factor = provision(member.id).encrypted;
  await User.updateOne({_id:member.id},{factor,staffActiveAt:new Date()});
  const later = Date.now() + 310000;
  const clock = t.mock.method(Date, 'now', () => later);
  try {
    const stale = await change();
    assert.equal(stale.status,401);
    assert.match(stale.headers.get('set-cookie') || '', /^__Host-drecs=;/);
    assert.equal((await User.findById(member.id)).role,'citizen');
  } finally { clock.mock.restore(); }
  assert.equal((await change()).status,200);
  assert.equal((await User.findById(member.id)).sessionVersion,1);
  const records = await mongoose.model('SecurityEvent').find({pending:true});
  assert.ok(records.some(row=>JSON.parse(row.payload).target === member.id));
});
