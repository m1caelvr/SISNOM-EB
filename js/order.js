export function orderValue(value) {
  const text = String(value ?? '').trim();
  return /^\d{1,8}$/u.test(text) && Number(text) > 0 ? Number(text) : null;
}

export function sortByOrder(records) {
  const order = record => orderValue(record.draft.ord) ?? Infinity;
  return [...records].sort((left, right) => order(left) - order(right));
}

export function checkOrders(records) {
  const counts = new Map();
  for (const record of records) {
    const order = orderValue(record.draft.ord);
    if (order !== null) counts.set(order, (counts.get(order) ?? 0) + 1);
  }
  const orders = [...counts.keys()].sort((a, b) => a - b);
  const repeated = orders.filter(order => counts.get(order) > 1);
  const gaps = [];
  for (let index = 1; index < orders.length; index++) {
    const first = orders[index - 1] + 1, last = orders[index] - 1;
    if (first <= last) gaps.push(first === last ? String(first) : `${first}–${last}`);
  }
  return { repeated: new Set(repeated), gaps };
}
