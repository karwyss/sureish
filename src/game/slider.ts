import { formatValue, positionToValue, startBand, type Range } from "./slider-math";

const MIN_GAP = 0.01;

export class DualSlider {
  lower: number;
  upper: number;
  private band: HTMLElement;
  private handles: HTMLElement[];

  constructor(
    private root: HTMLElement,
    private range: Range,
    private unit: string,
    private onChange: () => void,
    labels: [string, string],
    truth: number,
  ) {
    [this.lower, this.upper] = startBand(truth);
    root.className = "slider";
    root.innerHTML = '<div class="line"></div><div class="ticks"></div><div class="band"></div>';
    this.band = root.querySelector(".band") as HTMLElement;
    this.handles = labels.map((label, i) => {
      const h = document.createElement("div");
      h.className = "handle";
      h.tabIndex = 0;
      h.setAttribute("role", "slider");
      h.setAttribute("aria-label", label);
      h.setAttribute("aria-orientation", "horizontal");
      h.setAttribute("aria-valuemin", String(range.min));
      h.setAttribute("aria-valuemax", String(range.max));
      h.addEventListener("keydown", (e) => this.onKey(e, i));
      root.appendChild(h);
      return h;
    });
    // The nearest handle wins, also on a handle click, so a handle hidden under the other one can still be grabbed.
    root.addEventListener("pointerdown", (e) => {
      const t = this.positionFromEvent(e);
      const nearest = Math.abs(t - this.lower) <= Math.abs(t - this.upper) ? 0 : 1;
      if (!(e.target as HTMLElement).classList.contains("handle")) this.set(nearest, t);
      this.startDrag(e, nearest);
    });
    this.render();
  }

  get lowerValue(): number {
    return positionToValue(this.range, this.lower);
  }

  get upperValue(): number {
    return positionToValue(this.range, this.upper);
  }

  private positionFromEvent(e: PointerEvent): number {
    const rect = this.root.getBoundingClientRect();
    return (e.clientX - rect.left) / rect.width;
  }

  private set(which: 0 | 1, t: number): void {
    const c = Math.min(1, Math.max(0, t));
    if (which === 0) this.lower = Math.min(c, this.upper - MIN_GAP);
    else this.upper = Math.max(c, this.lower + MIN_GAP);
    this.lower = Math.max(0, this.lower);
    this.upper = Math.min(1, this.upper);
    this.render();
    this.onChange();
  }

  private startDrag(e: PointerEvent, which: number): void {
    e.preventDefault();
    const target = this.handles[which];
    target.setPointerCapture(e.pointerId);
    target.focus();
    const move = (ev: PointerEvent) => this.set(which as 0 | 1, this.positionFromEvent(ev));
    const stop = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", stop);
      target.removeEventListener("pointercancel", stop);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", stop);
    target.addEventListener("pointercancel", stop);
  }

  private onKey(e: KeyboardEvent, which: number): void {
    const current = which === 0 ? this.lower : this.upper;
    const steps: Record<string, number> = {
      ArrowRight: 0.01, ArrowUp: 0.01, ArrowLeft: -0.01, ArrowDown: -0.01, PageUp: 0.1, PageDown: -0.1,
    };
    let next: number | null = null;
    if (e.key in steps) next = current + steps[e.key];
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 1;
    if (next === null) return;
    e.preventDefault();
    this.set(which as 0 | 1, next);
  }

  private render(): void {
    this.band.style.left = `${this.lower * 100}%`;
    this.band.style.width = `${(this.upper - this.lower) * 100}%`;
    [this.lower, this.upper].forEach((t, i) => {
      const h = this.handles[i];
      h.style.left = `${t * 100}%`;
      const v = positionToValue(this.range, t);
      h.setAttribute("aria-valuenow", String(v));
      h.setAttribute("aria-valuetext", `${this.range.integer && this.range.min >= 1000 && this.range.max <= 2100 ? v : formatValue(v)} ${this.unit}`);
    });
  }
}
