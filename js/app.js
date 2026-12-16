import { defaultRanks, defaultTerms } from './dictionaries.js';
import { applyCivilNameWeight, makeAuthority, nameOf } from './authorities.js';
import { confirm, confirmable, issuesOf } from './validation.js';
import { historyOf } from './history.js';
import { savedEnabled, setSavedEnabled, saveSession, readSession, readStoredSource, clearSession } from './storage.js';
import { createEditor } from './editor.js';
import { createDictionaryEditor } from './dictionary-editor.js';
import { byId as $, button, node, show } from './dom.js';
import { readPdf, openOriginal } from './pdf-reader.js';
import { normalize } from './table.js';
import { checkOrders, orderValue, sortByOrder } from './order.js';
import { getResources, layout } from './document-layout.js';
import { drawSheet, showThumbnails } from './preview.js';
import { downloadPdf, savePdf, preparePrint, layoutIssues } from './export.js';

const base = {
  records: [], sources: [], dictionaries: { ranks: defaultRanks, terms: defaultTerms },
};
const localDictionaries = 'nominata.dictionaries.v1';
try {
  const stored = JSON.parse(localStorage.getItem(localDictionaries));
  if (Array.isArray(stored?.ranks) && Array.isArray(stored?.terms)) base.dictionaries = stored;
} catch { /* browser storage may be disabled */ }
let history = historyOf(base), selectedId = null, step = 'import', dictionaryOpen = false;
let autosave = savedEnabled(), storageTimer, storageQueue = Promise.resolve();
let resources, importing = false, exporting = false, importBatch, displayedSources;
let activeSource, sourceRender, sourceGeneration = 0, dragId;
let thumbnailCleanup, thumbnailIds = '', listRecords, listSelection, listQuery;
let painted, paintedPosition, bulkIds = [], lastDictionaries, activeThumbnail = -1;
let orderRecords, orders;
const sourceBlobs = new Map();
const storedBlobs = new Set();
const originalDocs = new Map();
const current = () => history.state;
const selected = () => current().records.find(record => record.id === selectedId);
const position = id => current().records.findIndex(record => record.id === id);
const scope = new Intl.NumberFormat('pt-BR');

function announce(text) { $('status').textContent = text; }
function warn(text = '') {
  $('alert').textContent = text;
  show($('alert'), Boolean(text));
}
function countText(count, single, plural = single + 's') {
  return `${scope.format(count)} ${count === 1 ? single : plural}`;
}

function orderInfo(records = current().records) {
  if (orderRecords !== records) {
    orderRecords = records;
    orders = checkOrders(records);
  }
  return orders;
}

function recordIssues(record) {
  const issues = issuesOf(record);
  const ord = orderValue(record.draft.ord);
  if (orderInfo().repeated.has(ord)) {
    issues.push({ key: 'duplicate-order', text: `ORD ${ord} repetida na origem.` });
  }
  if (record.original?.format === 'individual' && ord === null) {
    issues.push({ key: 'missing-order', text: 'ORD do PDF original em branco ou ilegível.' });
  }
  return issues;
}

function gapNotice() {
  const { gaps } = orderInfo();
  return gaps.length && current().sources.length > 1 ? `ORD ausente na sequência: ${gaps.join(', ')}.` : '';
}

function scheduleSave(immediate = false) {
  clearTimeout(storageTimer);
  if (!autosave) return;
  const save = () => {
    storageQueue = storageQueue.catch(() => {}).then(async () => {
      if (!autosave) return;
      const state = { ...current(), selectedId, version: 1 };
      const arrivals = state.sources.filter(source => sourceBlobs.has(source.id) && !storedBlobs.has(source.id))
        .map(source => [source.id, sourceBlobs.get(source.id)]);
      await saveSession(state, arrivals);
      const retained = new Set(state.sources.map(source => source.id));
      for (const id of storedBlobs) if (!retained.has(id)) storedBlobs.delete(id);
      for (const [id] of arrivals) storedBlobs.add(id);
    }).catch(() => warn('Não foi possível salvar a sessão local. O trabalho atual continua aberto.'));
  };
  if (immediate) save();
  else storageTimer = setTimeout(save, 240);
}

