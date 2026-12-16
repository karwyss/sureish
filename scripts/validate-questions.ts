import { readFileSync } from "node:fs";
import { unverified, validateNotes, validateQuestions } from "../src/game/validate";

const EXPECTED = Number(process.env.EXPECTED_QUESTIONS ?? 209);
const list = JSON.parse(readFileSync(new URL("../data/questions.json", import.meta.url), "utf8"));

const errors = [...validateQuestions(list, EXPECTED), ...validateNotes(list)];
const pending = unverified(list);

if (pending.length) console.log(`Unverified (${pending.length}): ${pending.join(", ")}`);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`OK: ${list.length} questions`);
