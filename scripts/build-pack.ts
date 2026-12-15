import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SITE } from "../src/config/site";
import { maxSchedule } from "../src/game/schedule";
import type { Question } from "../src/game/types";
import { validateQuestions } from "../src/game/validate";

const useFixture = process.env.SUREISH_FIXTURE === "1";
const file = useFixture ? "fixture.dev.json" : "questions.json";
const questions: Question[] = JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8"));

const errors = validateQuestions(questions, questions.length);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

const schedule = maxSchedule(questions, SITE.launchDate);

const out = new URL("../public/data/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL("questions.json", out), JSON.stringify(questions));
writeFileSync(new URL("schedule.json", out), JSON.stringify(schedule));
for (const lang of ["pl", "de"] as const) {
  if (useFixture) {
    writeFileSync(new URL(`questions.${lang}.json`, out), JSON.stringify(questions));
    continue;
  }
  const table: Record<string, { text: string; title?: string; unit: string; context: string }> = JSON.parse(
    readFileSync(new URL(`../data/i18n/${lang}.json`, import.meta.url), "utf8"),
  );
  const missing = questions.filter((q) => !table[q.id] || !table[q.id].text || !table[q.id].context || !table[q.id].unit);
  if (missing.length) {
    console.error(`${lang}: missing translations for ${missing.map((q) => q.id).join(", ")}`);
    process.exit(1);
  }
  const packed = questions.map(({ note: _note, ...q }) => ({ ...q, ...table[q.id] }));
  writeFileSync(new URL(`questions.${lang}.json`, out), JSON.stringify(packed));
}
console.log(`${file}: ${questions.length} questions, ${schedule.length} days`);
