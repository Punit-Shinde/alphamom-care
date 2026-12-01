import { config } from './config.js';
import { createDatabase } from './db.js';
import { createApp } from './app.js';
import { runNotificationTick } from './services/notificationEngine.js';

const db = createDatabase(config.dbPath);
const app = createApp(db);

const server = app.listen(config.port, () => {
  console.log(`AlphaMom Care API running on http://localhost:${config.port}`);
  runNotificationTick(db);
});

const schedulerInterval = setInterval(() => {
  try {
    runNotificationTick(db);
  } catch (err) {
    console.error('[Scheduler Error]', err);
  }
}, 60_000);

process.on('SIGINT', () => {
  clearInterval(schedulerInterval);
  server.close(() => process.exit(0));
});
