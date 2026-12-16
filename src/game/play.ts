import { SITE } from "../config/site";
import { DICT, currentLang, langPath, type Dict } from "../i18n/dict";
import { track } from "./analytics";
import { daysBetween, localDateString, puzzleNumber } from "./daily";
import { DualSlider } from "./slider";
import { formatterFor, orderOfMagnitude, rangeOf, valueToPosition } from "./slider-math";
import { hitFor, questionPoints } from "./scoring";
import { averageWidth, bestDay, calibration, playerType, type AnswerRecord } from "./stats";
import { recordCompletion } from "./streak";
import { loadStore, saveStore, type DayState, type Store } from "./storage";
import type { Question } from "./types";
import { syncAllLeagues } from "./league-client";
import { installOffer, pushOffer, sendPlayed } from "./pwa";
import { adSlot, answerRows, el, iconEl, progressDots, rulesCard, rulesSeen } from "./ui";

const lang = currentLang();
const L: Dict = DICT[lang];
const root = document.getElementById("game") as HTMLElement;
const store: Store = loadStore();

function today(): string {
  const override = new URLSearchParams(location.search).get("date");
  if (import.meta.env.DEV && override && /^\d{4}-\d{2}-\d{2}$/.test(override)) return override;
  return localDateString(new Date());
}

function say(message: string, detail?: string): void {
  root.replaceChildren(el("p", { role: "status" }, message), ...(detail ? [el("p", {}, detail)] : []));
}

function ads(placement: Parameters<typeof adSlot>[0]): Node[] {
  const slot = adSlot(placement);
  return slot ? [slot] : [];
}

/** Brings a new screen into view without moving the page when the top of the game is already visible. */
function settle(): void {
  const top = root.getBoundingClientRect().top;
  if (top < 0) window.scrollBy({ top: top - 8 });
  root.querySelector<HTMLElement>("[data-focus]")?.focus({ preventScroll: true });
}

async function main(): Promise<void> {
  const date = today();
  let questions: Question[];
  let schedule: string[][];
  try {
    const file = lang === "en" ? "/data/questions.json" : `/data/questions.${lang}.json`;
    const [q, s] = await Promise.all([fetch(file).then((r) => r.json()), fetch("/data/schedule.json").then((r) => r.json())]);
    questions = q;
    schedule = s;
  } catch {
    say(...(L.loadFail as unknown as [string, string]));
    return;
  }

  if (date < SITE.launchDate || !schedule.length) {
    say(...(L.noPuzzle as unknown as [string, string]));
    return;
  }

  const number = puzzleNumber(SITE.launchDate, date);
  const ids = schedule[(number - 1) % schedule.length];
  const byId = new Map(questions.map((q) => [q.id, q]));
  const todays = ids.map((id) => byId.get(id) as Question);

  const last = store.visitDates[store.visitDates.length - 1];
  if (last !== date) {
    if (last && daysBetween(last, date) === 1) track("return_next_day");
    store.visitDates.push(date);
  }
  const day: DayState = store.days[date] ?? { guesses: [], hintQuestionId: null, done: false, total: 0 };
  if (!store.days[date]) {
    store.days[date] = day;
    track("start", { puzzle: number });
  }
  saveStore(store);

  if (day.done) renderResults(date, number, todays, day);
  else renderQuestion(date, number, todays, day, true);
}

