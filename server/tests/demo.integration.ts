import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'demo-fixture-tests';
process.env.MONGODB_URI = 'mongodb://127.0.0.1/unused';
process.env.CLIENT_URL = 'http://localhost:3000';
const {prepareAccounts} = require('../src/config/demo');
const {env} = require('../src/config/env');
const {User} = require('../src/models/User');

test('demo bootstrap and reset are scoped, repeatable and blocked in production', async () => {
  const repl = await MongoMemoryReplSet.create({replSet:{count:1}});
  try {
    await mongoose.connect(repl.getUri());
    const db = mongoose.connection.db!;
    env.NODE_ENV = 'development';
    await prepareAccounts();
    const first = await User.find().sort('email');
    assert.deepEqual(first.map((u:any)=>u.role),['admin','citizen']);
    await prepareAccounts();
    assert.deepEqual((await User.find().sort('email')).map((u:any)=>u.id), first.map((u:any)=>u.id));
    await db.collection('incidents').insertOne({title:'Sample'});
    await db.collection('unrelated').insertOne({preserve:true});
    await prepareAccounts(true);
    assert.equal(await db.collection('incidents').countDocuments(),0);
    assert.equal(await db.collection('unrelated').countDocuments(),1);
    assert.equal(await User.countDocuments(),2);
    assert.equal(await User.exists({_id:first[0]._id}),null);
    env.NODE_ENV = 'production';
    await assert.rejects(prepareAccounts(true), /development/);
    await assert.rejects(prepareAccounts(), /development accounts/);
  } finally {
    await mongoose.disconnect();
    await repl.stop();
  }
});
