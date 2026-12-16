const A4 = [297, 210].map(mm => mm * 72 / 25.4);
const [width, height] = A4;
const sx = width / 419.25, sy = height / 297.75;

// Measurements from the visible (cropped) original PDF, scaled to A4.
export const layout = {
  width, height,
  left: 38.32 * sx, right: 380.75 * sx, firstBaseline: 135.65 * sy,
  bodySize: 13.99 * sx, minBodySize: 20, lineHeight: 15.74 * sy,
  fieldGaps: [31.48 * sy, 32.23 * sy], lastBaseline: height - 54,
  number: { x: 400.95 * sx, y: (306 - 19.32) * sy, size: 19.98 * sx },
  banner: {
    x: 132.05 * sx, y: 32.57 * sy, width: 145.3 * sx, height: 23.18 * sy,
    baseline: 50.54 * sy, size: 14.99 * sx, fill: '#10d015', border: '#137714', stroke: .45,
  },
  images: [
    { x: 41.57 * sx, y: 19.97 * sy, width: 33.76 * sx, height: 56.17 * sy, file: 'brasao-esquerdo.png' },
    { x: 352.45 * sx, y: 25.57 * sy, width: 40.45 * sx, height: 53.92 * sy, file: 'brasao-direito.png' },
  ],
  typefaces: {
    regular: { file: 'LiberationSerif-Regular.ttf', family: 'Nominata Serif', weight: 400 },
    bold: { file: 'LiberationSerif-Bold.ttf', family: 'Nominata Serif', weight: 700 },
    number: { file: 'OpenSans-Regular.ttf', family: 'Nominata Numeração', weight: 400 },
  },
};

const assets = new URL('../assets/', import.meta.url);
const readBinary = async (folder, file) => {
  const response = await fetch(new URL(`${folder}/${file}`, assets));
  if (!response.ok) throw new Error(`Arquivo de diagramação indisponível: ${file}.`);
  return response.arrayBuffer();
};

let resourcesPromise;
export function getResources() {
  resourcesPromise ??= loadResources().catch(error => {
    resourcesPromise = undefined;
    throw error;
  });
  return resourcesPromise;
}

async function loadResources() {
  const [typefaces, pictures] = await Promise.all([
    Promise.all(Object.entries(layout.typefaces).map(async ([key, spec]) => {
      const binary = await readBinary('fonts', spec.file);
      const face = await new FontFace(spec.family, binary.slice(0), { weight: String(spec.weight) }).load();
      document.fonts.add(face);
      const font = globalThis.fontkit.create(new Uint8Array(binary));
      return [key, { binary, font, widths: new Map() }];
    })),
    Promise.all(layout.images.map(async spec => {
      const binary = await readBinary('images', spec.file);
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(new Blob([binary], { type: 'image/png' }));
      });
      return { ...spec, url, binary };
    })),
  ]);
  return { faces: Object.fromEntries(typefaces), pictures };
}

function measure(resources, face, text, size) {
  const { font, widths } = resources.faces[face];
  let width = widths.get(text);
  if (width === undefined) {
    width = font.layout(text).glyphs.reduce((sum, glyph) => sum + glyph.advanceWidth, 0) / font.unitsPerEm;
    // Bound memory when working with successive large sessions.
    if (widths.size > 16000) widths.clear();
    widths.set(text, width);
  }
  return width * size;
}

const words = (text, face) => (String(text).trim().match(/\S+/gu) ?? []).map(text => ({ text, face }));

function wrap(parts, size, resources, maxWidth) {
  const lines = [];
  let line = [], lineWidth = 0;
  const finish = () => {
    if (line.length) lines.push(line);
    line = [];
    lineWidth = 0;
  };
  const add = (part, gap) => {
    const last = line.at(-1);
    const text = gap ? ' ' + part.text : part.text;
    const wordWidth = measure(resources, part.face, text, size);
    if (last?.face === part.face) {
      last.text += text;
      last.width += wordWidth;
    } else line.push({ face: part.face, text, offset: lineWidth, width: wordWidth });
    lineWidth += wordWidth;
  };
  for (const part of parts) {
    const wordWidth = measure(resources, part.face, part.text, size);
    const spacedWidth = measure(resources, part.face, ' ' + part.text, size);
    if (line.length && lineWidth + spacedWidth > maxWidth) finish();
    if (wordWidth <= maxWidth) {
      add(part, line.length > 0);
      continue;
    }
    // Use grapheme boundaries so an unusually long input fits without cutting accents.
    const graphemes = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(part.text);
    for (const { segment } of graphemes) {
      if (lineWidth + measure(resources, part.face, segment, size) > maxWidth) finish();
      add({ ...part, text: segment }, false);
    }
  }
  finish();
  return lines;
}

export function compose(record, number, resources) {
  const { draft } = record;
  const fields = [
    [{ text: 'Cargo:', face: 'regular' }, { text: draft.treatment, face: 'bold' }],
    [{ text: 'Nome:', face: 'regular' }, ...words(draft.abbreviation, 'regular'),
      ...draft.words.map(word => ({ text: word.text, face: word.bold ? 'bold' : 'regular' }))],
    [{ text: 'Função:', face: 'regular' }, ...words(draft.role, 'bold')],
  ];
  const widest = layout.right - layout.left;
  let result = [], overflow = false;
  for (let size = layout.bodySize; size >= layout.minBodySize; size -= .5) {
    const ratio = size / layout.bodySize;
    let y = layout.firstBaseline;
    result = [];
    for (const [index, parts] of fields.entries()) {
      const lines = wrap(parts, size, resources, widest);
      for (const [i, line] of lines.entries()) {
        result.push(...line.map(run => ({
          ...run, x: layout.left + run.offset, y: y + i * layout.lineHeight * ratio, size,
        })));
      }
      if (index < fields.length - 1) y += (lines.length - 1) * layout.lineHeight * ratio + layout.fieldGaps[index] * ratio;
    }
    overflow = result.at(-1).y > layout.lastBaseline;
    if (!overflow) break;
  }
  const unsupported = new Set();
  for (const run of result) {
    for (const character of run.text) {
      if (!resources.faces[run.face].font.hasGlyphForCodePoint(character.codePointAt(0))) unsupported.add(character);
    }
  }
  const header = 'AUTORIDADE';
  const bannerWidth = measure(resources, 'bold', header, layout.banner.size);
  const page = String(number);
  const pageWidth = measure(resources, 'number', page, layout.number.size);
  return {
    overflow, unsupported: [...unsupported],
    runs: [
      { text: header, face: 'bold', x: layout.banner.x + (layout.banner.width - bannerWidth) / 2,
        y: layout.banner.baseline, size: layout.banner.size, width: bannerWidth },
      ...result.filter(run => run.y <= layout.lastBaseline),
      { text: page, face: 'number', x: layout.number.x - pageWidth, y: layout.number.y,
        size: layout.number.size, width: pageWidth },
    ],
  };
}
