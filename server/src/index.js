import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import api from './routes/api.js';

const parseOrigins = (value = '') => [...new Set(value.split(',').map((entry) => entry.trim()).filter(Boolean))];
const defaultOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://0.0.0.0:5173'];
const allowedOrigins = [...new Set([...defaultOrigins, ...parseOrigins(process.env.CLIENT_ORIGIN)])];

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('tiny'));
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));
app.use('/api/admissions/applications', rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false }));
app.post('/api/account-requests', rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false }));
app.use('/api', api);
app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ message: 'An unexpected server error occurred.' }); });

export default app;

export async function startServer() {
 const port = Number(process.env.PORT) || 4000;
 try {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required. Copy server/.env.example to server/.env and configure it.');
  await mongoose.connect(process.env.MONGODB_URI);
  app.listen(port, () => console.log(`Queens Model School API listening on port ${port}`));
 } catch (error) { console.error(`Server startup failed: ${error.message}`); process.exit(1); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await startServer();
