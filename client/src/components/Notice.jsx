export default function Notice({ children, error = false, onRetry, onDismiss }) {
  return <div className={`notice ${error ? 'error' : 'success'}`} role={error ? 'alert' : 'status'}>
    <span className="notice-symbol" aria-hidden="true">{error ? '!' : '✓'}</span><p>{children}</p>
    {onRetry && <button className="button quiet" onClick={onRetry}>Retry</button>}
    {onDismiss && <button className="button quiet" aria-label="Dismiss notice" onClick={onDismiss}>Dismiss</button>}
  </div>;
}
