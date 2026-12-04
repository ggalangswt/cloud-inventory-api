import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

const item = { name: 'Projector', category: 'Electronics', quantity: 3, item_condition: 'good' };

test('writes normalize whitespace before validating Unicode length and keep display case', async (t) => {
  const execute = t.mock.fn(async () => [{ insertId: 1, affectedRows: 1 }]);
  const api = request(createApp({ execute }));
  for (const method of ['post', 'put']) {
    const response = await api[method](method === 'post' ? '/items' : '/items/1')
      .send({ ...item, name: ' \tProjector\n  Stand\u00a0 ', category: '\tElectronics  ' })
      .expect(method === 'post' ? 201 : 200);
    assert.equal(response.body.name, 'Projector Stand');
    assert.equal(response.body.category, 'Electronics');
  }
  await api.post('/items').send({ ...item, name: '😀'.repeat(100), quantity: 2147483647 }).expect(201);
  await api.post('/items').send({ ...item, name: '😀'.repeat(101) }).expect(400);
  for (const quantity of [null, true, '0', -1, 0.1]) {
    await api.post('/items').send({ ...item, quantity }).expect(400);
  }
});

test('identity-key conflicts map to 409 on POST and PUT without driver detail', async () => {
  for (const key of ['uq_items_identity', 'items.uq_items_identity']) {
    const execute = async () => { throw Object.assign(new Error(`Duplicate secret for key '${key}'`), { errno: 1062 }); };
    const api = request(createApp({ execute }));
    for (const method of ['post', 'put']) {
      const response = await api[method](method === 'post' ? '/items' : '/items/1').send(item).expect(409);
      assert.match(response.body.error, /Edit its quantity/);
      assert.doesNotMatch(response.text, /secret|uq_items_identity/);
    }
  }
  const execute = async () => { throw Object.assign(new Error("Duplicate for key 'some_other_key'"), { code: 'ER_DUP_ENTRY' }); };
  await request(createApp({ execute })).post('/items').send(item).expect(500, { error: 'Internal server error' });
});

test('different categories/conditions and unchanged self-update reach the database', async (t) => {
  // This proves HTTP behavior only, not real MySQL uniqueness semantics.
  const execute = t.mock.fn(async () => [{ insertId: 2, affectedRows: 1, changedRows: 0 }]);
  const api = request(createApp({ execute }));
  await api.post('/items').send({ ...item, category: 'Other' }).expect(201);
  await api.post('/items').send({ ...item, item_condition: 'damaged' }).expect(201);
  await api.put('/items/2').send(item).expect(200);
  assert.equal(execute.mock.callCount(), 3);
});

test('combined filters bind values and escape literal wildcard characters', async (t) => {
  const execute = t.mock.fn(async () => [[]]);
  await request(createApp({ execute })).get('/items').query({
    search: "  50%_! ' OR '1'='1  ", category: '  Office\t Equipment ',
    condition: 'good', sort: 'quantity', order: 'desc',
  }).expect(200, []);
  const [sql, values] = execute.mock.calls[0].arguments;
  assert.equal(sql, "SELECT id, name, category, quantity, item_condition, created_at, updated_at FROM items WHERE name LIKE ? ESCAPE '!' AND category = ? AND item_condition = ? ORDER BY quantity DESC, id ASC");
  assert.deepEqual(values, ["%50!%!_!! ' OR '1'='1%", 'Office Equipment', 'good']);
  assert.doesNotMatch(sql, /OR '1'/);
});

test('each sort uses stable ID tie-breaker and filter-only queries keep ID order', async (t) => {
  const execute = t.mock.fn(async () => [[]]);
  const api = request(createApp({ execute }));
  for (const sort of ['name', 'quantity', 'updated_at']) {
    await api.get('/items').query({ sort }).expect(200);
    assert.ok(execute.mock.calls.at(-1).arguments[0].endsWith(`ORDER BY ${sort} ASC, id ASC`));
  }
  await api.get('/items?condition=maintenance').expect(200);
  assert.ok(execute.mock.calls.at(-1).arguments[0].endsWith('WHERE item_condition = ? ORDER BY id'));
  await api.get('/items?search=%20%20').expect(200);
  assert.ok(!execute.mock.calls.at(-1).arguments[0].includes('WHERE'));
});

test('invalid or ambiguous query parameters never execute SQL', async (t) => {
  const execute = t.mock.fn();
  const api = request(createApp({ execute }));
  for (const query of [
    'search=a&search=b', 'category=a&category=b', 'search[]=a', 'search[x]=a',
    '__proto__=x', 'unknown=x', 'category=', 'condition=', 'condition=Good',
    'sort=', 'sort=id', 'sort=name%3BDROP', 'order=asc', 'sort=name&order=ASC',
    'sort=name&order=', 'sort=name&sort=quantity', `search=${'x'.repeat(101)}`,
    `category=${'x'.repeat(51)}`,
  ]) await api.get(`/items?${query}`).expect(400, { error: 'Invalid item query' });
  assert.equal(execute.mock.callCount(), 0);
});

test('mock database outage and recovery preserve health and generic CRUD status', async () => {
  let down = true;
  const run = async () => {
    if (down) throw new Error('private SQL hostname password');
    return [[]];
  };
  const api = request(createApp({ query: run, execute: run }));
  await api.get('/health').expect(200);
  await api.get('/health/db').expect(503, { error: 'Database unavailable' });
  await api.get('/items').expect(500, { error: 'Internal server error' });
  down = false;
  await api.get('/health/db').expect(200);
  await api.get('/items').expect(200, []);
});
