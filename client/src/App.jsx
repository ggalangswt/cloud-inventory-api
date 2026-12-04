import { useEffect, useState } from 'react';
import { useInventory } from './hooks/useInventory.js';
import { itemQuery } from './api/items.js';
import { normalizeText } from './utils/itemForm.js';
import DashboardHeader from './components/DashboardHeader.jsx';
import SummaryCards from './components/SummaryCards.jsx';
import InventoryToolbar, { emptyCriteria } from './components/InventoryToolbar.jsx';
import InventoryTable from './components/InventoryTable.jsx';
import ItemDialog from './components/ItemDialog.jsx';
import DeleteDialog from './components/DeleteDialog.jsx';
import Notice from './components/Notice.jsx';
import { formatNumber } from './utils/inventorySummary.js';

export default function App() {
  const [criteria, setCriteria] = useState(emptyCriteria);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState('');
  const [pointer, setPointer] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(normalizeText(criteria.search)), 250);
    return () => clearTimeout(timer);
  }, [criteria.search]);
  const active = { ...criteria, search };
  const inventory = useInventory(active);
  const categories = [...new Set([...(inventory.full.rows || []).map(row => row.category), ...(criteria.category ? [criteria.category] : [])])];
  const filtered = !!itemQuery(active);
  const searchInvalid = [...normalizeText(criteria.search)].length > 100;
  function reset() { setSearch(''); setCriteria(emptyCriteria); }
  function open(kind, item) { setModal({ kind, item, motion: pointer }); }
  async function save(item) {
    const success = await inventory.mutate(modal.item ? 'PUT' : 'POST', modal.item?.id, item);
    if (success) { setModal(null); setNotice(modal.item ? 'Changes saved.' : 'Item added.'); }
  }
  async function remove() {
    const success = await inventory.mutate('DELETE', modal.item.id);
    if (success) { setModal(null); setNotice('Item deleted.'); }
  }
  const fullError = inventory.full.error;
  const tableError = filtered && inventory.table.error;
  return <div onPointerDown={() => setPointer(true)} onKeyDown={() => setPointer(false)}>
    {import.meta.env.DEV && <div className="dev-note">Local development · use the approved mock server for preview</div>}
    <main className="dashboard">
      <DashboardHeader pending={inventory.pending} onAdd={() => open('item')} />
      <SummaryCards state={inventory.full} />
      <div className="notice-space">
        {notice && <Notice onDismiss={() => setNotice('')}>{notice}{fullError || tableError ? ' The change succeeded, but refreshing failed. Retry to see the latest inventory.' : ''}</Notice>}
        {fullError && <Notice error onRetry={inventory.refresh}>Overview unavailable. {inventory.full.rows ? 'Showing previous totals. ' : ''}{fullError}</Notice>}
        {tableError && <Notice error onRetry={inventory.refresh}>Table unavailable. {inventory.table.rows ? 'Showing previous results. ' : ''}{tableError}</Notice>}
      </div>
      <section className="inventory-panel" aria-labelledby="inventory-title">
        <div className="section-heading"><div><h2 id="inventory-title">Inventory</h2><p>Manage equipment and keep quantities up to date.</p></div>
          <span className="result-count" role="status">{inventory.table.loading ? 'Updating…' : inventory.table.error ? 'Results may be outdated' : inventory.table.rows ? `${formatNumber(inventory.table.rows.length)} ${inventory.table.rows.length === 1 ? 'record' : 'records'}${filtered ? ' found' : ''}` : 'Not loaded'}</span></div>
        <InventoryToolbar criteria={criteria} setCriteria={setCriteria} categories={categories} disabled={inventory.pending} reset={reset} />
        {searchInvalid && <p className="filter-error" role="alert">Search must be at most 100 characters after spaces are normalized.</p>}
        <InventoryTable state={inventory.table} full={inventory.full} filtered={filtered} pending={inventory.pending} onAdd={() => open('item')} onReset={reset} onEdit={item => open('item', item)} onDelete={item => open('delete', item)} />
      </section>
      <footer className="page-footer"><span>Cloud Inventory</span><span>One place. Every item accounted for.</span></footer>
    </main>
    {modal?.kind === 'item' && <ItemDialog item={modal.item} motion={modal.motion} pending={inventory.pending} onSave={save} onCancel={() => setModal(null)} />}
    {modal?.kind === 'delete' && <DeleteDialog item={modal.item} motion={modal.motion} pending={inventory.pending} onDelete={remove} onCancel={() => setModal(null)} />}
  </div>;
}
