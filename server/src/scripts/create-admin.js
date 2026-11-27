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

async function readPassword() {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Run this command in an interactive terminal or set BOOTSTRAP_ADMIN_PASSWORD in server/.env.');
  }
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    let password = '';
    const finish = (error) => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(password);
    };
    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u0003' || character === '\u0004') return finish(new Error('Password entry cancelled.'));
        if (character === '\u007f' || character === '\b') {
          if (password.length) {
            password = [...password].slice(0, -1).join('');
            process.stdout.write('\b \b');
          }
        } else if (character >= ' ') {
          password += character;
          process.stdout.write('*');
        }
      }
    };
    process.stdout.write('Administrator password (hidden, minimum 12 characters): ');
    input.setRawMode(true);
    input.resume();
    input.on('data', onData);
  });
}

let prompt;
try {
  let name = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  let email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
  let password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!name || !email || !password) {
    prompt = createInterface({ input: process.stdin, output: process.stdout });
    if (!name) name = (await prompt.question('Administrator name: ')).trim();
    if (!email) email = (await prompt.question('Administrator email: ')).trim();
    prompt.close();
    prompt = null;
    if (!password) password = await readPassword();
  }
  if (!name) throw new Error('Administrator name is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) throw new Error('Enter a valid administrator email address.');
  if (!strongPassword(password)) throw new Error('Use a password of at least 14 characters with uppercase, lowercase, a number, and a symbol.');

  await mongoose.connect(MONGODB_URI);
  if (await User.exists({ role: { $in: ['super_admin', 'administrator'] } })) throw new Error('An administrator account already exists. No account was changed; use local recovery or promotion tools if needed.');
  const normalizedEmail = email.toLowerCase();
  if (await User.exists({ email: normalizedEmail })) throw new Error('An account already exists for that email.');
  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({ name, email: normalizedEmail, passwordHash, role: 'super_admin' });
  console.log(`Initial Super Admin account created for ${normalizedEmail}. Sign in at /admin/login.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  prompt?.close();
  await mongoose.disconnect();
}

function strongPassword(value = '') {
  return value.length >= 14 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value);
}
