// PDF.js resolves subset names and exposes sanitized font programs. OS/2 and
// head give weight evidence even when a resource is named /F12 or obfuscated.
function sfntWeight(bytes) {
  if (!bytes || bytes.byteLength < 12) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = Math.min(view.getUint16(4), Math.floor((bytes.byteLength - 12) / 16));
  let weight = null;
  for (let index = 0; index < tables; index++) {
    const entry = 12 + index * 16;
    const tag = view.getUint32(entry);
    const start = view.getUint32(entry + 8);
    const length = view.getUint32(entry + 12);
    if (start + length > bytes.byteLength) continue;
    if (tag === 0x4f532f32 && length >= 64) {
      const value = view.getUint16(start + 4);
      const flags = view.getUint16(start + 62);
      if (flags & 32) return 700;
      if (value >= 100 && value <= 1000) weight = value;
    }
    if (tag === 0x68656164 && length >= 46 && (view.getUint16(start + 44) & 1)) return 700;
  }
  return weight;
}

export function classifyFont(font, descriptorWeights = new Map()) {
  if (!font || font.error || font.isType3Font) return null;
  const name = String(font.name || '').replace(/^[A-Z]{6}\+/, '');
  const explicit = font.cssFontInfo?.fontWeight ?? descriptorWeights.get(name);
  const numeric = explicit === 'bold' ? 700 : Number(explicit);
  const embedded = sfntWeight(font.data);
  if (font.bold || font.black || numeric >= 600 || embedded >= 600 ||
      /bold|black|heavy|demi|semibold|(?:^|[-,])bd(?:mt)?$/i.test(name)) return true;
  if ((numeric >= 100 && numeric < 600) || embedded !== null ||
      /regular|roman|normal|book|times|arial|liberation|helvetica|calibri|courier|verdana/i.test(name)) return false;
  return null;
}

export async function fontDescriptors(bytes) {
  const weights = new Map();
  try {
    const { PDFDocument, PDFDict, PDFName, PDFNumber } = globalThis.PDFLib;
    const name = key => PDFName.of(key);
    const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
    for (const [, dict] of doc.context.enumerateIndirectObjects()) {
      if (!(dict instanceof PDFDict)) continue;
      const type = dict.get(name('Type'));
      if (type?.toString() !== '/FontDescriptor') continue;
      const family = dict.lookupMaybe(name('FontName'), PDFName)?.decodeText().replace(/^[A-Z]{6}\+/, '');
      const weight = dict.lookupMaybe(name('FontWeight'), PDFNumber)?.asNumber();
      const flags = dict.lookupMaybe(name('Flags'), PDFNumber)?.asNumber() ?? 0;
      if (family && (weight || (flags & 262144))) {
        const value = (flags & 262144) ? 700 : weight;
        if (weights.has(family) && weights.get(family) !== value) weights.set(family, null);
        else weights.set(family, value);
      }
    }
  } catch {
    // Text and font programs remain available through PDF.js.
  }
  return weights;
}
