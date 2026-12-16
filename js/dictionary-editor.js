import { defaultRanks, defaultTerms, forces } from './dictionaries.js';
import { normalize } from './table.js';
import { byId, button, node } from './dom.js';

export function createDictionaryEditor(read, save) {
  let scratch;
  const message = byId('dictionary-message');
  function field(label, data, key, className = '') {
    const wrap = node('label', label, className);
    const input = node('input');
    input.value = data[key];
    input.addEventListener('input', () => { data[key] = input.value; });
    wrap.append(input);
    return wrap;
  }

  function render() {
    byId('rank-list').replaceChildren(...scratch.ranks.map((rank, index) => {
      const line = node('div', '', 'dictionary-line');
      const force = node('label', 'Força');
      const select = node('select');
      select.append(...forces.map(name => Object.assign(node('option', name), { value: name })));
      select.value = rank.force;
      select.onchange = () => { rank.force = select.value; };
      force.append(select);
      line.append(field('Posto', rank, 'title'), field('Abreviação', rank, 'abbreviation'),
        field('Variantes (separadas por |)', rank, 'aliases', 'line-second'), force,
        button('Remover', 'danger-link', () => { scratch.ranks.splice(index, 1); render(); }));
      return line;
    }));
    byId('term-list').replaceChildren(...scratch.terms.map((term, index) => {
      const line = node('div', '', 'dictionary-line');
      const ambiguous = node('label', 'Pedir conferência', 'line-second');
      const check = node('input');
      check.type = 'checkbox';
      check.checked = term.ambiguous;
      check.onchange = () => { term.ambiguous = check.checked; };
      ambiguous.prepend(check);
      line.append(field('Sigla', term, 'term'), field('Expansão', term, 'expansion'), ambiguous,
        button('Remover', 'danger-link', () => { scratch.terms.splice(index, 1); render(); }));
      return line;
    }));
  }

  byId('new-rank').onclick = () => {
    scratch.ranks.unshift({ title: '', abbreviation: '', aliases: '', force: 'Exército' });
    render();
    byId('rank-list').querySelector('input').focus();
  };
  byId('new-term').onclick = () => {
    scratch.terms.unshift({ term: '', expansion: '', ambiguous: false });
    render();
    byId('term-list').querySelector('input').focus();
  };
  byId('restore-dictionaries').onclick = () => {
    scratch = structuredClone({ ranks: defaultRanks, terms: defaultTerms });
    render();
    message.textContent = 'Padrão carregado. Salve para aplicar.';
  };
  byId('save-dictionaries').onclick = () => {
    const cleaned = value => value.trim();
    const ranks = scratch.ranks.map(rank => ({ ...rank, title: cleaned(rank.title),
      abbreviation: cleaned(rank.abbreviation), aliases: cleaned(rank.aliases) }));
    const terms = scratch.terms.map(term => ({ ...term, term: cleaned(term.term), expansion: cleaned(term.expansion) }));
    if (ranks.some(rank => !rank.title || !rank.abbreviation) || terms.some(term => !term.term || !term.expansion)) {
      message.textContent = 'Preencha todos os postos, abreviações, siglas e expansões.';
      return;
    }
    if (new Set(terms.map(term => normalize(term.term).replace(/\./g, ''))).size !== terms.length) {
      message.textContent = 'Remova as siglas duplicadas antes de salvar.';
      return;
    }
    save({ ranks, terms });
    message.textContent = 'Dicionários salvos.';
  };

  return {
    open() {
      scratch = structuredClone(read());
      message.textContent = '';
      render();
    },
  };
}
