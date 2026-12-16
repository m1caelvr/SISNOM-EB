import { compose, layout } from './document-layout.js';
import { drawSheet } from './preview.js';

const nextFrame = () => new Promise(resolve => setTimeout(resolve, 0));

export function layoutIssues(record, number, resources) {
  const plan = compose(record, number, resources);
  return [
    ...(plan.overflow ? [{ blocking: true, text: 'O conteúdo excede uma página no tamanho mínimo. Reduza o texto.' }] : []),
    ...(plan.unsupported.length ? [{ blocking: true,
      text: `A fonte não contém os caracteres ${plan.unsupported.join(' ')}. Confira sua grafia ou substitua a fonte.` }] : []),
  ];
}

function rgbHex(color, rgb) {
  return rgb(...[1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16) / 255));
}

export async function savePdf(records, resources, progress) {
  const { PDFDocument, rgb } = globalThis.PDFLib;
  const pdf = await PDFDocument.create();
  pdf.setTitle('Nominata de autoridades');
  pdf.setCreator('Mesa de Nominatas');
  pdf.registerFontkit(globalThis.fontkit);
  const fonts = Object.fromEntries(await Promise.all(Object.entries(resources.faces).map(async ([key, font]) =>
    [key, await pdf.embedFont(font.binary, { subset: true })])));
  const images = await Promise.all(resources.pictures.map(image => pdf.embedPng(image.binary)));
  const { width, height, banner } = layout;
  for (const [index, record] of records.entries()) {
    const page = pdf.addPage([width, height]);
    page.drawRectangle({ x: banner.x, y: height - banner.y - banner.height,
      width: banner.width, height: banner.height, color: rgbHex(banner.fill, rgb),
      borderColor: rgbHex(banner.border, rgb), borderWidth: banner.stroke });
    resources.pictures.forEach((spec, i) => page.drawImage(images[i], {
      x: spec.x, y: height - spec.y - spec.height, width: spec.width, height: spec.height,
    }));
    const plan = compose(record, index + 1, resources);
    if (plan.overflow || plan.unsupported.length) throw new Error(`Confira a diagramação da página ${index + 1}.`);
    for (const run of plan.runs) page.drawText(run.text, {
      x: run.x, y: height - run.y, font: fonts[run.face], size: run.size, color: rgb(0, 0, 0),
    });
    if (index % 8 === 0) {
      progress?.(index + 1, records.length);
      await nextFrame();
    }
  }
  return pdf.save();
}

export function downloadPdf(bytes) {
  const date = new Intl.DateTimeFormat('sv-SE').format(new Date());
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `NOMINATA_${date}.pdf` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function preparePrint(records, resources, container) {
  const fragment = document.createDocumentFragment();
  for (const [index, record] of records.entries()) {
    const page = document.createElement('section');
    page.className = 'print-page';
    page.append(drawSheet(record, index + 1, resources, false).documentPage);
    fragment.append(page);
    if (index % 12 === 0) await nextFrame();
  }
  container.replaceChildren(fragment);
  await document.fonts.ready;
}
