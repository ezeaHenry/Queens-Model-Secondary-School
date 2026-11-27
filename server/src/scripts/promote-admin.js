import 'dotenv/config';
import mongoose from 'mongoose';
import { createInterface } from 'node:readline/promises';
import { User } from '../models/index.js';

const { MONGODB_URI } = process.env;
if (!MONGODB_URI) {
  console.error('MONGODB_URI is required. Configure it in server/.env first.');
  process.exit(1);
}

let prompt;
try {
  prompt = createInterface({ input: process.stdin, output: process.stdout });
  const email = (await prompt.question('Existing administrator email to promote: ')).trim().toLowerCase();
  const confirmation = (await prompt.question(`Type ${email} to confirm this role change: `)).trim().toLowerCase();
  prompt.close();
  prompt = null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || confirmation !== email) throw new Error('Confirmation failed. No account was changed.');

  await mongoose.connect(MONGODB_URI);
  if (await User.exists({ role: 'super_admin' })) throw new Error('A Super Admin already exists. No account was changed.');
  const account = await User.findOne({ email, role: 'administrator' });
  if (!account) throw new Error('No existing Administrator account matches that email. No account was created.');
  account.role = 'super_admin';
  account.tokenVersion = (account.tokenVersion || 0) + 1;
  await account.save();
  console.log(`Existing account ${email} is now the Super Admin. Its password and linked school records were preserved; prior sessions were revoked.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  prompt?.close();
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
