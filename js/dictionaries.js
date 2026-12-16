import { normalize } from "./table.js";

const army = [
  ["Marechal", "Mal"],
  ["General de Exército", "Gen Ex", "General do Exército|Gen de Ex"],
  ["General de Divisão", "Gen Div", "Gen de Div"],
  ["General de Brigada", "Gen Bda", "Gen de Bda"],
  ["Coronel", "Cel"],
  ["Tenente-Coronel", "Ten Cel", "Tenente Coronel"],
  ["Major", "Maj"],
  ["Capitão", "Cap"],
  [
    "Primeiro-Tenente",
    "1º Ten",
    "1º Tenente|Primeiro Tenente|Primeira-Tenente|1° Tenente",
  ],
  [
    "Segundo-Tenente",
    "2º Ten",
    "2º Tenente|Segundo Tenente|Segunda-Tenente|2° Tenente",
  ],
  ["Aspirante a Oficial", "Asp Of", "Aspirante-a-Oficial"],
  ["Subtenente", "S Ten", "Sub Ten|Sub-Tenente"],
  [
    "Primeiro-Sargento",
    "1º Sgt",
    "1º Sargento|Primeiro Sargento|Primeira-Sargento",
  ],
  [
    "Segundo-Sargento",
    "2º Sgt",
    "2º Sargento|Segundo Sargento|Segunda-Sargento",
  ],
  [
    "Terceiro-Sargento",
    "3º Sgt",
    "3º Sargento|Terceiro Sargento|Terceira-Sargento",
  ],
  ["Cabo", "Cb"],
  ["Soldado", "Sd"],
];

export const forces = [
  "Exército",
  "Marinha",
  "Aeronáutica",
  "Polícia Militar",
  "Corpo de Bombeiros",
  "Outra",
];
export const defaultRanks = army.map(([title, abbreviation, aliases = ""]) => ({
  title,
  abbreviation,
  aliases,
  force: "Exército",
}));

export const defaultTerms = [
  ["Cmt", "Comandante"],
  ["CMNE", "Comando Militar do Nordeste"],
  ["CPOR", "Centro de Preparação de Oficiais da Reserva"],
  ["Bda", "Brigada"],
  ["Inf", "Infantaria"],
  ["Mtz", "Motorizada"],
  ["Gpt", "Grupamento"],
  ["TJPE", "Tribunal de Justiça de Pernambuco"],
  ["AORE", "Associação dos Oficiais da Reserva do Exército"],
  ["CJU", "Consultoria Jurídica da União"],
  ["PJM", "Procuradoria da Justiça Militar"],
  ["TRF", "Tribunal Regional Federal"],
  ["Gpt E", "Grupamento de Engenharia"],
].map(([term, expansion, ambiguous = false]) => ({
  term,
  expansion,
  ambiguous,
}));

const key = (value) =>
  normalize(value)
    .replace(/[-–—]/g, " ")
    .replace(/°/g, "º")
    .replace(/[.]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const boundary = (pattern) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "giu");

export function separateRank(words, ranks) {
  const aliases = new Set(
    ranks
      .flatMap((rank) => [
        rank.title,
        rank.abbreviation,
        ...rank.aliases.split("|"),
      ])
      .map(key)
      .filter(Boolean),
  );
  const maxLength = Math.max(
    0,
    ...[...aliases].map((alias) => alias.split(" ").length),
  );
  let end = Math.min(words.length - 1, maxLength);
  const prefix = () =>
    words
      .slice(0, end)
      .map((word) => word.text)
      .join(" ");
  while (end > 0 && !aliases.has(key(prefix()))) end--;
  if (
    end > 0 &&
    end < words.length - 1 &&
    /^(?:R\/[12]|RR|QO[A-Z]{1,4})$/iu.test(words[end].text)
  )
    end++;
  return { post: prefix(), words: words.slice(Math.max(0, end)) };
}

