import { inventorySummary, formatNumber } from '../utils/inventorySummary.js';
const cards = [['records', 'Inventory records', 'Tracked items'], ['total', 'Total units', 'Across all conditions'],
  ['good', 'Good units', 'Ready to use'], ['damaged', 'Damaged units', 'Needs attention'], ['maintenance', 'Maintenance units', 'Under care']];
export default function SummaryCards({ state }) {
  const summary = state.rows ? inventorySummary(state.rows) : null;
  return <section aria-label="Inventory overview" className="summary-grid" aria-busy={state.loading}>
    {cards.map(([key, label, detail]) => <article className={`summary-card ${key}`} key={key}>
      <h2>{label}</h2><p className={`metric ${summary && formatNumber(summary[key]).length > 9 ? 'large-number' : ''}`}>{summary ? formatNumber(summary[key]) : '—'}</p>
      <p className="metric-detail">{['good', 'damaged', 'maintenance'].includes(key) && <span className={`dot ${key}`} aria-hidden="true" />}{detail}</p>
    </article>)}
  </section>;
}
