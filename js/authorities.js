import { findRank, expandFunction, separateRank } from "./dictionaries.js";
import { cellText, normalize } from "./table.js";

const tidy = (value) =>
  String(value ?? "")
    .replace(/\s+/gu, " ")
    .trim();
const title = (value) =>
  tidy(value).normalize("NFC").toLocaleUpperCase("pt-BR");
const particles = new Set([
  "DA",
  "DAS",
  "DE",
  "DO",
  "DOS",
  "E",
  "DI",
  "DEL",
  "DELLA",
  "VAN",
  "VON",
]);
const treatmentOnly = /^(?:senhor|senhora)[.!]?$/iu;
const feminine =
  /\b(?:senhora|deputada|desembargadora|procuradora|consultora|juiza|secretaria|diretora|assessora|vereadora|prefeita|governadora|ministra|presidenta|senadora|embaixadora|vice-presidente eleita|capita|advogada|defensora|doutora|reitora)\b/u;
const masculine =
  /\b(?:senhor|deputado|desembargador|procurador|consultor|juiz|secretario|diretor|assessor|vereador|prefeito|governador|ministro|senador|embaixador|advogado|defensor|doutor|general|marechal)\b/u;

export function inferTreatment(post, cargo, institution, name) {
  const decide = (value) => {
    const text = normalize(value);
    if (feminine.test(text)) return "SENHORA";
    if (masculine.test(text)) return "SENHOR";
    return "";
  };
  const first = decide(post);
  const other = decide(cargo) || decide(institution);
  if (first)
    return {
      value: first,
      conflict: Boolean(other && first !== other),
      ambiguous: false,
    };
  const clue =
    /^(?:ANA|MARIA|JOANA|CL[ÁA]UDIA|[ÂA]NGELA|GABRIELA|JULIANA|FERNANDA)(?: |$)/u.test(
      name,
    );
  return {
    value: other || (clue ? "SENHORA" : "SENHOR"),
    conflict: false,
    ambiguous: true,
  };
}

export function markFirst(words, source = "suggested") {
  let significant = 0;
  return words.map((word) => {
    const bold = significant < 2;
    if (!particles.has(word.text)) significant++;
    return { ...word, bold, source };
  });
}

export function editName(oldWords, raw) {
  const result = [];
  const used = new Set();
  for (const [index, text] of (title(raw).match(/\S+/gu) ?? []).entries()) {
    const at =
      oldWords[index]?.text === text && !used.has(index)
        ? index
        : oldWords.findIndex((word, i) => word.text === text && !used.has(i));
    if (at < 0) result.push({ text, bold: false, source: "manual" });
    else {
      used.add(at);
      result.push({ ...oldWords[at], text });
    }
  }
  return result;
}

export function originalMarks(words, originalWords) {
  const used = new Set();
  return words.map((word, i) => {
    const at =
      originalWords[i]?.text === word.text && !used.has(i)
        ? i
        : originalWords.findIndex(
            (original, index) =>
              original.text === word.text && !used.has(index),
          );
    if (at < 0) return { ...word, bold: false, source: "manual" };
    used.add(at);
    return {
      ...word,
      bold: originalWords[at].bold === true,
      source: originalWords[at].bold === null ? "unresolved" : "pdf",
    };
  });
}

export function applyCivilNameWeight(draft) {
  if (draft.abbreviation.trim()) return draft;
  const hasAutomaticMarks = draft.words.some(
    (word) => word.source !== "manual" && word.source !== "regular",
  );
  if (!hasAutomaticMarks && !draft.flags.bold?.length) return draft;
  return {
    ...draft,
    flags: { ...draft.flags, bold: [] },
    words: draft.words.map((word) =>
      word.source === "manual"
        ? word
        : { ...word, bold: false, source: "regular" },
    ),
  };
}

