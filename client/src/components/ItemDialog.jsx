import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { validateForm } from '../utils/itemForm.js';
export default function ItemDialog({ item, pending, onCancel, onSave, motion }) {
  const [fields, setFields] = useState(item ? { ...item, quantity: String(item.quantity) } : { name: '', category: '', quantity: '', item_condition: 'good' });
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const submitLock = useRef(false);
  const { errors } = validateForm(fields);
  const change = key => event => setFields(value => ({ ...value, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    if (submitLock.current || pending) return;
    const result = validateForm(fields);
    setTouched({ name: true, category: true, quantity: true, item_condition: true });
    if (Object.keys(result.errors).length) {
      event.currentTarget.querySelector(`[name="${Object.keys(result.errors)[0]}"]`)?.focus();
      return;
    }
    submitLock.current = true;
    setError('');
    try { await onSave(result.item); } catch (failure) { setError(failure.message); } finally { submitLock.current = false; }
  }
  function inputProps(key) {
    return { id: `item-${key}`, name: key, value: fields[key], onChange: change(key), disabled: pending,
      onBlur: () => setTouched(value => ({ ...value, [key]: true })),
      'aria-invalid': !!(touched[key] && errors[key]), 'aria-describedby': `help-${key}` };
  }
  return <Modal title={item ? 'Edit item' : 'Add item'} description={item ? 'Update this record. Changes apply to the same inventory item.' : 'Keep one record for each name, category and condition.'} pending={pending} onCancel={onCancel} initialFocus="#item-name" motion={motion}>
    <form onSubmit={submit} noValidate>
      <div className="form-field"><label htmlFor="item-name">Item name</label><input {...inputProps('name')} autoComplete="off" placeholder="e.g. Portable projector" />
        <small id="help-name" className={touched.name && errors.name ? 'field-error' : ''}>{touched.name && errors.name || 'Up to 100 characters after spaces are normalized.'}</small></div>
      <div className="form-field"><label htmlFor="item-category">Category</label><input {...inputProps('category')} autoComplete="off" placeholder="e.g. Electronics" />
        <small id="help-category" className={touched.category && errors.category ? 'field-error' : ''}>{touched.category && errors.category || 'Up to 50 characters. Use a clear, consistent category.'}</small></div>
      <div className="form-row"><div className="form-field"><label htmlFor="item-quantity">Quantity</label><input {...inputProps('quantity')} type="text" inputMode="numeric" placeholder="0" autoComplete="off" />
        <small id="help-quantity" className={touched.quantity && errors.quantity ? 'field-error' : ''}>{touched.quantity && errors.quantity || 'Whole units, including zero.'}</small></div>
        <div className="form-field"><label htmlFor="item-item_condition">Condition</label><select {...inputProps('item_condition')}><option value="good">Good</option><option value="damaged">Damaged</option><option value="maintenance">Maintenance</option></select><small id="help-item_condition">Current equipment condition.</small></div></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <footer className="dialog-footer"><button type="button" className="button secondary" onClick={onCancel} disabled={pending}>Cancel</button><button className="button primary" disabled={pending}>{pending ? 'Saving…' : item ? 'Save changes' : 'Add item'}</button></footer>
    </form>
  </Modal>;
}
