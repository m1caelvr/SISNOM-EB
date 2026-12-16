export const normalize = value => String(value ?? '').normalize('NFD')
  .replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const center = (a, b) => (a + b) / 2;
const identity = [1, 0, 0, 1, 0, 0];
const orderText = value => /^\d{1,8}[.º°)]?$/.test(value.trim());
const headerTypes = [
  /^(ord(?:em)?[.]?|n[º°o][.]?)$/, /^(posto\s*[/–-]\s*funcao|posto\s*funcao|posto|posto\s*[/–-]|graduacao)$/,
  /^nome(?: completo)?$/, /^instituicao(?:\s*[/–-]\s*orgao)?$|^orgao$/, /^cargo(?:\s*[/–-]\s*funcao)?$/
];

function multiply(a, b) {
  return [
    a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

export function lineSegments(operators, ops, viewport) {
  const horizontal = [], vertical = [], stack = [];
  let matrix = identity;
  const point = (x, y) => viewport.convertToViewportPoint(
    matrix[0] * x + matrix[2] * y + matrix[4],
    matrix[1] * x + matrix[3] * y + matrix[5],
  );
  function segment(a, b) {
    if (Math.abs(a[1] - b[1]) < 1 && Math.abs(a[0] - b[0]) >= 6)
      horizontal.push({ at: center(a[1], b[1]), from: Math.min(a[0], b[0]), to: Math.max(a[0], b[0]) });
    if (Math.abs(a[0] - b[0]) < 1 && Math.abs(a[1] - b[1]) >= 6)
      vertical.push({ at: center(a[0], b[0]), from: Math.min(a[1], b[1]), to: Math.max(a[1], b[1]) });
  }
  for (let i = 0; i < operators.fnArray.length; i++) {
    const op = operators.fnArray[i], args = operators.argsArray[i] ?? [];
    if (op === ops.save || op === ops.paintFormXObjectBegin) {
      stack.push(matrix);
      if (op === ops.paintFormXObjectBegin && args[0]) matrix = multiply(matrix, args[0]);
    } else if (op === ops.restore || op === ops.paintFormXObjectEnd) {
      matrix = stack.pop() ?? identity;
    } else if (op === ops.transform) matrix = multiply(matrix, args);
    if (op !== ops.constructPath) continue;
    const [paint, paths, box] = args;
    if (box && [ops.fill, ops.eoFill].includes(paint)) {
      const a = point(box[0], box[1]), b = point(box[2], box[3]);
      if (Math.min(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) < 1.25) segment(a, b);
    }
    if (![ops.stroke, ops.closeStroke, ops.fillStroke, ops.eoFillStroke,
      ops.closeFillStroke, ops.closeEOFillStroke].includes(paint)) continue;
    for (const path of paths ?? []) {
      if (!path) continue;
      let last, first;
      for (let j = 0; j < path.length;) {
        const command = path[j++];
        if (command === 0 || command === 1) {
          const next = point(path[j++], path[j++]);
          if (command === 0) first = next;
          else if (last) segment(last, next);
          last = next;
        } else if (command === 2) {
          j += 4;
          last = point(path[j++], path[j++]);
        } else if (command === 4 && last && first) {
          segment(last, first);
          last = first;
        } else break;
      }
    }
  }
  return { horizontal, vertical };
}

function groupNear(values, tolerance, key = value => value) {
  const groups = [];
  for (const value of [...values].sort((a, b) => key(a) - key(b))) {
    const last = groups.at(-1);
    if (last && key(value) - key(last[0]) <= tolerance) last.push(value);
    else groups.push([value]);
  }
  return groups;
}

function joinSegments(segments) {
  return groupNear(segments, 1.2, line => line.at).flatMap(group => {
    const merged = [];
    for (const line of group.sort((a, b) => a.from - b.from)) {
      const last = merged.at(-1);
      if (last && line.from <= last.to + 2) last.to = Math.max(last.to, line.to);
      else merged.push({ ...line });
    }
    return merged;
  });
}

function findHeader(items) {
  for (const group of groupNear(items, 5, item => item.y)) {
    const parts = [...group].sort((a, b) => a.x - b.x);
    const columns = [];
    for (const type of headerTypes) {
      const idx = parts.findIndex(item => type.test(normalize(item.text)));
      if (idx < 0) break;
      columns.push(parts[idx]);
      parts.splice(0, idx + 1);
    }
    if (columns.length === 5) return { y: Math.max(...columns.map(item => item.y)), columns };
  }
  return null;
}

function findGrid(page, header, previous) {
  const { width, height, items, segments } = page;
  const h = joinSegments(segments.horizontal).filter(line => line.to - line.from > width * .24);
  const v = joinSegments(segments.vertical);
  const candidates = new Map();
  for (const line of h) {
    const cuts = groupNear(v.filter(edge => edge.at >= line.from - 2.5 && edge.at <= line.to + 2.5 &&
      line.at >= edge.from - 2.5 && line.at <= edge.to + 2.5).map(edge => edge.at), 2).map(group => group[0]);
    if (cuts.length !== 6 || Math.abs(cuts[0] - line.from) > 4 || Math.abs(cuts[5] - line.to) > 4) continue;
    if (header && !header.columns.every((item, index) => item.cx > cuts[index] && item.cx < cuts[index + 1])) continue;
    const key = cuts.map(x => Math.round(x / 2)).join(',');
    if (!candidates.has(key)) candidates.set(key, { cuts, lines: [] });
    candidates.get(key).lines.push(line.at);
  }
  const scored = [...candidates.values()].map(grid => {
    const { cuts, lines } = grid;
    const sorted = groupNear(lines, 1.5).map(group => group[0]);
    const [top, end] = [sorted[0], sorted.at(-1)];
    const orders = items.filter(item => item.cx >= cuts[0] && item.cx < cuts[1] &&
      item.y >= top && item.y <= end && orderText(item.text)).length;
    const matchesHeader = header && header.y >= top && header.y <= end;
    const reuse = previous?.cuts?.every((x, i) => Math.abs(x - cuts[i] / width) < .035);
    return { cuts, rails: sorted, score: orders * 4 + sorted.length + (matchesHeader ? 35 : 0) + (reuse ? 4 : 0) };
  }).filter(grid => grid.rails.length > 1);
  return scored.sort((a, b) => b.score - a.score)[0] ?? null;
}

function headerCuts(header, width) {
  const cols = header.columns;
  const boundaries = cols.slice(0, -1).map((item, i) =>
    center(item.x + item.width, cols[i + 1].x));
  return [Math.max(0, cols[0].x - Math.max(12, cols[0].width * .45)), ...boundaries,
    Math.min(width, cols[4].cx + Math.max((cols[4].cx - cols[3].cx) / 2, cols[4].width))];
}

function colOf(item, cuts) {
  // A long item can start before a centered heading but still occupy its cell.
  const scores = cuts.slice(0, -1).map((left, i) =>
    Math.max(0, Math.min(cuts[i + 1], item.x + item.width) - Math.max(left, item.x)));
  const max = Math.max(...scores);
  if (max > 0) return scores.indexOf(max);
  return item.cx >= cuts[0] && item.cx <= cuts.at(-1)
    ? cuts.findIndex((left, i) => item.cx >= left && item.cx < cuts[i + 1]) : -1;
}

function byRow(items, grid, cuts, header) {
  if (grid) return grid.rails.slice(0, -1).map((top, i) => ({
    top, bottom: grid.rails[i + 1],
    items: items.filter(item => item.y >= top && item.y < grid.rails[i + 1]),
  })).filter(row => row.items.length && (!header || row.top > header.y || row.bottom < header.y));

  const used = items.filter(item => !header || item.y > header.y + 5);
  const anchors = used.filter(item => colOf(item, cuts) === 0 && orderText(item.text)).sort((a, b) => a.y - b.y);
  if (!anchors.length) return [];
  const baselineGroups = groupNear(used, 3, item => item.y);
  const anchorGroups = anchors.map(anchor => baselineGroups.findIndex(group => group.includes(anchor)));
  // Use gaps where possible, retaining spatial midpoints for compact tables.
  const edges = anchors.slice(0, -1).map((anchor, i) => {
    const midpoint = center(anchor.y, anchors[i + 1].y);
    const groups = baselineGroups.slice(anchorGroups[i], anchorGroups[i + 1] + 1);
    const gaps = groups.slice(1).map((line, j) => ({
      y: center(groups[j].at(-1).y, line[0].y),
      score: line[0].y - groups[j].at(-1).y,
    }));
    gaps.sort((a, b) => (b.score - Math.abs(b.y - midpoint) * .7) - (a.score - Math.abs(a.y - midpoint) * .7));
    return gaps[0]?.y ?? midpoint;
  });
  const firstLine = anchors[0].y, typical = Math.max(14, Math.abs(anchors[1]?.y - firstLine || 28));
  const firstBound = header ? header.y + 5 : firstLine - Math.min(typical * .42, 32);
  const lastLine = anchors.at(-1).y + Math.min(Math.abs(anchors.at(-2)?.y - anchors.at(-1).y || typical) * .52, 55);
  const rails = [...(!header && used.some(item => item.y < firstBound) ? [-Infinity] : []),
    firstBound, ...edges, lastLine];
  return rails.slice(0, -1).map((top, i) => ({ top, bottom: rails[i + 1],
    items: used.filter(item => item.y >= top && item.y < rails[i + 1]) }));
}

export function cellData(items) {
  const lines = groupNear(items, 3.2, item => item.y).map(line =>
    [...line].sort((a, b) => a.x - b.x));
  return lines.map(line => {
    const words = [];
    let previous;
    for (const item of line) {
      const pieces = item.text.trim().match(/\S+/gu) ?? [];
      if (pieces.length && previous && !/^\s/.test(item.text) && !/\s$/.test(previous.text) &&
        item.x - (previous.x + previous.width) < Math.min(item.size, previous.size) * .11) {
        const last = words.at(-1);
        if (last) {
          last.text += pieces.shift();
          last.bold = last.bold === item.bold ? last.bold : null;
        }
      }
      words.push(...pieces.map(text => ({ text, bold: item.bold })));
      previous = item;
    }
    return words;
  }).filter(line => line.length);
}

export const cellText = (lines, separator = ' ') => lines.map(line => line.map(word => word.text).join(' ')).join(separator);

export function createTableParser() {
  const rows = [], warnings = [], recovered = [];
  let previous, lastPage = 0, textPages = 0;

  function process(page) {
    if (!page.items.length) {
      warnings.push(`Página ${page.number} sem texto selecionável.`);
      return;
    }
    textPages++;
    const header = findHeader(page.items);
    const grid = findGrid(page, header, previous);
    const cuts = grid?.cuts ?? (header ? headerCuts(header, page.width) : previous?.cuts.map(x => x * page.width));
    if (!cuts) {
      warnings.push(`Página ${page.number}: estrutura da tabela não identificada. Consulte o texto recuperado.`);
      recovered.push({ page: page.number, text: cellText(cellData(page.items), '\n') });
      return;
    }
    previous = { cuts: cuts.map(x => x / page.width) };
    const bands = byRow(page.items, grid, cuts, header);
    if (!bands.length) {
      warnings.push(`Página ${page.number}: nenhuma linha de autoridade reconhecida.`);
      recovered.push({ page: page.number, text: cellText(cellData(page.items), '\n') });
    } else if (!grid) warnings.push(`Página ${page.number}: linhas estimadas pelo alinhamento. Confira a distribuição das células.`);

    const pageCountBefore = rows.length;
    for (const band of bands) {
      const groups = [[], [], [], [], []];
      for (const item of band.items) {
        const column = colOf(item, cuts);
        if (column >= 0) groups[column].push(item);
      }
      const cells = groups.map(cellData);
      if (!cells.some(cell => cell.length)) continue;
      const ordValue = cellText(cells[0]);
      const last = rows.at(-1);
      const ord = orderText(ordValue) ? ordValue.match(/^\d+/)[0] : '';
      const atPageStart = rows.length === pageCountBefore;
      const sameOrder = Boolean(ord && ord === last?.ord);
      const nameChanged = cells[2].length && last?.cells[2].length &&
        normalize(cellText(cells[2])) !== normalize(cellText(last.cells[2]));
      const contentColumns = cells.slice(1).filter(cell => cell.length).length;
      // A split row may start with only a small fragment on the next page.
      // Keep suspicious blank-ORD rows with names and several cells for review.
      const continuation = last && atPageStart && !header && lastPage === page.number - 1 &&
        ((sameOrder && !nameChanged) || (!ordValue && (!cells[2].length || contentColumns <= 2)));
      if (continuation) {
        cells.forEach((cell, index) => {
          if (!index || !cell.length) return;
          if (cellText(last.cells[index]) !== cellText(cell)) last.cells[index].push(...cell);
        });
        last.pages.push(page.number);
        last.notes.push('Registro reconstruído entre páginas. Confira a junção no PDF original.');
        continue;
      }
      rows.push({
        ord: ord || ordValue, cells, pages: [page.number],
        notes: [...(!ord ? ['ORD ausente ou irregular. Confira a linha na origem.'] : []),
          ...(!grid ? ['Células inferidas pelo alinhamento do texto.'] : [])],
      });
    }
    lastPage = page.number;
  }

  return { process, finish: () => ({ rows, warnings, recovered, textPages }) };
}
