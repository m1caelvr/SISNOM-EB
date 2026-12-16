import { cellData, normalize } from './table.js';

const labels = { nome: 'name', funcao: 'role', cargo: 'cargo', tratamento: 'treatment' };
const explicitOrder = /^(?:ord(?:em)?\.?|n[.º°o]+)\s*[:#.-]?\s*(\d{1,8})[.)º°]?$/iu;
const bareOrder = /^(\d{1,8})[.)º°]?$/u;
const orderLabel = /^(?:ord(?:em)?\.?|n[.º°o]+)\s*[:#.-]?$/iu;

export function readIndividualPage({ number, width, height, items }) {
  const orders = items.flatMap(item => {
    const text = item.text.trim();
    const explicit = text.match(explicitOrder);
    const bare = text.match(bareOrder);
    const label = bare && items.find(other => {
      if (Math.abs(item.y - other.y) > 2.5 || !orderLabel.test(other.text.trim())) return false;
      const gap = item.x - other.x - other.width;
      return gap >= -2.5 && gap <= width * .1;
    });
    const footer = item.y > height * .8 && item.cx > width * .38;
    const match = explicit || ((footer || label) && bare);
    return match && Number(match[1]) > 0 ?
      [{ items: label ? [item, label] : [item], ord: String(Number(match[1])), explicit: !!(explicit || label) }] : [];
  });
  const preferred = orders.some(order => order.explicit) ? orders.filter(order => order.explicit) : orders;
  const distinct = new Set(preferred.map(order => order.ord));
  const excluded = new Set(orders.flatMap(order => order.items));
  const fields = { name: [], role: [], cargo: [], treatment: [] };
  let current;
  for (const line of cellData(items.filter(item => !excluded.has(item)))) {
    if (normalize(line.map(word => word.text).join(' ')) === 'autoridade') continue;
    const first = line[0];
    const [prefix, ...tail] = first.text.split(':');
    const key = labels[normalize(prefix)];
    const separateColon = line[1]?.text === ':';
    if (key && (tail.length || separateColon || line.length === 1)) {
      current = key;
      const rest = separateColon ? line.slice(2) : line.slice(1);
      if (tail.join(':')) rest.unshift({ ...first, text: tail.join(':') });
      fields[current].push(...rest);
    } else if (current) fields[current].push(...line);
  }
  if (!fields.name.length || !(fields.role.length || fields.cargo.length || fields.treatment.length)) return null;
  const text = key => fields[key].map(word => word.text).join(' ');
  const cargo = text('cargo');
  const treatment = normalize(text('treatment') || cargo).match(/^(?:senhor|senhora)\.?$/u)?.[0]
    .replace(/\.$/u, '').toUpperCase() ?? '';
  return {
    format: 'individual', ord: distinct.size === 1 ? preferred[0].ord : '', pages: [number],
    individualName: fields.name, individualRole: text('role') || (treatment ? '' : cargo), treatment,
    notes: distinct.size !== 1 ? ['Confira o número da autoridade no PDF original e preencha a ORD.'] : [],
  };
}
