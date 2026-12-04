export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}

export function itemQuery(criteria = {}) {
  const params = new URLSearchParams();
  for (const key of ['search', 'category', 'condition', 'sort']) {
    if (criteria[key]) params.set(key, criteria[key]);
  }
  if (criteria.sort) params.set('order', criteria.order || 'asc');
  return params.toString();
}

export async function apiRequest(path, options = {}, fetcher = fetch, validateSuccess) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 15000);
  try {
    const response = await fetcher(path, {
      ...options, signal: controller.signal,
      headers: options.body ? { 'Content-Type': 'application/json', ...options.headers } : options.headers,
    });
    if (response.status === 204 && response.ok) {
      if (validateSuccess && !validateSuccess(response.status, null)) {
        throw new ApiError('Could not confirm the change. Refresh and check inventory before trying again.');
      }
      return null;
    }
    let data;
    try { data = await response.json(); } catch { /* Safe fallback below. */ }
    if (!response.ok) {
      // Only public, known messages reach the UI; unexpected response text is discarded.
      const messages = {
        400: 'Check the fields or filters and try again.',
        404: 'This item is no longer available. Refresh the inventory.',
        409: "An item with this name, category and condition already exists. Edit the existing item's quantity instead.",
        413: 'The request is too large.',
        415: 'The request format is unsupported.',
        500: 'The inventory service is unavailable. Please try again.',
        503: 'The database is unavailable. Please try again.',
      };
      throw new ApiError(messages[response.status] || 'The request could not be completed.', response.status);
    }
    if (validateSuccess && !validateSuccess(response.status, data)) {
      throw new ApiError('Could not confirm the change. Refresh and check inventory before trying again.');
    }
    if (data === undefined) throw new ApiError('The server returned an unexpected response. Please refresh.');
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (options.signal?.aborted) throw error;
    throw new ApiError('Could not confirm the response. Check your connection and refresh before trying again.');
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}

export function writeItem(method, id, item, fetcher) {
  const expectedStatus = { POST: 201, PUT: 200, DELETE: 204 }[method];
  if (!expectedStatus) throw new Error('Unsupported inventory mutation');
  return apiRequest(`/items${id ? `/${id}` : ''}`, {
    method, ...(item ? { body: JSON.stringify(item) } : {}),
  }, fetcher, (status, result) => {
    if (status !== expectedStatus) return false;
    if (method === 'DELETE') return true;
    if (!result || typeof result !== 'object' || Array.isArray(result) ||
        !Number.isInteger(result.id) || result.id < 1 || result.id > 2147483647 ||
        (method === 'PUT' && result.id !== id)) return false;
    // Forms send canonical fields; timestamps are not part of write responses.
    return ['name', 'category', 'quantity', 'item_condition'].every(key =>
      Object.hasOwn(result, key) && result[key] === item[key]);
  });
}

export async function loadItems(criteria, signal, fetcher) {
  const query = itemQuery(criteria);
  const data = await apiRequest(`/items${query ? `?${query}` : ''}`, { signal }, fetcher);
  if (!Array.isArray(data) || data.some(row =>
    !row || typeof row !== 'object' ||
    !Number.isInteger(row.id) || row.id < 1 || row.id > 2147483647 ||
    typeof row.name !== 'string' || typeof row.category !== 'string' ||
    !Number.isInteger(row.quantity) || row.quantity < 0 || row.quantity > 2147483647 ||
    !['good', 'damaged', 'maintenance'].includes(row.item_condition))) {
    throw new ApiError('The inventory response could not be read. Please refresh.');
  }
  return data;
}
