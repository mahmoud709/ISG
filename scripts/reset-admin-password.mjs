import fs from 'node:fs';
import crypto from 'node:crypto';
import { emitKeypressEvents } from 'node:readline';
import { MongoClient } from 'mongodb';
import { newId } from '../lib/mongo.js';

function readEnvFile() {
  const file = new URL('../.env', import.meta.url);
  if (!fs.existsSync(file)) throw new Error('The project .env file is missing.');
  const values = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || match[1].startsWith('#')) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    values[match[1]] = value;
  }
  return values;
}

function prompt(label, { hidden = false } = {}) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== 'function') {
      reject(new Error('Run this command in an interactive terminal.'));
      return;
    }
    emitKeypressEvents(input);
    process.stdout.write(label);
    let value = '';
    const previousRaw = input.isRaw;
    const finish = (error) => {
      input.off('keypress', onKeypress);
      input.setRawMode(previousRaw);
      input.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const onKeypress = (character, key = {}) => {
      if (key.ctrl && key.name === 'c') return finish(new Error('Cancelled.'));
      if (key.name === 'return' || key.name === 'enter') return finish();
      if (key.name === 'backspace') {
        if (value.length) {
          value = value.slice(0, -1);
          if (hidden) process.stdout.write('\b \b');
        }
        return;
      }
      if (character && !key.ctrl && !key.meta && character !== '\u0000') {
        value += character;
        if (hidden) process.stdout.write('*');
        else process.stdout.write(character);
      }
    };
    input.setRawMode(true);
    input.resume();
    process.stdin.setEncoding('utf8');
    process.stdin.on('keypress', onKeypress);
    if (hidden) process.stdin.setRawMode(true);
  });
}

let client;
try {
  const env = readEnvFile();
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI is missing from .env.');
  const identifier = (await prompt('Administrator email or username: ')).trim().toLowerCase();
  if (!identifier) throw new Error('Enter an administrator email or username.');

  const password = await prompt('New password (minimum 12 characters): ', { hidden: true });
  const confirmation = await prompt('Repeat new password: ', { hidden: true });
  if (password.length < 12) throw new Error('The password must be at least 12 characters.');
  if (password !== confirmation) throw new Error('The passwords do not match.');

  client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  await client.connect();
  const db = client.db(env.MONGODB_DB || 'isg_files');
  const users = db.collection('users');
  const admin = await users.findOne({
    role: 'admin',
    active: { $ne: false },
    $or: [{ email: identifier }, { username: identifier }],
  });
  if (!admin) throw new Error('No active administrator matches that email or username.');

  process.stdout.write(`Target administrator: ${admin.email}\nType RESET to continue: `);
  const confirmationWord = await prompt('');
  if (confirmationWord !== 'RESET') throw new Error('Reset cancelled.');

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  await users.updateOne(
    { _id: admin._id },
    { $set: { salt, passwordHash: hash, passwordChangedAt: new Date(), authVersion: (admin.authVersion || 0) + 1 } },
  );
  await db.collection('activities').insertOne({
    _id: newId('act'), fileId: null, folderId: null, actorId: admin._id,
    actorName: admin.name || admin.email, action: 'admin_password_recovery',
    detail: 'Administrator password reset from the local recovery utility',
    meta: {}, at: new Date(),
  });
  process.stdout.write('Administrator password reset. Existing sessions have been revoked.\n');
} catch (error) {
  process.stderr.write(`${error.message || 'Password reset failed.'}\n`);
  process.exitCode = 1;
} finally {
  await client?.close().catch(() => {});
}
