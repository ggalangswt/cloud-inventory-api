import { formatNumber } from '../utils/inventorySummary.js';
import { tableView } from '../state/inventory.js';
export default function InventoryTable({ state, full, filtered, onAdd, onReset, onEdit, onDelete, pending }) {
  const view = tableView(state, full, filtered);
  if (view === 'loading' || view === 'error') return <div className="table-state" role="status">
    {view === 'loading' ? <><div className="skeleton-lines" aria-hidden="true"><i /><i /><i /></div>Loading inventory…</> : 'Inventory could not be loaded. Use Retry above to reconnect.'}
  </div>;
  if (view === 'empty' || view === 'no-match') {
    const empty = view === 'empty';
    return <div className="table-state"><span className="empty-icon" aria-hidden="true">▦</span>
      <h3>{empty ? 'No inventory items yet' : 'No items match your filters'}</h3>
      <p>{empty ? 'Add your first item to start keeping everything in view.' : 'Try a different search or reset your filters.'}</p>
      <button className="button secondary" onClick={empty ? onAdd : onReset} disabled={pending}>{empty ? 'Add item' : 'Reset filters'}</button>
    </div>;
  }
  return <div className="table-scroll" role="region" aria-label="Inventory table, scroll horizontally on smaller screens" tabIndex={0} aria-busy={state.loading}>
    <table><caption className="sr-only">Inventory items with quantities, conditions and available actions</caption>
      <colgroup><col className="name-col" /><col className="category-col" /><col className="quantity-col" /><col className="condition-col" /><col className="actions-col" /></colgroup>
      <thead><tr><th scope="col">Name</th><th scope="col">Category</th><th scope="col" className="numeric">Quantity</th><th scope="col">Condition</th><th scope="col" className="actions-heading">Actions</th></tr></thead>
      <tbody>{state.rows.map(row => <tr key={row.id}>
        <th scope="row" className="item-name">{row.name}</th><td className="category-cell">{row.category}</td><td className="numeric">{formatNumber(row.quantity)}</td>
        <td><span className={`badge ${row.item_condition}`}><span className={`dot ${row.item_condition}`} aria-hidden="true" />{row.item_condition[0].toUpperCase() + row.item_condition.slice(1)}</span></td>
        <td><div className="row-actions"><button className="button quiet" disabled={pending || state.loading || !!state.error} onClick={event => onEdit(row, event.currentTarget)} aria-label={`Edit ${row.name}`}>Edit</button><button className="button quiet danger-text" disabled={pending || state.loading || !!state.error} onClick={event => onDelete(row, event.currentTarget)} aria-label={`Delete ${row.name}`}>Delete</button></div></td>
      </tr>)}</tbody>
    </table>
  </div>;
}
