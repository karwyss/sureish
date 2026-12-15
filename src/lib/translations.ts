import pl from "../../data/i18n/pl.json";
import de from "../../data/i18n/de.json";
import type { Lang } from "../i18n/dict";
import type { Question } from "../game/types";

export interface Translation {
  text: string;
  title?: string;
  unit: string;
  context: string;
}

const tables: Record<Exclude<Lang, "en">, Record<string, Translation>> = { pl, de };

/** The question as shown in a language. English is the stored original. */
export function localize(q: Question, lang: Lang): Question {
  if (lang === "en") return q;
  const t = tables[lang][q.id];
  return t ? { ...q, ...t, title: t.title } : q;
}