function commit(state, key = '', options = {}) {
  history.update(state, key);
  scheduleSave();
  render(options.typing);
}
function update(id, draft, key, options) {
  const state = current();
  commit({ ...state, records: state.records.map(item => item.id === id ? { ...item, draft } : item) }, key, options);
}
function select(id, { edit = false, scroll = false } = {}) {
  if (selectedId !== id) closeSource();
  selectedId = id;
  if (edit) setStep('edit');
  scheduleSave();
  render();
  if (scroll) $('editor-card').scrollIntoView({ block: 'nearest' });
}
function add() {
  const state = current();
  const record = makeAuthority(null, state.dictionaries);
  selectedId = record.id;
  $('search').value = '';
  $('filter').value = 'all';
  closeSource();
  step = 'edit';
  commit({ ...state, records: [...state.records, record] });
  $('editor-form').elements.namedItem('name').focus();
}
function move(id, index) {
  const state = current();
  const records = [...state.records], from = position(id);
  const to = Math.max(0, Math.min(records.length - 1, index));
  if (from < 0 || from === to) return;
  records.splice(to, 0, records.splice(from, 1)[0]);
  commit({ ...state, records });
  announce(`Autoridade movida para a posição ${to + 1}.`);
}
function duplicate(item) {
  const state = current(), records = [...state.records];
  const copy = { ...structuredClone(item), id: crypto.randomUUID() };
  records.splice(position(item.id) + 1, 0, copy);
  selectedId = copy.id;
  closeSource();
  commit({ ...state, records });
  announce('Autoridade duplicada.');
}
function remove(item) {
  const state = current(), records = state.records.filter(record => record.id !== item.id);
  selectedId = records[Math.min(position(item.id), records.length - 1)]?.id ?? null;
  closeSource();
  commit({ ...state, records });
  announce('Autoridade excluída. Use Desfazer para recuperá-la.');
}

const editor = createEditor({
  getSelected: selected, getDictionaries: () => current().dictionaries,
  update, position, move, duplicate, remove, endGroup: () => history.endGroup(), announce, openSource,
  recordIssues, sourceName: id => current().sources.find(source => source.id === id)?.name,
});
const dictionaries = createDictionaryEditor(() => current().dictionaries, next => {
  commit({ ...current(), dictionaries: next });
  try { localStorage.setItem(localDictionaries, JSON.stringify(next)); }
  catch { warn('Os dicionários serão mantidos nesta aba. O navegador recusou o armazenamento local.'); }
});

function setStep(next) {
  if (next === 'export' && !current().records.length) return;
  step = next;
  render();
}

function visibleRecords() {
  const query = normalize($('search').value);
  const filter = $('filter').value;
  return current().records.filter(record => {
    const { draft } = record;
    const haystack = normalize(`ord ${draft.ord} ${nameOf(draft)} ${draft.role} ${draft.post} ${draft.abbreviation} ${draft.institution} ${draft.cargo}`);
    if (query && !query.split(/\s+/).every(word => haystack.includes(word))) return false;
    if (filter === 'all') return true;
    const pending = recordIssues(record).length > 0;
    return filter === 'pending' ? pending : !pending;
  });
}

