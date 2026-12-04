export const emptyCriteria = { search: '', category: '', condition: '', sort: '', order: 'asc' };
export default function InventoryToolbar({ criteria, setCriteria, categories, disabled, reset }) {
  const change = key => event => setCriteria(value => ({ ...value, [key]: event.target.value }));
  return <div className="toolbar">
    <div className="search-field"><label htmlFor="search">Search inventory</label>
      <div className="search-input"><span aria-hidden="true">⌕</span><input id="search" type="search" value={criteria.search} onChange={change('search')} disabled={disabled} placeholder="Search by item name…" autoComplete="off" /></div></div>
    <div><label htmlFor="category-filter">Category</label><select id="category-filter" value={criteria.category} onChange={change('category')} disabled={disabled}>
      <option value="">All categories</option>{categories.map(category => <option key={category} value={category}>{category}</option>)}
    </select></div>
    <div><label htmlFor="condition-filter">Condition</label><select id="condition-filter" value={criteria.condition} onChange={change('condition')} disabled={disabled}>
      <option value="">All conditions</option><option value="good">Good</option><option value="damaged">Damaged</option><option value="maintenance">Maintenance</option>
    </select></div>
    <div><label htmlFor="sort">Sort by</label><select id="sort" value={criteria.sort} onChange={change('sort')} disabled={disabled}>
      <option value="">Default (ID)</option><option value="name">Name</option><option value="quantity">Quantity</option><option value="updated_at">Last updated</option>
    </select></div>
    <div><label htmlFor="order">Direction</label><select id="order" value={criteria.order} onChange={change('order')} disabled={disabled || !criteria.sort}>
      <option value="asc">Ascending</option><option value="desc">Descending</option>
    </select></div>
    <button className="button quiet reset" onClick={reset} disabled={disabled}>Reset</button>
  </div>;
}
