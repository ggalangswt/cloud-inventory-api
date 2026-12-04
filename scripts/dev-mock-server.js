import express from 'express';
import { readFileSync } from 'node:fs';
import { createApp } from '../src/app.js';
import { createMockPool } from './mock-pool.js';

const pool = createMockPool('demo');
const app = express();
const modes = new Map([['demo', 'Demo data'], ['worst', 'Worst case'], ['empty', 'Empty'], ['one', 'One'], ['large', '1,000 rows']]);
app.get('/', (req, res, next) => {
  if (modes.has(req.query.data)) pool.reset(req.query.data);
  try {
    const html = readFileSync(new URL('../client/dist/index.html', import.meta.url), 'utf8');
    const controls = `<nav aria-label="Mock fixtures" style="position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:1;padding:8px 12px;border:1px solid #bbc2cc;border-radius:8px;background:#f4f6f9;font:12px system-ui;max-width:95vw;display:flex;gap:12px;overflow:auto;white-space:nowrap"><strong>MOCK ONLY</strong>${[...modes].map(([value, label]) => `<a style="color:#214cad" href="/?data=${value}">${label}</a>`).join('')}</nav>`;
    res.send(html.replace('</body>', `${controls}</body>`));
  } catch { next(); }
});
app.use(createApp(pool));
app.listen(3000, '127.0.0.1', () => console.log('MOCK ONLY: http://127.0.0.1:3000 — in-memory data, no .env or database connection'));
