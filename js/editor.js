import { applyCivilNameWeight, buildDraft, editName, markFirst, nameOf, originalMarks } from './authorities.js';
import { findRank, reviewManualFunction } from './dictionaries.js';
import { confirm, confirmable, issuesOf } from './validation.js';
import { byId, button, node, show } from './dom.js';

const fieldNames = ['ord', 'post', 'treatment', 'abbreviation', 'role', 'institution', 'cargo'];
export function createEditor(api) {
  const form = byId('editor-form');
  const field = name => form.elements.namedItem(name);
  const wordButtons = byId('word-buttons');
  const details = byId('original-details');
  let previousId, previousWords, previousIssueSignature, previousSource;

  function updateDraft(changes, key, options) {
    const item = api.getSelected();
    if (item) api.update(item.id, { ...item.draft, ...changes }, key, options);
  }

  for (const name of fieldNames) {
    const input = field(name);
    const event = input.tagName === 'SELECT' ? 'change' : 'input';
    input.addEventListener(event, () => {
      const item = api.getSelected();
      if (!item) return;
      const draft = item.draft;
      const value = input.value;
      if (value === draft[name]) return;
      const confirmed = { ...draft.confirmed };
      const flags = { ...draft.flags };
      const changes = { [name]: value, confirmed, flags };
      if (name === 'treatment') confirmed.treatment = true;
      if (name === 'abbreviation') confirmed.rank = true;
      if (name === 'role') {
        changes.sourceRole = 'manual';
        confirmed.alternative = true;
        flags.abbreviations = reviewManualFunction(value, api.getDictionaries().terms);
        delete confirmed.abbreviations;
        delete confirmed.spelling;
      }
      if (name === 'post') {
        const oldRank = findRank(draft.post, api.getDictionaries().ranks);
        const nextRank = findRank(value, api.getDictionaries().ranks);
        if (draft.abbreviation === oldRank.abbreviation) changes.abbreviation = nextRank.abbreviation;
        flags.rank = nextRank.unknown ? ['Posto sem abreviação cadastrada. Confira o posto e a abreviação.'] :
          nextRank.ambiguous ? ['Há mais de uma abreviação para este posto. Confira a força.'] : [];
        delete confirmed.rank;
      }
      if (name === 'institution' || name === 'cargo') delete confirmed.spelling;
      updateDraft(changes, event === 'input' ? `${item.id}:${name}` : '',
        { typing: input });
    });
  }

  for (const name of ['post', 'abbreviation']) {
    field(name).addEventListener('change', () => {
      const item = api.getSelected();
      if (!item) return;
      const draft = applyCivilNameWeight(item.draft);
      if (draft !== item.draft) api.update(item.id, draft, `${item.id}:${name}`);
    });
  }

  field('name').addEventListener('input', event => {
    const item = api.getSelected();
    if (!item) return;
    const draft = item.draft, words = editName(draft.words, event.target.value);
    const confirmed = { ...draft.confirmed };
    delete confirmed.spelling;
    updateDraft({ words, confirmed }, `${item.id}:name`, { typing: event.target });
  });
  field('position').addEventListener('change', () => {
    const item = api.getSelected();
    if (item && Number.isInteger(field('position').valueAsNumber)) api.move(item.id, field('position').valueAsNumber - 1);
    if (api.getSelected()) field('position').value = api.position(api.getSelected().id) + 1;
  });
  form.addEventListener('focusout', () => api.endGroup());
  form.addEventListener('submit', event => event.preventDefault());

  function setMarks(words) {
    const item = api.getSelected();
    updateDraft({ words, confirmed: { ...item.draft.confirmed, bold: true } });
  }

  wordButtons.addEventListener('click', event => {
    const target = event.target.closest('[data-word]');
    if (!target) return;
    const index = Number(target.dataset.word);
    const draft = api.getSelected().draft;
    setMarks(draft.words.map((word, i) => i === index ? { ...word, bold: !word.bold, source: 'manual' } : word));
    wordButtons.querySelector(`[data-word="${index}"]`)?.focus({ preventScroll: true });
  });

  form.querySelectorAll('[data-weight]').forEach(action => action.onclick = () => {
    const item = api.getSelected();
    const { words } = item.draft;
    const kind = action.dataset.weight;
    if (kind === 'original') {
      if (item.original) setMarks(originalMarks(words, item.original.originalWords)
        .map(word => ({ ...word, source: 'manual' })));
    } else if (kind === 'first') setMarks(markFirst(words, 'manual'));
    else setMarks(words.map(word => ({ ...word, bold: kind === 'all', source: 'manual' })));
  });

  byId('apply-source-fields').onclick = () => {
    const item = api.getSelected();
    const { draft, original } = item;
    const source = {
      ord: draft.ord, post: draft.post, institution: draft.institution, cargo: draft.cargo,
      originalWords: draft.words.map(word => ({ text: word.text, bold: word.bold })),
      notes: original?.notes ?? [],
    };
    const recalculated = buildDraft(source, api.getDictionaries());
    api.update(item.id, applyCivilNameWeight({ ...recalculated, words: draft.words,
      flags: { ...recalculated.flags, bold: draft.flags.bold ?? [] },
      confirmed: { bold: draft.confirmed.bold } }));
    api.announce('Campos de origem recalculados.');
  };
  byId('restore').onclick = () => {
    const item = api.getSelected();
    if (!item?.original) return;
    api.update(item.id, buildDraft(item.original, api.getDictionaries()));
    api.announce('Dados da origem restaurados.');
  };
  byId('duplicate').onclick = () => {
    const item = api.getSelected();
    if (item) api.duplicate(item);
  };
  byId('delete').onclick = () => {
    const item = api.getSelected();
    if (item) api.remove(item);
  };
  byId('alternative-inline').onclick = event => {
    if (!event.target.closest('button')) return;
    const { draft } = api.getSelected();
    updateDraft(confirm(draft, ['alternative']));
  };
  byId('record-issues').onclick = event => {
    if (!event.target.closest('button')) return;
    const item = api.getSelected();
    updateDraft(confirm(item.draft, confirmable(issuesOf(item))));
  };

  function render(item, position, count, typing) {
    show(form, !!item);
    show(byId('no-selection'), !item);
    if (!item) {
      byId('current-status').replaceChildren();
      previousId = null;
      return;
    }
    const { draft, original } = item;
    const changed = previousId !== item.id;
    previousId = item.id;
    if (changed) details.open = false;
    for (const name of fieldNames) {
      const input = field(name);
      if (input !== typing && input.value !== draft[name]) input.value = draft[name];
    }
    if (typing !== field('name') && field('name').value !== nameOf(draft)) field('name').value = nameOf(draft);
    field('position').max = count;
    field('position').value = position + 1;
    if (changed || previousWords !== draft.words) {
      const labels = { pdf: 'PDF original', suggested: 'Sugestão do sistema', manual: 'Edição manual',
        unresolved: 'Fonte inconclusiva', regular: 'Peso regular por padrão' };
      wordButtons.replaceChildren(...draft.words.map((word, index) => {
        const chip = node('button', word.text, 'word');
        chip.type = 'button';
        chip.dataset.word = index;
        chip.setAttribute('aria-pressed', String(word.bold));
        chip.title = labels[word.source] || '';
        return chip;
      }));
      form.querySelectorAll('[data-weight]').forEach(action => {
        action.disabled = !draft.words.length || (action.dataset.weight === 'original' && !original);
      });
      previousWords = draft.words;
    }
    byId('restore').disabled = !original;
    if (changed || previousSource !== original) {
      previousSource = original;
      const originals = byId('original-values');
      originals.replaceChildren();
      if (original) {
        const labels = { ord: 'ORD', post: 'Posto / função', name: 'Nome', institution: 'Instituição', cargo: 'Cargo' };
        for (const [key, label] of Object.entries(labels)) originals.append(node('dt', label), node('dd', original[key] || '—'));
      }
      const name = api.sourceName(item.sourceId);
      byId('source-links').replaceChildren(...(name ? [node('p', name, 'source-file-name')] : []),
        ...(original?.pages ?? []).map(page =>
          button(`Ver PDF original · p. ${page}`, 'small outline', () => api.openSource(item.sourceId, page))));
    }
    const issues = api.recordIssues(item);
    const signature = JSON.stringify(issues);
    if (changed || signature !== previousIssueSignature) {
      previousIssueSignature = signature;
      byId('current-status').replaceChildren(node('span', issues.length ? `${issues.length} pend.` : 'Conferida',
        issues.length ? 'tag pending' : 'tag'));
      const alternative = issues.some(issue => issue.key === 'alternative');
      const alt = byId('alternative-inline');
      show(alt, alternative);
      if (alternative) alt.replaceChildren(node('p', 'Sugestão da coluna INSTITUIÇÃO. Compare com a origem antes de confirmar.'),
        button('Confirmar função sugerida', 'link', () => {}));
      const other = issues.filter(issue => issue.key !== 'alternative');
      const target = byId('record-issues');
      show(target, other.length > 0);
      if (other.length) {
        const list = node('ul');
        list.append(...other.map(issue => node('li', issue.text)));
        target.replaceChildren(node('strong', 'Para conferir'), list);
        if (confirmable(other).length) target.append(button('Confirmar as sugestões desta ficha', 'link', () => {}));
      }
    }
  }

  return { render };
}
