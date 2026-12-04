import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('API-only startup survives a missing client build', async () => {
  const api = request(createApp({}, { clientDist: fileURLToPath(new URL('../client/no-build/', import.meta.url)) }));
  await api.get('/').expect(404, { error: 'Route not found' });
  await api.get('/health').expect(200, { status: 'ok' });
});

test('production root/assets coexist with API JSON, health and Swagger', { skip: !existsSync(new URL('../client/dist/index.html', import.meta.url)) }, async () => {
  const api = request(createApp({ execute: async () => [[]], query: async () => [[]] }));
  const root = await api.get('/').expect(200).expect('Content-Type', /html/);
  assert.match(root.text, /Cloud Inventory Management System/);
  const assets = [...readFileSync(new URL('../client/dist/index.html', import.meta.url), 'utf8').matchAll(/(?:src|href)="(\/assets\/[^" ]+)"/gu)].map(match => match[1]);
  assert.ok(assets.length >= 2);
  for (const asset of assets) await api.get(asset).expect(200).expect('Content-Type', /javascript|css/);
  await api.get('/items').expect(200, []);
  await api.get('/health/db').expect(200);
  await api.get('/docs/').expect(200).expect('Content-Type', /html/);
  for (const path of ['/items/999', '/items/unknown/path', '/assets/missing.js', '/unknown']) await api.get(path).expect(404, { error: 'Route not found' });
  await api.patch('/items/1').expect(404, { error: 'Route not found' });
  await api.post('/').send({}).expect(404, { error: 'Route not found' });
});