function renderRoster() {
  const records = current().records;
  const query = `${$('search').value}|${$('filter').value}`;
  if (listRecords === records && listSelection === selectedId && listQuery === query) return;
  listRecords = records;
  listSelection = selectedId;
  listQuery = query;
  const visible = visibleRecords(), ul = $('roster');
  const scroll = ul.scrollTop;
  if (!visible.length) ul.replaceChildren(node('li', records.length ? 'Nenhum resultado para este filtro.' :
    'A lista de autoridades está vazia.', 'record-empty'));
  else {
    const positions = new Map(records.map((record, i) => [record.id, i + 1]));
    ul.replaceChildren(...visible.map(record => {
      const li = node('li'), index = positions.get(record.id);
      const status = recordIssues(record).length;
      const pick = button('', `record${record.id === selectedId ? ' active' : ''}`, event => {
        select(record.id);
        if (!event.detail) ul.querySelector('.active')?.focus({ preventScroll: true });
      });
      pick.setAttribute('aria-current', record.id === selectedId ? 'true' : 'false');
      pick.draggable = true;
      pick.addEventListener('dragstart', event => {
        dragId = record.id;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', record.id);
      });
      pick.addEventListener('dragend', () => { dragId = null; });
      pick.addEventListener('dragover', event => {
        if (!dragId || dragId === record.id) return;
        event.preventDefault();
        pick.classList.add('drop-target');
      });
      pick.addEventListener('dragleave', () => pick.classList.remove('drop-target'));
      pick.addEventListener('drop', event => {
        event.preventDefault();
        pick.classList.remove('drop-target');
        if (dragId) move(dragId, index - 1);
        dragId = null;
      });
      const text = node('span', '', 'record-text');
      text.append(node('strong', nameOf(record.draft) || 'Autoridade sem nome'),
        node('span', [record.draft.ord ? `ORD ${record.draft.ord}` : '', record.draft.role].filter(Boolean).join(' · ') || 'Função pendente'));
      pick.append(node('span', String(index), 'record-index'), text,
        node('span', status ? `${status} pend.` : 'Conferida', status ? 'tag pending' : 'tag'));
      li.append(pick);
      return li;
    }));
  }
  ul.scrollTop = scroll;
  $('filter-count').textContent = `${scope.format(visible.length)} de ${countText(records.length, 'autoridade')}`;
  const { repeated } = orderInfo(records);
  const messages = [];
  if (repeated.size) messages.push(`ORD repetida: ${[...repeated].join(', ')}.`);
  const gap = gapNotice();
  if (gap) messages.push(gap);
  $('order-notes').textContent = messages.join(' ');
  show($('order-notes'), messages.length > 0);
  show($('sort-order'), records.length > 1 && sortByOrder(records).some((item, index) => item !== records[index]));
  show($('confirm-visible'), visible.some(record => confirmable(issuesOf(record)).length));
  if (bulkIds.length) renderBulk();
}

$('confirm-visible').onclick = () => {
  bulkIds = visibleRecords().filter(record => confirmable(issuesOf(record)).length).map(record => record.id);
  renderBulk();
};

function renderBulk() {
  const ids = new Set(bulkIds);
  const items = current().records.filter(record => ids.has(record.id) && confirmable(issuesOf(record)).length);
  const box = $('bulk-panel');
  show(box, !!items.length);
  if (!items.length) return;
  const list = node('ul', '', 'issue-list');
  for (const record of items) {
    const text = `${position(record.id) + 1}. ${nameOf(record.draft) || 'Sem nome'}`;
    const item = node('li');
    const messages = issuesOf(record).filter(issue => confirmable([issue]).length);
    item.append(node('strong', text));
    if (messages.some(issue => issue.key === 'alternative')) {
      item.append(node('p', `Função da INSTITUIÇÃO: ${record.draft.role || 'vazia'}`));
    }
    item.append(node('p', messages.map(issue => issue.text).join(' ')));
    list.append(item);
  }
  const actions = node('div', '', 'row');
  actions.append(button(`Confirmar ${countText(items.length, 'ficha')}`, 'primary small', () => {
    bulkIds = [];
    show(box, false);
    const state = current();
    commit({ ...state, records: state.records.map(record => !ids.has(record.id) ? record :
      { ...record, draft: confirm(record.draft, confirmable(issuesOf(record))) }) });
  }), button('Fechar', 'outline small', () => { bulkIds = []; show(box, false); }));
  box.replaceChildren(node('strong', 'Sugestões das autoridades visíveis'), list, actions);
}

