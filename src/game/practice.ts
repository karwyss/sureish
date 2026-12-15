import { SITE } from "../config/site";
import { DICT, currentLang, langPath, type Dict } from "../i18n/dict";
import { track } from "./analytics";
import { localDateString, puzzleNumber } from "./daily";
import { practicePool, weightedOrder } from "./pool";
import { DualSlider } from "./slider";
import { formatterFor, rangeOf, valueToPosition } from "./slider-math";
import { hitFor, isTooWide, questionPoints } from "./scoring";
import type { AnswerRecord } from "./stats";
import { loadStore, saveStore } from "./storage";
import type { Question } from "./types";
import { adSlot, el, iconEl, miniLine } from "./ui";

type Mode = "training" | "endless";

const SESSION_LENGTH = 10;
const lang = currentLang();
const L: Dict = DICT[lang];
const root = document.getElementById("game") as HTMLElement;
const mode: Mode = root.dataset.mode === "endless" ? "endless" : "training";
const store = loadStore();
store.training ??= { records: [] };
store.endless ??= { records: [] };
const bucket = (mode === "endless" ? store.endless : store.training) as { records: AnswerRecord[] };

function today(): string {
  const override = new URLSearchParams(location.search).get("date");
  if (import.meta.env.DEV && override && /^\d{4}-\d{2}-\d{2}$/.test(override)) return override;
  return localDateString(new Date());
}

function settle(): void {
  const top = root.getBoundingClientRect().top;
  if (top < 0) window.scrollBy({ top: top - 8 });
  root.querySelector<HTMLElement>("[data-focus]")?.focus({ preventScroll: true });
}

async function main(): Promise<void> {
  const file = lang === "en" ? "/data/questions.json" : `/data/questions.${lang}.json`;
  const [questions, schedule]: [Question[], string[][]] = await Promise.all([
    fetch(file).then((r) => r.json()),
    fetch("/data/schedule.json").then((r) => r.json()),
  ]).catch(() => [[], []] as [Question[], string[][]]);

  const date = today();
  const number = date < SITE.launchDate ? 0 : puzzleNumber(SITE.launchDate, date);
  const pool = practicePool(questions, schedule, number);
  if (!pool.length) {
    root.replaceChildren(el("p", { role: "status" }, L.practice.nothing));
    return;
  }
  track("start", { mode });
  run(pool, date);
}

function run(pool: Question[], date: string): void {
  let queue = weightedOrder(pool);
  const results: AnswerRecord[] = [];
  const limit = mode === "training" ? Math.min(SESSION_LENGTH, pool.length) : null;
  ask(0);

  function next(): Question {
    if (!queue.length) queue = weightedOrder(pool);
    return queue.shift() as Question;
  }

  function head(index: number): HTMLElement {
    return el("div", { class: "q-head" }, el("span", {}, L.practice.head[mode]), el("span", {}, L.practice.round(index + 1, limit)));
  }

  function tally(): HTMLElement {
    const hits = results.filter((r) => r.hit).length;
    const points = results.reduce((sum, r) => sum + r.points, 0);
    return el("p", { class: "meta tally" }, results.length ? L.practice.tallyNow(results.length, hits, points) : L.practice.endlessNote);
  }

  function ask(index: number): void {
    document.body.dataset.screen = "question";
    const q = next();
    const fmt = formatterFor(q);
    const readout = el("p", { class: "readout", "aria-live": "polite" });
    const sliderRoot = el("div");
    const slider = new DualSlider(sliderRoot, rangeOf(q), q.unit, update, [L.lowerBound, L.upperBound]);
    function update(): void {
      readout.replaceChildren(
        `${L.sure80} `,
        el("b", {}, fmt(slider.lowerValue)),
        ` ${L.and} `,
        el("b", {}, fmt(slider.upperValue)),
        ` ${q.unit}`,
      );
    }
    const submit = el("button", { class: "btn", type: "button" }, L.lockIn);
    submit.addEventListener("click", () => {
      reveal(index, q, { lower: slider.lowerValue, upper: slider.upperValue });
      settle();
    });
    root.replaceChildren(
      head(index),
      ...(mode === "endless" ? [tally()] : []),
      el("h2", { class: "q-text", tabindex: "-1", "data-focus": "" }, q.text),
      readout,
      sliderRoot,
      el("div", { class: "slider-ends" }, el("span", {}, fmt(q.min)), el("span", {}, `${fmt(q.max)} ${q.unit}`)),
      el("div", { class: "actions sticky" }, submit),
    );
    update();
  }

  function reveal(index: number, q: Question, guess: { lower: number; upper: number }): void {
    document.body.dataset.screen = "results";
    const hit = hitFor(q, guess);
    const fmt = formatterFor(q);
    const points = questionPoints(q, guess);
    const record: AnswerRecord = {
      date,
      questionId: q.id,
      hit,
      relativeWidth: valueToPosition(q, guess.upper) - valueToPosition(q, guess.lower),
      points,
    };
    results.push(record);
    bucket.records.push(record);
    saveStore(store);

    const last = limit !== null && index === limit - 1;
    const nextButton = el("button", { class: "btn", type: "button" }, last ? L.practice.summary : L.practice.next);
    nextButton.addEventListener("click", () => {
      if (last) return summary();
      ask(index + 1);
      settle();
    });
    const gap = adSlot("practiceResult");
    const actions = el("div", { class: "actions sticky" }, nextButton);
    if (mode === "endless") {
      const stop = el("button", { class: "btn quiet", type: "button" }, L.practice.stop);
      stop.addEventListener("click", summary);
      actions.append(stop);
    }

    root.replaceChildren(
      head(index),
      ...(mode === "endless" ? [tally()] : []),
      el("h2", { class: "q-text", tabindex: "-1", "data-focus": "" }, q.text),
      el("div", { class: "row" }, el("span", {}, L.answer(fmt(q.value), q.unit)), el("span", { class: hit ? "verdict-hit" : "verdict-miss" }, iconEl(hit ? "check" : "cross"), hit ? L.inside : isTooWide(q, guess) ? L.tooWide : L.outside)),
      el("div", { class: "row" }, el("span", {}, L.you(fmt(guess.lower), fmt(guess.upper))), el("span", {}, L.points(points))),
      miniLine(q, guess.lower, guess.upper, hit),
      el("p", {}, q.context, " ", el("a", { href: q.source, rel: "noopener noreferrer", target: "_blank" }, L.source)),
      actions,
      ...(gap ? [gap] : []),
    );
    root.classList.toggle("has-ad", gap !== null);
  }

  function summary(): void {
    document.body.dataset.screen = "results";
    const hits = results.filter((r) => r.hit).length;
    const total = results.reduce((sum, r) => sum + r.points, 0);
    const all = bucket.records;
    const allHits = all.filter((r) => r.hit).length;
    root.replaceChildren(
      el("div", { class: "q-head" }, el("span", {}, L.practice.head[mode]), el("span", {}, L.done)),
      el("p", { class: "total" }, L.practice.totalOf(total, results.length)),
      el("p", { class: "mono" },
        L.practice.thisSession(hits, results.length), el("br"),
        L.practice.allTime(allHits, all.length, all.length ? Math.round((allHits / all.length) * 100) : 0),
      ),
      el("p", { class: "meta" }, L.practice.separate),
      el("div", { class: "actions" },
        el("a", { class: "btn", href: langPath(lang, mode === "endless" ? "/sureish/endless/" : "/sureish/training/") }, L.practice.another),
        el("a", { class: "btn quiet", href: langPath(lang, "/sureish/") }, L.practice.daily),
      ),
    );
  }
}

main();