export function findRank(post, ranks) {
  const val = key(post);
  const force = /bombeir/u.test(val)
    ? "Corpo de Bombeiros"
    : /policia militar|(?:^| )pm(?: |$)/u.test(val)
      ? "Polícia Militar"
      : /marinha|naval/u.test(val)
        ? "Marinha"
        : /aeronautica|(?:^| )fab(?: |$)/u.test(val)
          ? "Aeronáutica"
          : /exercito/u.test(val)
            ? "Exército"
            : "";
  const candidates = ranks.flatMap((rank) =>
    [rank.title, rank.abbreviation, ...rank.aliases.split("|")]
      .map((alias) => ({ rank, alias: key(alias) }))
      .filter(
        (item) =>
          item.alias &&
          (val === item.alias || val.startsWith(item.alias + " ")),
      ),
  );
  candidates.sort(
    (a, b) =>
      b.alias.length - a.alias.length ||
      Number(b.rank.force === (force || "Exército")) -
        Number(a.rank.force === (force || "Exército")),
  );
  const best = candidates[0];
  const qualifiers =
    post.match(/\b(?:R\s*\/\s*[12]|RR|QO[A-Z]{1,4})\b/giu) ?? [];
  if (best) {
    const variants = candidates.filter((item) => item.alias === best.alias);
    const matching = force
      ? variants.filter((item) => item.rank.force === force)
      : variants;
    const ambiguous =
      new Set(
        (matching.length ? matching : variants).map(
          (item) => item.rank.abbreviation,
        ),
      ).size > 1;
    return {
      abbreviation: [
        best.rank.abbreviation,
        ...qualifiers.filter(
          (q) => !key(best.rank.abbreviation).includes(key(q)),
        ),
      ]
        .join(" ")
        .replace(/R\s*\/\s*([12])/giu, "R/$1"),
      ambiguous,
    };
  }
  return {
    abbreviation: "",
    unknown:
      /\b(gen(?:eral)?|almirante|brigadeir\w*|tenente|sargento|oficial|coronel|capita[no]|aspirante|suboficial|subtenente|comandante|soldad[oa]|cadete|cabo)\b/u.test(
        val,
      ),
  };
}

export function expandFunction(value, terms) {
  const warnings = [];
  const contexts = [
    [/\bCmt\.?\s+(?:(?:do|de)\s+)?CMNE\b/giu, "Comandante Militar do Nordeste"],
    [/\bCmt\.?\s+(?=\d+ª\s+Bda\b)/giu, "Comandante da "],
    [/\bCmt\.?\s+(?=\d+º\s+Gpt\b)/giu, "Comandante do "],
    [
      /(\d+ª\s+)Bda\.?\s+Inf\.?\s+Mtz\.?/giu,
      "$1Brigada de Infantaria Motorizada",
    ],
  ];
  let expanded = value.replace(/\s+/gu, " ").trim();
  const custom = new Map(terms.map((item) => [key(item.term), item]));
  const hasDefaults = (keys) =>
    keys.every((term) => {
      const original = defaultTerms.find(
        (item) => key(item.term) === key(term),
      );
      const current = custom.get(key(term));
      return current?.expansion === original?.expansion && !current?.ambiguous;
    });
  const contextKeys = [
    ["Cmt", "CMNE"],
    ["Cmt", "Bda"],
    ["Cmt", "Gpt"],
    ["Bda", "Inf", "Mtz"],
  ];
  contexts.forEach(([pattern, replacement], index) => {
    if (hasDefaults(contextKeys[index]))
      expanded = expanded.replace(pattern, replacement);
  });
  const termsByLength = [...terms]
    .filter((item) => item.term.trim())
    .sort((a, b) => b.term.length - a.term.length);
  if (termsByLength.length) {
    const pattern = termsByLength
      .map((item) => escape(item.term.trim()))
      .join("|");
    expanded = expanded.replace(boundary(pattern), (found) => {
      const definition = custom.get(key(found));
      if (!definition) return found;
      if (definition.ambiguous) {
        warnings.push(
          `Expansão ambígua de “${found}”. Sugestão: ${definition.expansion}.`,
        );
        return found;
      }
      return definition.expansion || found;
    });
  }
  for (const token of expanded.match(
    /\b(?:[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]{2,}|[A-Z][a-z]{1,4}\.(?=\s|$))\b\.?/gu,
  ) ?? []) {
    if (!warnings.some((message) => message.includes(`“${token}”`)))
      warnings.push(`Confira a forma por extenso de “${token}”.`);
  }
  return { value: expanded, warnings: [...new Set(warnings)] };
}

export function reviewManualFunction(value, terms) {
  const recognition = expandFunction(value, terms);
  if (recognition.value !== value.trim().replace(/\s+/gu, " ")) {
    return [
      `Confira as abreviações. Sugestão por extenso: ${recognition.value}.`,
      ...recognition.warnings,
    ];
  }
  return recognition.warnings;
}