function renderQuestion(date: string, number: number, todays: Question[], day: DayState, first = false): void {
  document.body.dataset.screen = "question";
  const index = day.guesses.length;
  const q = todays[index];
  const range = rangeOf(q);
  const fmt = formatterFor(q);
  const hintShown = day.hintQuestionId === q.id;
  const hintAvailable = day.hintQuestionId === null;

  const readout = el("p", { class: "readout", "aria-live": "polite" });
  const sliderRoot = el("div");
  const hintBox = el("div", { class: "hint-box" });
  const slider = new DualSlider(sliderRoot, range, q.unit, update, [L.lowerBound, L.upperBound], valueToPosition(q, q.value));

  function update(): void {
    readout.replaceChildren(
      `${L.sure80} `,
      el("b", {}, fmt(slider.lowerValue)),
      ` ${L.and} `,
      el("b", {}, fmt(slider.upperValue)),
      ` ${q.unit}`,
    );
  }

  function showHint(): void {
    const [lo, hi] = orderOfMagnitude(q.value);
    hintBox.replaceChildren(el("p", { class: "hint-text" }, L.hintText(fmt(lo), fmt(hi), q.unit)));
  }

  const hintButton = el("button", { class: "btn quiet", type: "button" }, iconEl("hint"), L.hintButton);
  hintButton.addEventListener("click", () => {
    day.hintQuestionId = q.id;
    saveStore(store);
    track("hint_used");
    hintButton.remove();
    showHint();
  });
  if (hintShown) showHint();

  const submit = el("button", { class: "btn", type: "button" }, index === todays.length - 1 ? L.lockInLast : L.lockIn);
  submit.addEventListener("click", () => {
    day.guesses.push({ id: q.id, lower: slider.lowerValue, upper: slider.upperValue });
    if (day.guesses.length === todays.length) finish(date, todays, day);
    saveStore(store);
    if (day.done) renderResults(date, number, todays, day);
    else renderReveal(date, number, todays, day);
    settle();
  });

  const rulesSlot = el("div", { class: "rules-slot" });
  const rulesToggle = el("button", { class: "btn quiet small", type: "button", "aria-expanded": "false" }, iconEl("info"), L.rulesButton);
  function openRules(): void {
    rulesSlot.replaceChildren(rulesCard(L, () => { rulesSlot.replaceChildren(); rulesToggle.setAttribute("aria-expanded", "false"); }));
    rulesToggle.setAttribute("aria-expanded", "true");
  }
  rulesToggle.addEventListener("click", () => (rulesSlot.childElementCount ? (rulesSlot.replaceChildren(), rulesToggle.setAttribute("aria-expanded", "false")) : openRules()));
  if (first && index === 0 && !rulesSeen() && !window.matchMedia("(min-width: 1000px)").matches) openRules();

  const ad = adSlot("perQuestion");
  const actions = el("div", { class: "actions sticky" }, submit);
  if (hintAvailable) actions.append(hintButton);

  root.replaceChildren(
    el("div", { class: "q-head" }, el("span", {}, L.puzzle(number)), el("span", {}, L.questionOf(index + 1, todays.length, L.difficulty[q.difficulty]))),
    progressDots(todays.length, index),
    rulesSlot,
    el("h2", { class: "q-text", tabindex: "-1", "data-focus": "" }, q.text),
    readout,
    sliderRoot,
    el("div", { class: "slider-ends" }, el("span", {}, fmt(q.min)), el("span", {}, `${fmt(q.max)} ${q.unit}`)),
    hintBox,
    el("div", { class: "aside" }, rulesToggle),
    actions,
    ...(ad ? [ad] : []),
  );
  root.classList.toggle("has-ad", ad !== null);
  update();
}

/** Shows the answer to the guess just locked, so every question pays off before the next one. */
function renderReveal(date: string, number: number, todays: Question[], day: DayState): void {
  document.body.dataset.screen = "results";
  const index = day.guesses.length - 1;
  const q = todays[index];
  const g = day.guesses[index];
  const next = el("button", { class: "btn", type: "button" }, L.practice.next);
  next.addEventListener("click", () => {
    renderQuestion(date, number, todays, day);
    settle();
  });
  root.replaceChildren(
    el("div", { class: "q-head" }, el("span", {}, L.puzzle(number)), el("span", {}, L.questionOf(index + 1, todays.length, L.difficulty[q.difficulty]))),
    progressDots(todays.length, index + 1),
    el("h2", { class: "q-text", tabindex: "-1", "data-focus": "" }, q.text),
    ...answerRows(L, q, g, questionPoints(q, g, day.hintQuestionId === q.id)),
    el("div", { class: "actions sticky" }, next),
  );
  root.classList.remove("has-ad");
}