function removeNotes(lines) {
  const note =
    /(?:^|[;,(–—]\s*)\b(?:antig[oa]\s+(?:cmt\.?|comandante)\b|ex[\s-]*alun[oa]\b)/iu;
  let removed = false;
  const kept = [];
  for (const line of lines.split(/\r?\n/gu)) {
    const index = line.search(note);
    if (index >= 0) {
      removed = true;
      if (index) kept.push(line.slice(0, index).trim());
      continue;
    }
    if (removed && /^(?:turma\b|\(?art\.?\)?$|do CPOR$)/iu.test(line.trim()))
      continue;
    kept.push(line);
  }
  return { value: tidy(kept.join(" ")), removed };
}

const roleVariants = [
  ["procurador", "procuradora"],
  ["consultor juridico", "consultora juridica"],
  ["juiz", "juiza"],
  ["desembargador", "desembargadora"],
  ["deputado", "deputada"],
  ["secretario", "secretaria"],
  ["diretor", "diretora"],
  ["assessor", "assessora"],
  ["vereador", "vereadora"],
  ["prefeito", "prefeita"],
  ["governador", "governadora"],
  ["ministro", "ministra"],
  ["senador", "senadora"],
  ["advogado", "advogada"],
  ["defensor", "defensora"],
];

function preserveSourceTitle(post, role) {
  const sourceWords = tidy(post).split(" ");
  const roleWords = role.split(" ");

  for (const variants of roleVariants) {
    const size = variants[0].split(" ").length;
    const sourceTitle = normalize(sourceWords.slice(0, size).join(" "));
    const cargoTitle = normalize(roleWords.slice(0, size).join(" "));

    if (
      sourceTitle !== cargoTitle &&
      variants.includes(sourceTitle) &&
      variants.includes(cargoTitle)
    ) {
      return [...sourceWords.slice(0, size), ...roleWords.slice(size)].join(" ");
    }
  }

  return role;
}

export function buildDraft(original, dictionaries) {
  const { ranks, terms } = dictionaries;
  const { ord, post, institution, cargo, originalWords, notes } = original;
  const uncertainBold = originalWords.some((word) => word.bold === null);
  const anyBold = originalWords.some((word) => word.bold === true);
  const pdfWords = originalWords.map((word) => ({
    ...word,
    bold: word.bold === true,
    source: word.bold === null ? "unresolved" : "pdf",
  }));
  const words = anyBold
    ? pdfWords.map((word) =>
        word.source === "unresolved" ? { ...word, source: "suggested" } : word,
      )
    : markFirst(pdfWords);
  const suggested = inferTreatment(
    post,
    cargo,
    institution,
    words.map((word) => word.text).join(" "),
  );
  const rank = findRank(post, ranks);
  const isAlternative = !tidy(cargo) || treatmentOnly.test(tidy(cargo));
  const cleaned = removeNotes(isAlternative ? institution : cargo);
  const roleText = !isAlternative && original.format !== "individual"
  ? preserveSourceTitle(post, cleaned.value)
  : cleaned.value;

  const expanded = expandFunction(roleText, terms);
  return applyCivilNameWeight({
    ord,
    post: tidy(post),
    institution: tidy(institution),
    cargo: tidy(cargo),
    treatment: original.treatment || suggested.value,
    abbreviation: rank.abbreviation,
    words,
    role: expanded.value,
    sourceRole: isAlternative ? "institution" : "cargo",
    confirmed: {},
    flags: {
      table: notes,
      bold: uncertainBold
        ? [
            anyBold
              ? "Parte dos pesos tipográficos é inconclusiva. Confira os destaques."
              : "Peso da fonte inconclusivo. Foram sugeridos os dois primeiros componentes nominais.",
          ]
        : [],
      treatment: original.treatment
        ? []
        : suggested.ambiguous
          ? ["Tratamento sugerido a partir de pistas secundárias."]
          : suggested.conflict
            ? [
                "POSTO/FUNÇÃO e CARGO ou INSTITUIÇÃO indicam tratamentos diferentes.",
              ]
            : [],
      rank: rank.unknown
        ? [
            "Posto sem abreviação cadastrada. Confira o posto e indique a abreviação.",
          ]
        : rank.ambiguous
          ? ["Há mais de uma abreviação para este posto. Confira a força."]
          : [],
      abbreviations: expanded.warnings,
    },
  });
}

export function unpackRow(row, dictionaries) {
  if (row.format === "individual") {
    const { post, words } = separateRank(
      row.individualName,
      dictionaries.ranks,
    );
    return {
      ord: row.ord,
      post,
      name: words.map((word) => word.text).join(" "),
      institution: "",
      cargo: row.individualRole,
      treatment: row.treatment,
      format: row.format,
      notes: row.notes,
      pages: row.pages,
      originalWords: words.map((word) => ({ ...word, text: title(word.text) })),
    };
  }
  const original = {
    ord: row.ord,
    post: cellText(row.cells[1], "\n"),
    name: cellText(row.cells[2], "\n"),
    institution: cellText(row.cells[3], "\n"),
    cargo: cellText(row.cells[4], "\n"),
    originalWords: row.cells[2]
      .flat()
      .map((word) => ({ text: title(word.text), bold: word.bold })),
    notes: row.notes,
    pages: row.pages,
  };
  return original;
}

export function makeAuthority(row, dictionaries, sourceId) {
  const original = row ? unpackRow(row, dictionaries) : null;
  const draft = original
    ? buildDraft(original, dictionaries)
    : {
        ord: "",
        post: "",
        institution: "",
        cargo: "",
        treatment: "SENHOR",
        abbreviation: "",
        words: [],
        role: "",
        sourceRole: "manual",
        confirmed: {},
        flags: {},
      };
  return {
    id: crypto.randomUUID(),
    sourceId: sourceId || null,
    original,
    draft,
  };
}

export const nameOf = (draft) => draft.words.map((word) => word.text).join(" ");
