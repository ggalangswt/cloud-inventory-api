import { MAX_SQL_INT, ITEM_CONDITIONS, normalizeText, isValidItem } from '../domain/item.js';

const SORT_COLUMNS = new Map([['name', 'name'], ['quantity', 'quantity'], ['updated_at', 'updated_at']]);
const QUERY_KEYS = new Set(['search', 'category', 'condition', 'sort', 'order']);

export function validateItemQuery(req, res, next) {
  const params = new URL(req.originalUrl, 'http://localhost').searchParams;
  const query = {};
  for (const [key, value] of params) {
    if (!QUERY_KEYS.has(key) || Object.hasOwn(query, key)) {
      return res.status(400).json({ error: 'Invalid item query' });
    }
    query[key] = value;
  }
  for (const key of ['search', 'category']) {
    if (Object.hasOwn(query, key)) query[key] = normalizeText(query[key]);
  }
  if (
    (query.search !== undefined && [...query.search].length > 100) ||
    (query.category !== undefined && (!query.category || [...query.category].length > 50)) ||
    (query.condition !== undefined && !ITEM_CONDITIONS.has(query.condition)) ||
    (query.sort !== undefined && !SORT_COLUMNS.has(query.sort)) ||
    (query.order !== undefined && (!query.sort || !['asc', 'desc'].includes(query.order)))
  ) return res.status(400).json({ error: 'Invalid item query' });

  res.locals.itemQuery = query;
  next();
}

function identityConflict(error, res) {
  // Only the reviewed identity key is a user conflict. Never expose driver text.
  if ((error.code === 'ER_DUP_ENTRY' || error.errno === 1062) &&
      /for key ['`](?:[^'`]+\.)?uq_items_identity['`]/u.test(error.sqlMessage ?? error.message ?? '')) {
    res.status(409).json({ error: 'An item with this name, category and condition already exists. Edit its quantity instead.' });
    return true;
  }
  return false;
}

export function validateItemId(req, res, next, rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1 || id > MAX_SQL_INT || String(id) !== rawId) {
    return res.status(400).json({ error: 'Invalid item ID' });
  }

  res.locals.itemId = id;
  next();
}

export function validateItem(req, res, next) {
  const name = normalizeText(req.body?.name);
  const category = normalizeText(req.body?.category);
  const { quantity, item_condition } = req.body ?? {};

  if (!isValidItem({ name, category, quantity, item_condition }) || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Invalid item payload' });
  }

  res.locals.item = { name, category, quantity, item_condition };
  next();
}

export function createItemController(pool) {
  return {
    async create(req, res) {
      const item = res.locals.item;
      let result;
      try {
        [result] = await pool.execute(
          'INSERT INTO items (name, category, quantity, item_condition) VALUES (?, ?, ?, ?)',
          [item.name, item.category, item.quantity, item.item_condition],
        );
      } catch (error) {
        if (identityConflict(error, res)) return;
        throw error;
      }
      res.status(201).json({ id: result.insertId, ...item });
    },

    async list(req, res) {
      const query = res.locals.itemQuery;
      const clauses = [];
      const values = [];
      if (query.search) {
        clauses.push("name LIKE ? ESCAPE '!'");
        values.push(`%${query.search.replace(/[!%_]/gu, '!$&')}%`);
      }
      if (query.category !== undefined) {
        clauses.push('category = ?');
        values.push(query.category);
      }
      if (query.condition !== undefined) {
        clauses.push('item_condition = ?');
        values.push(query.condition);
      }
      const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
      const order = query.sort
        ? `${SORT_COLUMNS.get(query.sort)} ${(query.order ?? 'asc').toUpperCase()}, id ASC`
        : 'id';
      const sql = `SELECT id, name, category, quantity, item_condition, created_at, updated_at FROM items${where} ORDER BY ${order}`;
      const [rows] = await pool.execute(sql, ...(values.length ? [values] : []));

      res.json(rows);
    },

    async update(req, res) {
      const id = res.locals.itemId;
      const item = res.locals.item;
      let result;
      try {
        [result] = await pool.execute(
          'UPDATE items SET name = ?, category = ?, quantity = ?, item_condition = ? WHERE id = ?',
          [item.name, item.category, item.quantity, item.item_condition, id],
        );
      } catch (error) {
        if (identityConflict(error, res)) return;
        throw error;
      }
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Item not found' });
      }

      res.json({ id, ...item });
    },

    async remove(req, res) {
      const [result] = await pool.execute('DELETE FROM items WHERE id = ?', [res.locals.itemId]);

      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Item not found' });
      }

      res.status(204).end();
    },
  };
}
