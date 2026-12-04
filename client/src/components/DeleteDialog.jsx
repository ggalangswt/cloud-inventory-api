import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
export default function DeleteDialog({ item, pending, onCancel, onDelete, motion }) {
  const [error, setError] = useState('');
  const locked = useRef(false);
  async function remove() {
    if (locked.current || pending) return;
    locked.current = true;
    setError('');
    try { await onDelete(); } catch (failure) { setError(failure.message); } finally { locked.current = false; }
  }
  return <Modal title="Delete item?" description="This removes the entire inventory record. This action cannot be undone." pending={pending} onCancel={onCancel} initialFocus="#cancel-delete" motion={motion}>
    <div className="delete-preview"><strong>{item.name}</strong><span>{item.category} · {item.item_condition}</span></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <footer className="dialog-footer"><button id="cancel-delete" className="button secondary" onClick={onCancel} disabled={pending}>Cancel</button><button className="button destructive" onClick={remove} disabled={pending}>{pending ? 'Deleting…' : 'Delete item'}</button></footer>
  </Modal>;
}
