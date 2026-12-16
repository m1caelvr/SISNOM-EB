import { getDocument, GlobalWorkerOptions, OPS } from '../assets/vendor/pdf.min.mjs';
import { classifyFont, fontDescriptors } from './font-analysis.js';
import { createTableParser, lineSegments } from './table.js';
import { readIndividualPage } from './individual-pdf.js';

const vendor = new URL('../assets/vendor/', import.meta.url);
GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', vendor).href;
const get = path => new URL(path, vendor).href;
const pause = () => new Promise(resolve => setTimeout(resolve, 0));

export async function readPdf(buffer, progress, password) {
  const bytes = new Uint8Array(buffer);
  const descriptors = fontDescriptors(bytes);
  const task = getDocument({
    data: bytes.slice(), isEvalSupported: false, enableXfa: false, fontExtraProperties: true,
    cMapUrl: get('cmaps/'), cMapPacked: true, standardFontDataUrl: get('standard_fonts/'),
    wasmUrl: get('wasm/'), iccUrl: get('iccs/'), ...(password ? { password } : {}),
  });
  try {
    const doc = await task.promise;
    const parser = createTableParser();
    const individual = [];
    const failures = [];
    const weights = await descriptors;
    const cache = new Map();
    for (let number = 1; number <= doc.numPages; number++) {
      progress(number, doc.numPages);
      try {
        const page = await doc.getPage(number);
        const viewport = page.getViewport({ scale: 1 });
        const [content, operations] = await Promise.all([
          page.getTextContent({ disableNormalization: true }),
          page.getOperatorList().catch(() => null),
        ]);
        const items = content.items.filter(item => item.str?.trim()).map(item => {
          const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
          const size = Math.hypot(item.transform[0], item.transform[1]) || item.height || 10;
          if (!cache.has(item.fontName) && page.commonObjs.has(item.fontName))
            cache.set(item.fontName, classifyFont(page.commonObjs.get(item.fontName), weights));
          return { text: item.str.replace(/\u00ad/gu, ''), x, y, cx: x + item.width / 2,
            width: item.width, size, bold: cache.get(item.fontName) ?? null };
        });
        const segments = operations ? lineSegments(operations, OPS, viewport) : { horizontal: [], vertical: [] };
        const pageData = { ...viewport, number, items, segments };
        const authority = readIndividualPage(pageData);
        if (authority) individual.push(authority);
        else parser.process(pageData);
        page.cleanup();
      } catch (error) {
        failures.push(`Página ${number}: ${error.message || 'falha de leitura'}`);
      }
      await pause();
    }
    const result = parser.finish();
    const rows = [...result.rows, ...individual].sort((a, b) => a.pages[0] - b.pages[0]);
    return { ...result, rows, textPages: result.textPages + individual.length,
      warnings: [...result.warnings, ...failures], doc, bytes: buffer };
  } catch (error) {
    await task.destroy().catch(() => {});
    throw error;
  }
}

export async function openOriginal(buffer, password) {
  return getDocument({
    data: new Uint8Array(buffer).slice(), isEvalSupported: false, enableXfa: false,
    cMapUrl: get('cmaps/'), cMapPacked: true, standardFontDataUrl: get('standard_fonts/'),
    wasmUrl: get('wasm/'), iccUrl: get('iccs/'), ...(password ? { password } : {}),
  }).promise;
}
