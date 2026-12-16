import { AD_HEIGHT, adMode, adUnitHtml, type AdPlacement } from "../config/ads";
import { DICT, currentLang, type Dict } from "../i18n/dict";
import { icon, type IconName } from "./icons";
import { hitFor, isTooWide } from "./scoring";
import { formatterFor, valueToPosition } from "./slider-math";
import type { Question } from "./types";

type Child = Node | string;

export function el(tag: string, attrs: Record<string, string> = {}, ...kids: Child[]): HTMLElement {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}

export function miniLine(q: Question, lower: number, upper: number, hit: boolean): HTMLElement {
  const a = valueToPosition(q, lower) * 100;
  const b = valueToPosition(q, upper) * 100;
  const t = valueToPosition(q, q.value) * 100;
  const band = el("div", { class: hit ? "band" : "band miss" });
  band.style.left = `${a}%`;
  band.style.width = `${Math.max(b - a, 0.5)}%`;
  const truth = el("div", { class: "truth" });
  truth.style.left = `${t}%`;
  return el("div", { class: "mini", "aria-hidden": "true" }, el("div", { class: "line" }), band, truth);
}

/** Answer, verdict, your range, points, the line and the source: the same block after every locked guess. */
export function answerRows(L: Dict, q: Question, guess: { lower: number; upper: number }, points: number): Node[] {
  const hit = hitFor(q, guess);
  const fmt = formatterFor(q);
  return [
    el("div", { class: "row" }, el("span", {}, L.answer(fmt(q.value), q.unit)), el("span", { class: hit ? "verdict-hit" : "verdict-miss" }, iconEl(hit ? "check" : "cross"), hit ? L.inside : isTooWide(q, guess) ? L.tooWide : L.outside)),
    el("div", { class: "row" }, el("span", {}, L.you(fmt(guess.lower), fmt(guess.upper))), el("span", {}, L.points(points))),
    miniLine(q, guess.lower, guess.upper, hit),
    el("p", {}, q.context, " ", el("a", { href: q.source, rel: "noopener noreferrer", target: "_blank" }, L.source)),
  ];
}

/** Returns a fixed-height box when the placement is live, or a labelled placeholder while previewing. */
export function adSlot(placement: AdPlacement): HTMLElement | null {
  const mode = adMode(placement, import.meta.env.DEV);
  if (mode === "none") return null;
  const box = el("div", { class: mode === "live" ? "ad-slot" : "ad-slot preview", "data-ad-placement": placement });
  box.style.minHeight = `${AD_HEIGHT[placement]}px`;
  box.append(el("span", { class: "ad-label" }, DICT[currentLang()].ad));
  if (mode === "placeholder") {
    box.append(el("span", {}, `Ad slot: ${placement}`));
  } else {
    box.insertAdjacentHTML("beforeend", adUnitHtml());
    queueMicrotask(() => {
      try {
        const w = window as unknown as { adsbygoogle?: unknown[] };
        (w.adsbygoogle = w.adsbygoogle || []).push({});
      } catch {
        /* a blocked ad script leaves the reserved box empty, which is fine */
      }
    });
  }
  return box;
}

export function iconEl(name: IconName, size = 18): HTMLElement {
  const span = el("span", { class: "ico" });
  span.innerHTML = icon(name, size);
  return span;
}

const RULES_KEY = "sureish:rules-seen";

export function rulesSeen(): boolean {
  try {
    return localStorage.getItem(RULES_KEY) === "1";
  } catch {
    return false;
  }
}

/** Plain-language rules with worked scores, shown once and available again on request. */
export function rulesCard(L: Dict, onClose: () => void): HTMLElement {
  const close = el("button", { class: "btn small", type: "button" }, L.rules.start);
  close.addEventListener("click", () => {
    try {
      localStorage.setItem(RULES_KEY, "1");
    } catch {
      /* the card then shows again next visit, which is harmless */
    }
    onClose();
  });
  return el("section", { class: "rules-card", "aria-label": L.rules.title },
    el("h2", {}, L.rules.title),
    el("ol", {}, ...L.rules.steps.map((step) => el("li", {}, step))),
    el("p", { class: "rules-example" }, L.rules.exampleTitle),
    el("div", { class: "rules-table" },
      ...L.rules.examples.map(([range, points, why]) => el("div", { class: "rules-row" }, el("span", {}, range), el("b", {}, points), el("span", { class: "why" }, why))),
    ),
    el("p", { class: "meta" }, L.rules.note),
    close,
  );
}

export function progressDots(total: number, current: number): HTMLElement {
  const dots = Array.from({ length: total }, (_, i) => el("span", { class: i < current ? "dot done" : i === current ? "dot now" : "dot" }));
  return el("div", { class: "dots", "aria-hidden": "true" }, ...dots);
}
