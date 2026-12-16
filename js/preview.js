import { compose, layout } from './document-layout.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
function svgElement(name, attributes) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

export function drawSheet(record, number, resources, accessible = true) {
  const { width, height, banner } = layout;
  const documentPage = svgElement('svg', {
    viewBox: `0 0 ${width} ${height}`, class: 'document-page',
    role: 'img', 'aria-label': `Nominata — página ${number}`,
  });
  if (!accessible) documentPage.setAttribute('aria-hidden', 'true');
  documentPage.append(svgElement('rect', { width, height, fill: '#fff' }));
  documentPage.append(...resources.pictures.map(image =>
    svgElement('image', { x: image.x, y: image.y, width: image.width, height: image.height, href: image.url })));
  documentPage.append(svgElement('rect', {
    x: banner.x, y: banner.y, width: banner.width, height: banner.height,
    fill: banner.fill, stroke: banner.border, 'stroke-width': banner.stroke,
  }));
  const plan = compose(record, number, resources);
  for (const run of plan.runs) {
    const type = layout.typefaces[run.face];
    const text = svgElement('text', {
      x: run.x, y: run.y, 'font-size': run.size, 'font-family': type.family,
      'font-weight': type.weight, 'xml:space': 'preserve', 'font-kerning': 'none', fill: '#000',
    });
    if (run.width > 0) {
      text.setAttribute('textLength', run.width);
      text.setAttribute('lengthAdjust', 'spacing');
    }
    text.style.whiteSpace = 'pre';
    text.textContent = run.text;
    documentPage.append(text);
  }
  return { documentPage, plan };
}

export function showThumbnails(root, records, selected, resources, select, readRecord) {
  root.replaceChildren();
  if (!records.length) return () => {};
  const fragment = document.createDocumentFragment();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      const index = Number(entry.target.dataset.index);
      entry.target.querySelector('span').before(drawSheet(readRecord(index) ?? records[index], index + 1, resources, false).documentPage);
    }
  }, { root, rootMargin: '0px 120px 0px 120px' });
  records.forEach((record, index) => {
    const item = document.createElement('button');
    const label = document.createElement('span');
    label.textContent = String(index + 1);
    item.type = 'button';
    item.className = 'thumbnail';
    item.dataset.index = index;
    item.classList.toggle('active', selected === record.id);
    item.setAttribute('aria-label', `Abrir página ${index + 1}`);
    item.setAttribute('aria-current', selected === record.id ? 'page' : 'false');
    item.onclick = () => select(record.id);
    item.append(label);
    fragment.append(item);
    observer.observe(item);
  });
  root.append(fragment);
  return () => observer.disconnect();
}
