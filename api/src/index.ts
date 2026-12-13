import { buildApp } from './app.js';
import { createAnchorService, CkbAnchor, MockAnchor, type AnchorProvider } from './anchor.js';
import { config } from './config.js';
import { openDb } from './db.js';
import { registerExtras } from './extras.js';
import { createPayments } from './payments/index.js';
import { seed } from './seed.js';

const db = openDb(config.dbPath);
if (config.seedOnStart) seed(db);
const payments = createPayments();
const { app, engine } = await buildApp({ db, payments });
registerExtras(app, { db, payments });

const anchorProvider: AnchorProvider | null =
  config.anchorProvider === 'ckb' ? new CkbAnchor() : config.anchorProvider === 'mock' ? new MockAnchor() : null;
const anchors = createAnchorService(db, anchorProvider);
app.addHook('onClose', async () => anchors.stop());

engine.start();
anchors.start();
await app.listen({ port: config.port, host: '0.0.0.0' });
