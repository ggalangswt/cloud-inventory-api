export default function DashboardHeader({ onAdd, pending }) {
  return <header className="dashboard-header">
    <div><p className="eyebrow"><span className="brand-mark" aria-hidden="true">▦</span> EQUIPMENT WORKSPACE</p>
      <h1 tabIndex={-1}>Cloud Inventory<br className="mobile-break" /> Management System</h1>
      <p className="subtitle">A clear view of your equipment, ready for what’s next.</p></div>
    <button className="button primary" disabled={pending} onClick={onAdd}><span aria-hidden="true">＋</span> Add item</button>
  </header>;
}
