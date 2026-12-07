import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createPregnancyRouter } from './routes/pregnancyRoutes.js';
import { createMedicineRouter } from './routes/medicineRoutes.js';
import { createChildRouter } from './routes/childRoutes.js';
import { createAppointmentRouter } from './routes/appointmentRoutes.js';
import { createDashboardRouter } from './routes/dashboardRoutes.js';

export function createApp(db: DatabaseSync) {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: false,
    })
  );
  // The restore route parses its own larger body, after authentication
  const jsonBody = express.json({ limit: '1mb' });
  app.use((req, res, next) => (req.path === '/api/account/restore' ? next() : jsonBody(req, res, next)));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'AlphaMom Care',
      tagline: 'Care for Every Little Beginning.',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', createAuthRouter(db));
  app.use('/api', createPregnancyRouter(db));
  app.use('/api', createMedicineRouter(db));
  app.use('/api', createChildRouter(db));
  app.use('/api', createAppointmentRouter(db));
  app.use('/api', createDashboardRouter(db));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  return app;
}
