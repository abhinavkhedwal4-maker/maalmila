/**
 * Return all orders not yet completed (Pending or Partial).
 * @param {Array<object>} orders
 * @returns {Array<object>}
 */
export function openOrders(orders = []) {
  return orders.filter(o => o.status !== 'Complete');
}

/**
 * Return the most recent open order (or null if none).
 * @param {Array<object>} orders
 * @returns {object | null}
 */
export function openOrder(orders = []) {
  return openOrders(orders)[0] || null;
}

/**
 * Find an order by its ID (e.g. "PO-1").
 * @param {Array<object>} orders
 * @param {string} id
 * @returns {object | null}
 */
export function orderById(orders = [], id) {
  return orders.find(o => o.id === id) || null;
}
