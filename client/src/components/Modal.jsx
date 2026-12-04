import { useEffect, useRef } from 'react';
export default function Modal({ title, description, pending, onCancel, children, initialFocus, motion }) {
  const ref = useRef(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  useEffect(() => {
    const previous = document.activeElement;
    ref.current.showModal();
    const target = initialFocus ? ref.current.querySelector(initialFocus) : null;
    target?.focus();
    return () => {
      ref.current?.close();
      if (previous?.isConnected && !previous.disabled) previous.focus();
      else document.querySelector('h1')?.focus();
    };
  }, []);
  function trapFocus(event) {
    if (event.key !== 'Tab') return;
    const controls = [...ref.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')];
    const first = controls[0], last = controls.at(-1);
    if (!first) { event.preventDefault(); ref.current.focus(); }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  return <dialog ref={ref} tabIndex={-1} onKeyDown={trapFocus} className={`modal ${motion ? 'pointer-motion' : ''}`} aria-labelledby="dialog-title" aria-describedby="dialog-description"
    onCancel={event => { event.preventDefault(); if (!pending) cancelRef.current(); }}>
    <div className="modal-heading"><div><p className="eyebrow">INVENTORY</p><h2 id="dialog-title">{title}</h2></div>
      <button className="button quiet close" type="button" aria-label="Close dialog" disabled={pending} onClick={onCancel}>×</button></div>
    <p id="dialog-description" className="dialog-description">{description}</p>{children}
  </dialog>;
}