function renderPreviews(item, index) {
  const records = current().records;
  $('jump').value = index < 0 ? '' : index + 1;
  $('jump').max = Math.max(1, records.length);
  $('jump').disabled = !records.length;
  $('pages-total').textContent = `/ ${records.length}`;
  $('prev').disabled = index <= 0;
  $('next').disabled = index < 0 || index >= records.length - 1;
  if (!resources) return;
  const ids = records.map(record => record.id).join('|');
  if (thumbnailIds !== ids) {
    thumbnailCleanup?.();
    thumbnailIds = ids;
    thumbnailCleanup = showThumbnails($('thumbnails'), records, selectedId, resources, id => select(id), index => current().records[index]);
    activeThumbnail = -1;
  }
  if (activeThumbnail !== index) {
    const strip = $('thumbnails'), oldTile = strip.children[activeThumbnail], tile = strip.children[index];
    oldTile?.classList.remove('active');
    oldTile?.setAttribute('aria-current', 'false');
    tile?.classList.add('active');
    tile?.setAttribute('aria-current', 'page');
    activeThumbnail = index;
    requestAnimationFrame(() => {
      if (!tile || activeThumbnail !== index || !tile.isConnected) return;
      const left = tile.offsetLeft, right = left + tile.offsetWidth;
      if (left < strip.scrollLeft || right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = Math.max(0, left - 16);
    });
  }
  if (painted === item && paintedPosition === index) return;
  painted = item;
  paintedPosition = index;
  const { documentPage, plan } = drawSheet(item ?? blank, index < 0 ? 1 : index + 1, resources);
  $('sheet-holder').replaceChildren(documentPage);
  if (index >= 0) {
    const tile = $('thumbnails').children[index];
    const tiledPage = tile?.querySelector('svg');
    if (tiledPage) tiledPage.replaceWith(documentPage.cloneNode(true));
  }
  const message = $('preview-message');
  const text = plan.overflow ? 'Conteúdo excede uma página. Reduza o texto para exportar.' :
    plan.unsupported.length ? `Caracteres sem glifo nesta fonte: ${plan.unsupported.join(' ')}.` : '';
  message.textContent = text;
  show(message, Boolean(text));
}

function renderImportReport() {
  const sources = current().sources;
  if (displayedSources === sources) return;
  displayedSources = sources;
  const imported = sources.filter(source => source.report);
  const box = $('import-notes');
  if (!imported.length) {
    show(box, false);
    return;
  }
  box.classList.toggle('import-ok', imported.every(({ report }) => report.ok && !report.warnings.length));
  box.replaceChildren(node('strong', imported.length > 1 ?
    `${countText(imported.length, 'PDF consultado')} · uma lista de autoridades` : imported[0].report.headline));
  for (const { name, report } of imported) {
    const details = node('details');
    details.open = !report.ok;
    details.append(node('summary', imported.length > 1 ? name : 'Detalhes da importação'));
    if (imported.length > 1) details.append(node('p', report.headline));
    if (report.warnings.length) {
      const list = node('ul');
      list.append(...report.warnings.map(warning => node('li', warning)));
      details.append(list);
    }
    if (report.sourceId) details.append(button('Consultar PDF original', 'outline small', () => {
      setStep('edit');
      openSource(report.sourceId, 1);
    }));
    for (const source of report.recovered) {
      details.append(node('h3', `Texto recuperado · página ${source.page}`), node('pre', source.text));
    }
    box.append(details);
  }
  show(box, true);
}

function getPreflight() {
  const { records, sources } = current();
  const items = records.map((record, index) => ({
    record, index, issues: [...recordIssues(record), ...(resources ? layoutIssues(record, index + 1, resources) : [])],
  })).filter(result => result.issues.length);
  const notices = [
    gapNotice(),
    ...sources.filter(({ report }) => report && (!report.ok || report.warnings.length))
      .map(({ name }) => `A leitura de “${name}” gerou avisos. Veja os detalhes da importação.`),
  ].filter(Boolean);
  return { items, notices, blocking: items.some(item => item.issues.some(issue => issue.blocking)) };
}

function renderExport() {
  const { items, notices, blocking } = getPreflight();
  const records = current().records;
  const container = $('export-issues');
  $('export-count').textContent = countText(records.length, 'página');
  $('export-pdf').disabled = $('print').disabled = !resources || !records.length || blocking || exporting;
  if (!items.length && !notices.length) {
    container.replaceChildren(node('p', 'Todas as fichas estão prontas para exportar.'));
    return;
  }
  const list = node('ul', '', 'issue-list');
  list.append(...notices.map(notice => node('li', notice)));
  for (const { record, index, issues } of items) {
    const line = node('li');
    line.append(button(`Página ${index + 1} · ${nameOf(record.draft) || 'Autoridade sem nome'}`,
      'link', () => select(record.id, { edit: true, scroll: true })));
    const details = node('ul');
    details.append(...issues.map(issue => node('li', issue.text)));
    line.append(details);
    list.append(line);
  }
  container.replaceChildren(node('p', blocking ? 'A diagramação das páginas indicadas precisa de ajuste para gerar o PDF.' :
    'O sistema encontrou possíveis inconsistências. Você pode revisar as fichas ou seguir com os dados atuais.'), list);
}

function render(typing) {
  const state = current(), records = state.records;
  if (!selected()) selectedId = records[0]?.id ?? null;
  const item = selected(), index = item ? position(item.id) : -1;
  if (!records.length && step === 'export') step = 'edit';
  document.querySelectorAll('[data-step]').forEach(tab => {
    if (tab.dataset.step === step) tab.setAttribute('aria-current', 'step');
    else tab.removeAttribute('aria-current');
    tab.disabled = tab.dataset.step === 'export' && !records.length;
  });
  show($('import-panel'), step === 'import' && !dictionaryOpen);
  show($('work-panel'), step !== 'import' && !dictionaryOpen);
  show($('dictionary-panel'), dictionaryOpen);
  renderImportReport();
  $('dictionary-button').setAttribute('aria-expanded', String(dictionaryOpen));
  show($('import-options'), !!records.length);
  show($('continue-edit'), !!records.length);
  $('work-heading').textContent = step === 'export' ? 'Prévia e exportação' : 'Conferência de autoridades';
  const pending = records.filter(record => recordIssues(record).length).length;
  $('work-summary').textContent = `${countText(records.length, 'autoridade')} · ${countText(pending, 'ficha com pendência', 'fichas com pendências')}`;
  $('undo').disabled = !history.canUndo;
  $('redo').disabled = !history.canRedo;
  $('add').hidden = step === 'export';
  $('work-layout').classList.toggle('export-mode', step === 'export');
  show($('editor-side'), step !== 'export');
  show($('export-panel'), step === 'export');
  show($('view-export').parentNode, step !== 'export' && records.length > 0);
  if (lastDictionaries !== state.dictionaries) {
    lastDictionaries = state.dictionaries;
    const options = rows => rows.map(value => Object.assign(node('option'), { value }));
    $('rank-options').replaceChildren(...options([...new Set(state.dictionaries.ranks.map(rank => rank.title))]));
    $('abbreviation-options').replaceChildren(...options([...new Set(state.dictionaries.ranks.map(rank => rank.abbreviation))]));
  }
  renderRoster();
  editor.render(item, index, records.length, typing);
  renderPreviews(item, index);
  if (step === 'export') renderExport();
}

const blank = makeAuthority(null, base.dictionaries);
blank.draft.treatment = '';
$('model-sheet').textContent = 'Carregando o modelo…';
getResources().then(context => {
  resources = context;
  $('model-sheet').replaceChildren(drawSheet(blank, 1, resources).documentPage);
  render();
}).catch(error => {
  $('model-sheet').textContent = 'Modelo indisponível.';
  warn(`Não foi possível carregar o modelo. ${error.message}`);
});

function closeSource() {
  sourceGeneration++;
  sourceRender?.cancel();
  sourceRender = null;
  activeSource = null;
  show($('source-pane'), false);
  show($('sheet-viewport'), true);
  show($('thumbnails'), true);
  $('view-format').textContent = 'A4 horizontal';
}

async function openSource(id, number) {
  if (!id) return;
  const version = ++sourceGeneration;
  sourceRender?.cancel();
  const area = $('source-canvas');
  show($('source-pane'), true);
  show($('sheet-viewport'), false);
  show($('thumbnails'), false);
  $('view-format').textContent = 'PDF original';
  $('source-title').textContent = `Página ${number}`;
  $('source-prev').disabled = $('source-next').disabled = true;
  area.textContent = 'Abrindo o PDF original…';
  try {
    let doc = originalDocs.get(id);
    if (!doc) {
      const blob = sourceBlobs.get(id) ?? await readStoredSource(id);
      if (!blob) throw new Error('O arquivo original não está disponível nesta sessão.');
      sourceBlobs.set(id, blob);
      doc = await openOriginal(await blob.arrayBuffer());
      originalDocs.set(id, doc);
    }
    if (version !== sourceGeneration) return;
    const page = await doc.getPage(number);
    if (version !== sourceGeneration) return;
    const viewport = page.getViewport({ scale: 1.45 });
    const canvas = node('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    canvas.setAttribute('aria-label', `Página ${number} do PDF original`);
    area.replaceChildren(canvas);
    sourceRender = page.render({ canvas, viewport });
    await sourceRender.promise;
    if (version !== sourceGeneration) return;
    activeSource = { id, number };
    $('source-title').textContent = `Origem · ${number} / ${doc.numPages}`;
    $('source-prev').disabled = number <= 1;
    $('source-next').disabled = number >= doc.numPages;
  } catch (error) {
    if (version === sourceGeneration) area.textContent = error.name === 'PasswordException' ?
      'Reimporte o PDF protegido para consultar a página original.' : (error.message || 'Falha ao visualizar a página.');
  }
}

function changePages(offset) {
  const records = current().records;
  const next = position(selectedId) + offset;
  if (records[next]) select(records[next].id);
}

function startImport(files) {
  if (importing || !files.length) return;
  const pending = [...files];
  if (pending.some(file => !/\.pdf$/iu.test(file.name) && file.type !== 'application/pdf')) {
    warn('Selecione apenas arquivos PDF.');
    return;
  }
  importBatch = { files: pending, index: 0, sources: [], rows: [], failures: [],
    replace: $('replace-import').checked };
  ingest();
}

async function ingest(password) {
  if (importing || !importBatch) return;
  const batch = importBatch;
  importing = true;
  warn();
  show($('password-form'), false);
  show($('import-progress'), true);
  $('file').disabled = true;
  try {
    while (batch.index < batch.files.length) {
      const file = batch.files[batch.index];
      const position = `PDF ${batch.index + 1} de ${batch.files.length}`;
      $('progress').removeAttribute('value');
      $('progress-copy').textContent = `${position} · Abrindo ${file.name}…`;
      try {
        const { doc, rows, textPages, warnings, recovered } = await readPdf(await file.arrayBuffer(), (page, total) => {
          $('progress').max = total;
          $('progress').value = page;
          $('progress-copy').textContent = `${position} · Página ${page} de ${total}…`;
        }, password);
        const id = crypto.randomUUID();
        sourceBlobs.set(id, file);
        originalDocs.set(id, doc);
        const report = {
          sourceId: id, warnings, recovered, ok: !!rows.length,
          headline: rows.length ? `${countText(rows.length, 'autoridade importada', 'autoridades importadas')} de ${countText(doc.numPages, 'página')}.` :
            textPages ? 'Nenhuma ficha pôde ser reconhecida. Consulte o texto recuperado e o PDF de origem.' :
              'O PDF não contém texto selecionável. Consulte as páginas originais e cadastre as autoridades manualmente.',
        };
        batch.sources.push({ id, name: file.name, report });
        batch.rows.push(...rows.map(row => ({ row, source: id })));
      } catch (error) {
        if (error.name === 'PasswordException') {
          show($('password-form'), true);
          $('pdf-password').value = '';
          $('pdf-password').focus();
          warn(`${file.name}: ${error.code === 2 ? 'senha incorreta.' : 'PDF protegido por senha.'}`);
          return;
        }
        batch.failures.push(`${file.name}: ${error.message || 'falha ao abrir o PDF.'}`);
      }
      password = undefined;
      batch.index++;
    }

    const live = current();
    const added = batch.rows.map(({ row, source }) => makeAuthority(row, live.dictionaries, source));
    const replaces = batch.replace && added.length;
    const records = added.length ? sortByOrder([...(replaces ? [] : live.records), ...added]) : live.records;
    if (batch.sources.length) {
      selectedId = added.length ? records[0].id : selectedId;
      $('search').value = '';
      $('filter').value = 'all';
      $('replace-import').checked = false;
      step = 'edit';
      closeSource();
      commit({ ...live, records, sources: [...(replaces ? [] : live.sources), ...batch.sources] });
      if (!added.length) openSource(batch.sources.at(-1).id, 1);
      announce(`${countText(added.length, 'autoridade importada', 'autoridades importadas')}.`);
    }
    if (batch.failures.length) warn(batch.failures.join(' '));
    importBatch = null;
  } finally {
    importing = false;
    $('file').disabled = !!importBatch;
    $('file').value = '';
    $('pdf-password').value = '';
    show($('import-progress'), false);
  }
}

function confirmOutput(kind) {
  const dialog = $('output-confirmation');
  $('output-confirm-action').textContent = kind === 'print' ? 'Ciente, imprimir' : 'Ciente, exportar PDF';
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'continue'), { once: true });
  });
}

