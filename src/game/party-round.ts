import { DICT, currentLang, type Dict } from "../i18n/dict";
import { DualSlider } from "./slider";
import { formatterFor, orderOfMagnitude, rangeOf, valueToPosition } from "./slider-math";
import { hitFor, isTooWide, questionPoints } from "./scoring";
import type { Question } from "./types";
import { el, iconEl, miniLine } from "./ui";

export interface RoundOptions {
  questions: Question[];
  /** Seconds per question, 0 for no limit. */
  seconds: number;
  hints: boolean;
}

export interface RoundResult {
  score: number;
  hits: number;
  n: number;
}

/** Plays one party round inside `root` and calls `onDone` with the totals after the last reveal. */
export function playRound(root: HTMLElement, opts: RoundOptions, onDone: (result: RoundResult) => void): void {
  const L: Dict = DICT[currentLang()];
  const P = L.party;
  let score = 0;
  let hits = 0;
  let timer: number | undefined;
  ask(0);

  function stop(): void {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  }

  function ask(index: number): void {
    stop();
    document.body.dataset.screen = "question";
    const q = opts.questions[index];
    const fmt = formatterFor(q);
    let hintUsed = false;
    let locked = false;

    const readout = el("p", { class: "readout", "aria-live": "polite" });
    const sliderRoot = el("div");
    const slider = new DualSlider(sliderRoot, rangeOf(q), q.unit, update, [L.lowerBound, L.upperBound], valueToPosition(q, q.value));
    const hintBox = el("div", { class: "hint-box" });
    const clock = el("span", { class: "clock" });
    const bar = el("div", { class: "clock-bar", "aria-hidden": "true" }, el("div", { class: "clock-fill" }));

    function update(): void {
      readout.replaceChildren(`${L.sure80} `, el("b", {}, fmt(slider.lowerValue)), ` ${L.and} `, el("b", {}, fmt(slider.upperValue)), ` ${q.unit}`);
    }

    function lock(): void {
      if (locked) return;
      locked = true;
      stop();
      reveal(index, q, { lower: slider.lowerValue, upper: slider.upperValue }, hintUsed);
    }

    const submit = el("button", { class: "btn", type: "button" }, L.lockIn);
    submit.addEventListener("click", lock);
    const actions = el("div", { class: "actions sticky" }, submit);

    if (opts.hints) {
      const hintButton = el("button", { class: "btn quiet", type: "button" }, iconEl("hint"), L.hintButton);
      hintButton.addEventListener("click", () => {
        hintUsed = true;
        hintButton.remove();
        const [lo, hi] = orderOfMagnitude(q.value);
        hintBox.replaceChildren(el("p", { class: "hint-text" }, L.hintText(fmt(lo), fmt(hi), q.unit)));
      });
      actions.append(hintButton);
    }

    root.replaceChildren(
      el("div", { class: "q-head" }, el("span", {}, P.roundHead), el("span", {}, L.practice.round(index + 1, opts.questions.length))),
      ...(opts.seconds ? [el("div", { class: "clock-row" }, clock), bar] : []),
      el("h2", { class: "q-text", tabindex: "-1", "data-focus": "" }, q.text),
      readout,
      sliderRoot,
      el("div", { class: "slider-ends" }, el("span", {}, fmt(q.min)), el("span", {}, `${fmt(q.max)} ${q.unit}`)),
      hintBox,
      actions,
    );
    update();

    if (opts.seconds) {
      const end = Date.now() + opts.seconds * 1000;
      const fill = bar.firstElementChild as HTMLElement;
      const tick = (): void => {
        const left = Math.max(0, end - Date.now());
        clock.textContent = P.secUnit(Math.ceil(left / 1000));
        fill.style.transform = `scaleX(${left / (opts.seconds * 1000)})`;
        if (left <= 0) lock();
      };
      tick();
      timer = window.setInterval(tick, 200);
    }
  }

  function reveal(index: number, q: Question, guess: { lower: number; upper: number }, hintUsed: boolean): void {
    document.body.dataset.screen = "results";
    const fmt = formatterFor(q);
    const hit = hitFor(q, guess);
    const points = questionPoints(q, guess, hintUsed);
    score += points;
    if (hit) hits += 1;
    const last = index === opts.questions.length - 1;
    const next = el("button", { class: "btn", type: "button" }, last ? P.finishRound : L.practice.next);
    next.addEventListener("click", () => (last ? onDone({ score, hits, n: opts.questions.length }) : ask(index + 1)));
    root.replaceChildren(
      el("div", { class: "q-head" }, el("span", {}, P.roundHead), el("span", {}, L.practice.round(index + 1, opts.questions.length))),
      el("h2", { class: "q-text", tabindex: "-1", "data-focus": "" }, q.text),
      el("div", { class: "row" }, el("span", {}, L.answer(fmt(q.value), q.unit)), el("span", { class: hit ? "verdict-hit" : "verdict-miss" }, iconEl(hit ? "check" : "cross"), hit ? L.inside : isTooWide(q, guess) ? L.tooWide : L.outside)),
      el("div", { class: "row" }, el("span", {}, L.you(fmt(guess.lower), fmt(guess.upper))), el("span", {}, L.points(points))),
      miniLine(q, guess.lower, guess.upper, hit),
      el("p", {}, q.context, " ", el("a", { href: q.source, rel: "noopener noreferrer", target: "_blank" }, L.source)),
      el("div", { class: "actions sticky" }, next),
    );
    root.querySelector<HTMLElement>("[data-focus]")?.focus({ preventScroll: true });
  }
}
