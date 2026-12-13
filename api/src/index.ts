import { buildApp } from './app.js';
import { config } from './config.js';
import { openDb } from './db.js';
import { createPayments } from './payments/index.js';
import { seed } from './seed.js';

const db = openDb(config.dbPath);
if (config.seedOnStart) seed(db);
const payments = createPayments();
const { app, engine } = await buildApp({ db, payments });
engine.start();
await app.listen({ port: config.port, host: '0.0.0.0' });