async function output(kind) {
  if (!resources || exporting || !current().records.length) return;
  const review = getPreflight();
  if (review.blocking) {
    renderExport();
    return;
  }
  const { records } = current();
  exporting = true;
  try {
    if ((review.items.length || review.notices.length) && !await confirmOutput(kind)) return;
    if (records !== current().records) {
      $('export-message').textContent = 'A lista mudou. Confira a prévia e tente de novo.';
      return;
    }
    $('export-message').textContent = kind === 'print' ? 'Preparando as páginas de impressão…' : 'Preparando PDF…';
    renderExport();
    if (kind === 'print') {
      await preparePrint(records, resources, $('print-pages'));
      window.print();
      $('export-message').textContent = 'Impressão preparada.';
    } else {
      const bytes = await savePdf(records, resources, (page, total) => {
        $('export-message').textContent = `Gerando página ${page} de ${total}…`;
      });
      downloadPdf(bytes);
      $('export-message').textContent = `PDF de ${countText(records.length, 'página')} gerado.`;
    }
  } catch (error) {
    $('export-message').textContent = `Falha na geração. ${error.message}`;
  } finally {
    exporting = false;
    if (step === 'export') renderExport();
  }
}

function toggleDictionary(open) {
  dictionaryOpen = open;
  if (open) dictionaries.open();
  render();
  (open ? $('close-dictionary') : $('dictionary-button')).focus();
}

