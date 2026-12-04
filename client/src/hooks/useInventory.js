import { useEffect, useReducer, useRef, useState } from 'react';
import { writeItem, itemQuery, loadItems } from '../api/items.js';
import { createReadGate, initialRead, readReducer } from '../state/inventory.js';

export function useInventory(criteria) {
  const [full, dispatchFull] = useReducer(readReducer, initialRead);
  const [table, dispatchTable] = useReducer(readReducer, initialRead);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false);
  const writing = useRef(false);
  const fullGate = useRef(createReadGate());
  const tableGate = useRef(createReadGate());
  const query = itemQuery(criteria);
  const criteriaRef = useRef(criteria);
  criteriaRef.current = criteria;

  useEffect(() => {
    const gate = fullGate.current.start();
    dispatchFull({ type: 'loading' });
    loadItems({}, gate.signal).then(rows => {
      if (gate.isCurrent()) dispatchFull({ type: 'success', rows });
    }).catch(error => {
      if (gate.isCurrent()) dispatchFull({ type: 'error', error: error.message });
    });
    return () => fullGate.current.invalidate();
  }, [revision]);

  useEffect(() => {
    const gate = tableGate.current.start();
    if (!query) return () => tableGate.current.invalidate();
    dispatchTable({ type: 'loading' });
    loadItems(criteriaRef.current, gate.signal).then(rows => {
      if (gate.isCurrent()) dispatchTable({ type: 'success', rows });
    }).catch(error => {
      if (gate.isCurrent()) dispatchTable({ type: 'error', error: error.message });
    });
    return () => tableGate.current.invalidate();
  }, [query, revision]);

  function refresh() {
    fullGate.current.invalidate();
    tableGate.current.invalidate();
    setRevision(value => value + 1);
  }

  async function mutate(method, id, item) {
    if (writing.current) return false;
    writing.current = true;
    setPending(true);
    // No old GET may land during or after a write.
    fullGate.current.invalidate();
    tableGate.current.invalidate();
    try {
      await writeItem(method, id, item);
      refresh();
      return true;
    } catch (error) {
      refresh();
      throw error;
    } finally {
      writing.current = false;
      setPending(false);
    }
  }
  return { full, table: query ? table : full, pending, refresh, mutate };
}
