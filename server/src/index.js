import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { db } from './db/database.js';
import { seedDemoDatabase } from './seed/demoData.js';
import apiRouter from './routes/api.js';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true); // Allow Vercel preview/demo origins cleanly
    },
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => {
  res.json({
    name: 'DisasterLens Intelligence API',
    status: 'running',
    dbProvider: db.provider,
    healthEndpoint: '/api/health',
  });
});

app.use('/api', apiRouter);

app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(500).json({
    error: err.message || 'An unexpected server error occurred.',
  });
});

async function bootstrap() {
  try {
    const existing = await db.getAll('incidents');
    if (existing.length === 0) {
      console.log('Empty database detected — seeding Cyclone Kaveri demo dataset...');
      const summary = await seedDemoDatabase();
      console.log('Initial seed complete:', summary);
    }
  } catch (err) {
    console.error('Database bootstrap check failed:', err.message);
  }

  app.listen(env.port, () => {
    console.log(`DisasterLens server listening on http://localhost:${env.port} (DB: ${db.provider})`);
  });
}

bootstrap();
