import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { createRateLimiter } from './security.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createPregnancyRouter } from './routes/pregnancyRoutes.js';
import { createMedicineRouter } from './routes/medicineRoutes.js';
import { createChildRouter } from './routes/childRoutes.js';
import { createAppointmentRouter } from './routes/appointmentRoutes.js';
import { createDashboardRouter } from './routes/dashboardRoutes.js';
import { createCareExtrasRouter } from './routes/careExtrasRoutes.js';
import { createDailyLogRouter } from './routes/dailyLogRoutes.js';
import { createAlphiRouter } from './routes/alphiRoutes.js';

export function createApp(db: DatabaseSync) {
  const app = express();
  app.disable('x-powered-by');
  // Behind a reverse proxy (nginx, a load balancer) req.ip is the proxy unless this is set
  if (config.trustProxy) {
    const n = Number(config.trustProxy);
    app.set('trust proxy', Number.isFinite(n) ? n : config.trustProxy);
  }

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

  // Every API call from one IP: generous for the app, a wall for scripted floods and brute force
  app.use('/api', createRateLimiter(600, 60_000, 'api'));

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
  app.use('/api', createCareExtrasRouter(db));
  app.use('/api', createDailyLogRouter(db));
  app.use('/api', createAlphiRouter(db));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  // Last stop for errors nothing else handled (bad JSON, body too large): a short message, never a
  // stack trace or internal error text.
  app.use((err: { status?: number; statusCode?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error('[AlphaMom Care] Unhandled error', err);
    const message =
      err.type === 'entity.parse.failed'
        ? 'Invalid JSON body.'
        : err.type === 'entity.too.large'
          ? 'Request body is too large.'
          : status < 500
            ? 'Bad request.'
            : 'Something went wrong. Please try again.';
    res.status(status).json({ error: message });
  });

  return app;
}
