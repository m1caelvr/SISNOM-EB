import { nameOf } from "./authorities.js";

const maybeTypo =
  /\uFFFD|[^\s]*([bcdfgjklmpqrstvwxyz])\1\1[^\s]*|\b(?:filhio|barvbosa|abrãao|pernmabuco|oficias da reserva|câmera municipal)\b/iu;

export function issuesOf(record) {
  const { draft } = record;
  const issues = [];
  const add = (key, text, reviewable = true) => {
    if (!reviewable || !draft.confirmed[key])
      issues.push({ key, text, reviewable });
  };
  if (!nameOf(draft))
    add("missing-name", "Nome da autoridade em branco.", false);
  if (!draft.role.trim()) add("missing-role", "Função em branco.", false);
  if (draft.sourceRole === "institution" && !draft.confirmed.alternative)
    add("alternative", "Função sugerida a partir da coluna INSTITUIÇÃO.");
  for (const [key, messages] of Object.entries(draft.flags)) {
    for (const message of messages) add(key, message);
  }
  if (
    maybeTypo.test(
      `${nameOf(draft)} ${draft.role} ${draft.institution} ${draft.cargo}`,
    )
  )
    add(
      "spelling",
      "Possível grafia irregular na origem. Compare os textos antes de corrigir.",
    );
  return issues;
}

export function confirmable(issues) {
  return issues.filter((issue) => issue.reviewable).map((issue) => issue.key);
}

export function confirm(draft, keys) {
  const confirmed = { ...draft.confirmed };
  for (const key of keys) confirmed[key] = true;
  return { ...draft, confirmed };
}