function undoRedo(action) {
  history[action]();
  const rankData = current().dictionaries;
  try { localStorage.setItem(localDictionaries, JSON.stringify(rankData)); } catch { /* optional persistence */ }
  closeSource();
  scheduleSave();
  render();
  announce(action === 'undo' ? 'Alteração desfeita.' : 'Alteração refeita.');
}

document.querySelectorAll('[data-step]').forEach(tab => tab.onclick = () => {
  dictionaryOpen = false;
  setStep(tab.dataset.step);
});
$('continue-edit').onclick = () => setStep('edit');
$('view-export').onclick = () => { closeSource(); setStep('export'); };
$('add').onclick = $('manual').onclick = add;
$('undo').onclick = () => undoRedo('undo');
$('redo').onclick = () => undoRedo('redo');
$('search').oninput = $('filter').onchange = () => {
  bulkIds = [];
  show($('bulk-panel'), false);
  renderRoster();
};
$('file').onchange = () => startImport($('file').files);
$('password-form').onsubmit = event => {
  event.preventDefault();
  ingest($('pdf-password').value);
};
$('drop').ondragover = event => { event.preventDefault(); $('drop').classList.add('drag'); };
$('drop').ondragleave = event => {
  if (!$('drop').contains(event.relatedTarget)) $('drop').classList.remove('drag');
};
$('drop').ondrop = event => {
  event.preventDefault();
  $('drop').classList.remove('drag');
  if (!importBatch) startImport(event.dataTransfer.files);
};
$('skip-pdf').onclick = () => {
  if (!importBatch || importing) return;
  importBatch.failures.push(`${importBatch.files[importBatch.index].name}: importação pulada.`);
  importBatch.index++;
  ingest();
};
$('sort-order').onclick = () => {
  const state = current();
  commit({ ...state, records: sortByOrder(state.records) });
};
$('close-source').onclick = closeSource;
$('source-prev').onclick = () => { if (activeSource) openSource(activeSource.id, activeSource.number - 1); };
$('source-next').onclick = () => { if (activeSource) openSource(activeSource.id, activeSource.number + 1); };
$('prev').onclick = () => changePages(-1);
$('next').onclick = () => changePages(1);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if (event.defaultPrevented || event.isComposing ||
      event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;

  const target = event.target;
  if (target?.closest?.('input, textarea, select') || target?.isContentEditable) return;

  if ((step !== 'edit' && step !== 'export') || dictionaryOpen ||
      !$('source-pane').hidden || $('output-confirmation').open ||
      !current().records.length) return;

  event.preventDefault();
  changePages(event.key === 'ArrowLeft' ? -1 : 1);
});
$('jump').onchange = () => {
  const page = $('jump').valueAsNumber;
  if (Number.isInteger(page) && current().records[page - 1]) select(current().records[page - 1].id);
  else $('jump').value = position(selectedId) + 1;
};
$('zoom').onchange = () => {
  const zoom = $('zoom').value;
  $('sheet-holder').style.width = zoom === 'fit' ? '100%' : `${layout.width * 4 / 3 * Number(zoom)}px`;
};
$('export-pdf').onclick = () => output('pdf');
$('print').onclick = () => output('print');
window.addEventListener('afterprint', () => $('print-pages').replaceChildren());
$('dictionary-button').onclick = () => toggleDictionary(!dictionaryOpen);
$('close-dictionary').onclick = () => toggleDictionary(false);
$('autosave').checked = autosave;
$('autosave').onchange = () => {
  const enabled = $('autosave').checked;
  try {
    setSavedEnabled(enabled);
    autosave = enabled;
    if (enabled) scheduleSave(true);
    else {
      clearTimeout(storageTimer);
      storageQueue = storageQueue.catch(() => {}).then(async () => {
        await clearSession();
        storedBlobs.clear();
      }).catch(() => warn('O navegador recusou a limpeza dos dados salvos.'));
    }
  } catch {
    $('autosave').checked = autosave;
    warn('O navegador recusou o armazenamento local.');
  }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) scheduleSave(true); });
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if ($('output-confirmation').open && ['p', 'y', 'z'].includes(key)) {
    event.preventDefault();
    return;
  }
  if (key === 'p' && current().records.length) {
    event.preventDefault();
    dictionaryOpen = false;
    setStep('export');
    output('print');
  } else if (['y', 'z'].includes(key) && !event.target.closest('input, textarea, [contenteditable]')) {
    event.preventDefault();
    undoRedo(key === 'y' || event.shiftKey ? 'redo' : 'undo');
  }
});

if (autosave) {
  $('autosave').disabled = true;
  const startState = current();
  readSession().then(async restored => {
    if (!restored || restored.version !== 1 || current() !== startState) return;
    const records = restored.records.map(record => ({ ...record, draft: applyCivilNameWeight(record.draft) }));
    history = historyOf({ ...base, ...restored, records });
    selectedId = restored.selectedId;
    if (restored.records.length) step = 'edit';
    render();
    const saved = await Promise.all(restored.sources.map(async source => [source.id, await readStoredSource(source.id)]));
    for (const [id, blob] of saved) if (blob && !sourceBlobs.has(id)) sourceBlobs.set(id, blob);
    for (const [id, blob] of saved) if (blob) storedBlobs.add(id);
    if (restored.records.length) announce('Sessão local restaurada.');
  }).catch(() => warn('Não foi possível recuperar a sessão local.'))
    .finally(() => { $('autosave').disabled = false; });
}
render();
