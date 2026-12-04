// Loopback development fixtures only. No MySQL driver or dotenv imports.
// String matching is an approximation, never evidence of MySQL collation.
export function fixtureRows(mode = 'demo') {
  const base = [
    ['Portable projector', 'Electronics', 3, 'good'],
    ['Wireless microphone', 'Audio equipment', 8, 'good'],
    ['Folding chair', 'Furniture', 24, 'good'],
    ['Extension cable', 'Accessories', 0, 'damaged'],
    ['Digital camera', 'Electronics', 2, 'maintenance'],
    ['Portable speaker', 'Audio equipment', 1, 'damaged'],
  ];
  if (mode === 'empty') return [];
  if (mode === 'worst') base.splice(0, base.length,
    ['Professional audiovisual conferencing equipment with wireless presentation and recording accessories'.slice(0, 100), 'Conference and audiovisual production equipment'.slice(0, 50), 2147483647, 'maintenance'],
    ['USB-C-DisplayPort-HDMI-Adapter-ConferenceRoom-Cabinet-Storage-International-Equipment-Model-2026'.padEnd(100, 'X'), 'InternationalConferenceProductionEquipmentStorage01'.slice(0, 50), 2147483647, 'damaged'],
    ['📷 Kamera organisasi 王秀英 Đặng', 'Multimedia', 0, 'good'],
    ["Projector 50%_! ' OR '1'='1", 'Cafe', 1, 'good'],
    ['Projector', 'Café', 2, 'good'], ['J', 'A', 1, 'maintenance']);
  const rows = base.map(([name, category, quantity, item_condition], i) => ({
    id: i + 1, name, category, quantity, item_condition,
    created_at: '2026-12-04 10:00:00', updated_at: '2026-12-04 10:00:00',
  }));
  if (mode === 'one') return rows.slice(0, 1).map(row => ({ ...row, quantity: 1 }));
  if (mode === 'large') return Array.from({ length: 1000 }, (_, i) => ({ ...rows[i % rows.length], id: i + 1, name: `Equipment ${i + 1}` }));
  return rows;
}

export function createMockPool(mode) {
  let rows = fixtureRows(mode);
  let nextId = rows.length + 1;
  const equal = (a, b) => a.toLocaleLowerCase('en-US') === b.toLocaleLowerCase('en-US');
  return {
    reset(value) { rows = fixtureRows(value); nextId = rows.length + 1; },
    async query() { return [[{ '1': 1 }]]; },
    async execute(sql, values = []) {
      if (sql.startsWith('SELECT')) {
        let result = [...rows]; let i = 0;
        if (sql.includes('name LIKE')) {
          const search = values[i++].slice(1, -1).replace(/!(.)/gu, '$1').toLocaleLowerCase('en-US');
          result = result.filter(row => row.name.toLocaleLowerCase('en-US').includes(search));
        }
        if (sql.includes('category =')) { const category = values[i++]; result = result.filter(row => equal(row.category, category)); }
        if (sql.includes('item_condition =')) { const condition = values[i++]; result = result.filter(row => row.item_condition === condition); }
        const sort = sql.match(/ORDER BY (name|quantity|updated_at) (ASC|DESC)/u);
        result.sort((a, b) => {
          if (!sort) return a.id - b.id;
          const left = a[sort[1]], right = b[sort[1]];
          const compare = typeof left === 'number' ? left - right : left.localeCompare(right);
          return (sort[2] === 'DESC' ? -compare : compare) || a.id - b.id;
        });
        return [result];
      }
      if (sql.startsWith('DELETE')) {
        const index = rows.findIndex(row => row.id === values[0]);
        if (index < 0) return [{ affectedRows: 0 }];
        rows.splice(index, 1); return [{ affectedRows: 1 }];
      }
      const [name, category, quantity, item_condition, id] = values;
      if (sql.startsWith('UPDATE') && !rows.some(row => row.id === id)) return [{ affectedRows: 0 }];
      if (rows.some(row => row.id !== id && equal(row.name, name) && equal(row.category, category) && row.item_condition === item_condition)) {
        throw Object.assign(new Error("Duplicate mock value for key 'items.uq_items_identity'"), { code: 'ER_DUP_ENTRY', errno: 1062 });
      }
      if (sql.startsWith('INSERT')) {
        const insertId = nextId++;
        rows.push({ id: insertId, name, category, quantity, item_condition, created_at: '2026-12-04 11:00:00', updated_at: '2026-12-04 11:00:00' });
        return [{ insertId }];
      }
      Object.assign(rows.find(row => row.id === id), { name, category, quantity, item_condition, updated_at: '2026-12-04 11:00:00' });
      return [{ affectedRows: 1 }];
    },
  };
}