function finish(date: string, todays: Question[], day: DayState): void {
  const records: AnswerRecord[] = todays.map((q, i) => {
    const g = day.guesses[i];
    const used = day.hintQuestionId === q.id;
    return {
      date,
      questionId: q.id,
      hit: hitFor(q, g),
      relativeWidth: valueToPosition(q, g.upper) - valueToPosition(q, g.lower),
      points: questionPoints(q, g, used),
    };
  });
  day.total = records.reduce((sum, r) => sum + r.points, 0);
  day.done = true;
  store.records.push(...records);
  store.streak = recordCompletion(store.streak, date);
  track("complete", { total: day.total });
  void syncAllLeagues(date);
  void sendPlayed(store, date);
}

function shareText(number: number, day: DayState, todays: Question[], date: string): string {
  const marks = todays.map((q, i) => (hitFor(q, day.guesses[i]) ? "■" : "□")).join("");
  const type = playerType(store.records, date);
  const lines = [`Sureish #${number}  ${day.total}/500`, marks];
  if (type) lines.push(L.types[type]);
  const bits = todays.map((q, i) => (hitFor(q, day.guesses[i]) ? "1" : "0")).join("");
  lines.push(`${SITE.url}${langPath(lang, "/sureish/")}?n=${number}&s=${day.total}&m=${bits}`);
  return lines.join("\n");
}

function renderResults(date: string, number: number, todays: Question[], day: DayState): void {
  document.body.dataset.screen = "results";
  const blocks = todays.map((q, i) => {
    const g = day.guesses[i];
    const hit = hitFor(q, g);
    const points = questionPoints(q, g, day.hintQuestionId === q.id);
    return el("section", { class: hit ? "result hit" : "result miss" }, el("h3", {}, q.text), ...answerRows(L, q, g, points));
  });

  const text = shareText(number, day, todays, date);
  const box = el("textarea", { class: "share-box", readonly: "", "aria-label": L.shareLabel, rows: "5" }) as HTMLTextAreaElement;
  box.value = text;
  const status = el("span", { class: "meta", role: "status" });
  const copy = el("button", { class: "btn", type: "button" }, iconEl("copy"), L.copy);
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = L.copied;
    } catch {
      box.select();
      status.textContent = L.copyFailed;
    }
    track("share", { method: "copy" });
  });
  const actions = el("div", { class: "actions" }, copy);
  if (navigator.share) {
    const native = el("button", { class: "btn quiet", type: "button" }, iconEl("share"), L.shareNative);
    native.addEventListener("click", () => {
      navigator.share({ text }).then(() => track("share", { method: "native" })).catch(() => {});
    });
    actions.append(native);
  }
  actions.append(status);

  const cal = calibration(store.records, date);
  const width = averageWidth(store.records);
  const best = bestDay(store.records);
  const type = playerType(store.records, date);
  const stats = el("section", {},
    el("h2", {}, L.yourNumbers),
    el("p", { class: "mono" },
      L.streak(store.streak.count), el("br"),
      L.last30(cal.hits, cal.n, cal.actual === null ? null : Math.round(cal.actual * 100)), el("br"),
      L.avgWidth(width === null ? null : Math.round(width * 100)), el("br"),
      L.bestDay(best ? L.bestDayText(best.points, best.date) : null), el("br"),
      L.playerType(type ? L.types[type] : null, Math.max(0, 20 - cal.n)),
    ),
  );

  const more = el("section", { class: "more" },
    el("h2", {}, L.moreToPlay),
    el("div", { class: "actions" },
      el("a", { class: "btn", href: langPath(lang, "/sureish/endless/") }, L.tryEndless),
      el("a", { class: "btn quiet", href: langPath(lang, "/sureish/training/") }, L.tryPractice),
    ),
  );

  root.replaceChildren(
    el("div", { class: "q-head" }, el("span", {}, L.puzzle(number)), el("span", {}, L.done)),
    el("p", { class: "total" }, `${day.total}/500`),
    el("h2", {}, L.share),
    box,
    actions,
    ...blocks,
    ...ads("belowResult"),
    stats,
    more,
    ...([pushOffer(store), installOffer(store)].filter(Boolean) as Node[]),
    ...ads("afterPuzzle"),
    el("p", { class: "meta" }, L.nextPuzzle),
  );
}

main();
