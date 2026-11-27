import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { createInterface } from 'node:readline/promises';
import { User } from '../models/index.js';

const { MONGODB_URI } = process.env;
if (!MONGODB_URI) {
  console.error('MONGODB_URI is required. Configure it in server/.env first.');
  process.exit(1);
}

function readHidden(promptText) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') throw new Error('Run this recovery command in an interactive terminal.');
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    let value = '';
    const finish = error => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const onData = chunk => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u0003' || character === '\u0004') return finish(new Error('Password reset cancelled.'));
        if (character === '\u007f' || character === '\b') {
          if (value.length) { value = [...value].slice(0, -1).join(''); process.stdout.write('\b \b'); }
        } else if (character >= ' ') { value += character; process.stdout.write('*'); }
      }
    };
    process.stdout.write(promptText);
    input.setRawMode(true);
    input.resume();
    input.on('data', onData);
  });
}

let prompt;
try {
  prompt = createInterface({ input: process.stdin, output: process.stdout });
  const email = (await prompt.question('Existing administrator email: ')).trim().toLowerCase();
  prompt.close();
  prompt = null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  const password = await readHidden('New password (hidden, 14+ chars, upper/lower/number/symbol): ');
  const confirmation = await readHidden('Confirm new password: ');
  if (password !== confirmation) throw new Error('Passwords do not match. No account was changed.');
  if (!strongPassword(password)) throw new Error('Use at least 14 characters including uppercase, lowercase, a number, and a symbol.');

  await mongoose.connect(MONGODB_URI);
  const account = await User.findOne({ email, role: { $in: ['super_admin', 'administrator'] } }).select('+passwordHash');
  if (!account) throw new Error('No administrator account matches that email. No account was created.');
  account.passwordHash = await bcrypt.hash(password, 12);
  account.passwordChangedAt = new Date();
  account.tokenVersion = (account.tokenVersion || 0) + 1;
  await account.save();
  console.log(`Password reset for the existing ${account.role === 'super_admin' ? 'Super Admin' : 'Administrator'} account ${email}. Other school records were not changed.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  prompt?.close();
  if (mongoose.connection.readyState) await mongoose.disconnect();
}

function strongPassword(value = '') {
  return value.length >= 14 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value);
}
