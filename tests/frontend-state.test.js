import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiRequest, itemQuery, loadItems, writeItem } from '../client/src/api/items.js';
import { validateForm } from '../client/src/utils/itemForm.js';
import { inventorySummary } from '../client/src/utils/inventorySummary.js';
import { createReadGate, initialRead, readReducer, tableView } from '../client/src/state/inventory.js';

test('global summary counts zero rows and sums units independently of filters', () => {
  const rows = [{ quantity: 3, item_condition: 'good' }, { quantity: 0, item_condition: 'damaged' }, { quantity: 2, item_condition: 'maintenance' }];
  assert.deepEqual(inventorySummary(rows), { records: 3, total: 5n, good: 3n, damaged: 0n, maintenance: 2n });
  assert.equal(inventorySummary([]).total, 0n);
  assert.equal(inventorySummary(rows.filter(row => row.item_condition === 'maintenance')).records, 1);
});

test('query encoding omits unset filters and order without sort', () => {
  assert.equal(itemQuery({ category: '', order: 'desc' }), '');
  const query = new URLSearchParams(itemQuery({ search: "50%_! ' OR '1'='1", category: 'Café', condition: 'good', sort: 'name', order: 'desc' }));
  assert.equal(query.get('search'), "50%_! ' OR '1'='1");
  assert.equal(query.get('category'), 'Café');
  assert.deepEqual(query.getAll('order'), ['desc']);
});

test('form normalization matches API boundaries without empty-number coercion', () => {
  const item = { name: '  📷\t Projector ', category: ' AV\n Gear ', quantity: '0', item_condition: 'good' };
  assert.deepEqual(validateForm(item).item, { name: '📷 Projector', category: 'AV Gear', quantity: 0, item_condition: 'good' });
  for (const quantity of ['', ' ', '-1', '1.2', '1e2', '2147483648']) assert.ok(validateForm({ ...item, quantity }).errors.quantity);
  assert.deepEqual(validateForm({ ...item, name: '😀'.repeat(100), quantity: '2147483647' }).errors, {});
  assert.ok(validateForm({ ...item, name: '😀'.repeat(101) }).errors.name);
});

test('request invalidation rejects old reads even if abort is ignored', () => {
  const gate = createReadGate(), old = gate.start(), current = gate.start();
  assert.equal(old.isCurrent(), false); assert.equal(old.signal.aborted, true);
  assert.equal(current.isCurrent(), true);
  gate.invalidate(); assert.equal(current.isCurrent(), false);
  const success = readReducer(initialRead, { type: 'success', rows: [{ id: 1 }] });
  const failed = readReducer(success, { type: 'error', error: 'Failed' });
  assert.deepEqual(failed.rows, success.rows); assert.equal(failed.error, 'Failed');
  assert.equal(initialRead.rows, null); // Unknown totals cannot become healthy zeros.
});

test('API handles 204, safe errors, network and malformed success responses', async () => {
  assert.equal(await apiRequest('/items/1', { method: 'DELETE' }, async () => new Response(null, { status: 204 })), null);
  for (const status of [400, 404, 409, 500]) {
    await assert.rejects(apiRequest('/items', {}, async () => new Response('private SQL password', { status })), error => error.status === status && !error.message.includes('password'));
  }
  await assert.rejects(apiRequest('/items', {}, async () => { throw new Error('private network host'); }), /refresh before trying again/);
  await assert.rejects(loadItems({}, undefined, async () => new Response('<html>bad proxy</html>')), /unexpected response/);
  await assert.rejects(loadItems({}, undefined, async () => Response.json({})), /could not be read/);
  await assert.rejects(loadItems({}, undefined, async () => Response.json([null])), /could not be read/);
});

const writePayload = { name: 'Projector', category: 'Electronics', quantity: 0, item_condition: 'good' };

test('mutation acknowledgement requires the documented status and matching write result', async () => {
  for (const [method, id, status] of [['POST', undefined, 201], ['PUT', 7, 200]]) {
    let calls = 0;
    const result = await writeItem(method, id, writePayload, async (_path, options) => {
      calls++;
      assert.deepEqual(JSON.parse(options.body), writePayload);
      return Response.json({ id: 7, ...writePayload }, { status });
    });
    assert.equal(result.id, 7);
    assert.equal(calls, 1);
  }
  assert.equal(await writeItem('DELETE', 7, undefined, async () => ({
    status: 204, ok: true, json() { throw new Error('204 must not be parsed'); },
  })), null);
});

test('unexpected mutation success is unconfirmed and never automatically resubmitted', async () => {
  for (const [method, status, data] of [
    ['POST', 201, {}], ['POST', 204, null], ['PUT', 200, { error: 'unexpected shape' }],
    ['DELETE', 200, {}], ['POST', 200, { id: 7, ...writePayload }],
    ['PUT', 200, { id: 8, ...writePayload }], ['POST', 201, { id: '7', ...writePayload }],
    ['PUT', 200, { id: 7, ...writePayload, quantity: 1 }],
  ]) {
    let calls = 0;
    await assert.rejects(writeItem(method, method === 'POST' ? undefined : 7, writePayload, async () => {
      calls++;
      return status === 204 ? new Response(null, { status }) : Response.json(data, { status });
    }), error => error.status === 0 && /Could not confirm the change.*Refresh and check inventory/u.test(error.message));
    assert.equal(calls, 1);
  }
  await assert.rejects(writeItem('POST', undefined, writePayload, async () => new Response('<html>unconfirmed</html>', { status: 201 })), /Could not confirm the change/);
});

test('mutation timeout remains unconfirmed with exactly one write attempt', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0;
  const pending = writeItem('POST', undefined, writePayload, async (_path, { signal }) => {
    calls++;
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
  });
  const rejection = assert.rejects(pending, /Could not confirm the response.*refresh before trying again/u);
  t.mock.timers.tick(15000);
  await rejection;
  assert.equal(calls, 1);
});

test('retained empty results stay loading until current reads succeed, with errors distinct', () => {
  const empty = readReducer(initialRead, { type: 'success', rows: [] });
  const loading = readReducer(empty, { type: 'loading' });
  assert.equal(tableView(loading, empty, true), 'loading'); // Changed query, previous zero matches.
  assert.equal(tableView(loading, loading, false), 'loading'); // Add succeeded, full refresh pending.
  assert.equal(tableView(empty, empty, false), 'empty');
  assert.equal(tableView(empty, empty, true), 'no-match');
  const failed = readReducer(loading, { type: 'error', error: 'Failed' });
  assert.equal(tableView(failed, failed, false), 'error');
  assert.equal(tableView(failed, empty, true), 'error');
  const nonempty = readReducer(initialRead, { type: 'success', rows: [{ id: 7 }] });
  assert.equal(tableView(readReducer(nonempty, { type: 'loading' }), nonempty, true), 'rows');
});
