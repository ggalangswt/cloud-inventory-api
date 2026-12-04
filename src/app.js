import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';
import { createHealthRouter } from './routes/health.routes.js';
import { createItemRouter } from './routes/item.routes.js';

const openapi = parse(readFileSync(new URL('../docs/openapi.yaml', import.meta.url), 'utf8'));
const defaultClientDist = fileURLToPath(new URL('../client/dist/', import.meta.url));

export function createApp(pool, { clientDist = defaultClientDist } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());
  app.use('/health', createHealthRouter(pool));
  app.use('/items', createItemRouter(pool));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));

  // Only this single-page root and its build assets serve HTML/static files.
  // Missing builds retain API-only startup; unknown API paths stay JSON 404.
  app.use('/assets', express.static(path.join(clientDist, 'assets'), { index: false, immutable: true, maxAge: '1y' }));
  app.get('/', (req, res, next) => {
    const index = path.join(clientDist, 'index.html');
    if (!existsSync(index)) return next();
    res.set('Cache-Control', 'no-cache').sendFile(index);
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body too large' });
    }

    if (error.status === 400) {
      return res.status(400).json({ error: 'Invalid request' });
    }

    if (error.status === 415) {
      return res.status(415).json({ error: 'Unsupported request encoding' });
    }

    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
